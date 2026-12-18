// Unit tests for reading Docker's list of published ports. The JSON is shaped like the
// output of `docker inspect` (checked against a real one in this repo's cloud session).
import { describe, expect, test } from 'vitest';
import {
  containerOnPort,
  hostPorts,
  isOwnAddress,
  networkExposure,
  parseInspect,
} from './ports.js';

function inspect(
  name: string,
  ports: Record<string, { HostIp: string; HostPort: string }[] | null>,
  mode = 'openmrs_default',
): unknown {
  return {
    Id: `id-of-${name}`,
    Name: `/${name}`,
    Image: `sha256:image-of-${name}`,
    Config: {
      Image: `example/${name}@sha256:abc`,
      Labels: { 'com.docker.compose.project': 'openmrs' },
    },
    HostConfig: { NetworkMode: mode },
    NetworkSettings: { Ports: ports },
  };
}

const local = (port: string) => [{ HostIp: '127.0.0.1', HostPort: port }];

describe('parseInspect', { tags: ['quick'] }, () => {
  test('reads name, image, project and published ports; unpublished ports are left out', () => {
    const [container] = parseInspect(
      JSON.stringify([inspect('db', { '3306/tcp': null, '8080/tcp': local('8080') })]),
    );
    expect(container).toEqual({
      id: 'id-of-db',
      name: 'db',
      image: 'example/db@sha256:abc',
      imageId: 'sha256:image-of-db',
      project: 'openmrs',
      networkMode: 'openmrs_default',
      ports: [{ hostIp: '127.0.0.1', hostPort: 8080, containerPort: '8080/tcp' }],
    });
  });
  test('a container with no labels or ports is read without failing', () => {
    expect(parseInspect('[{"Id":"x","Name":"/x"}]')[0]).toMatchObject({ project: null, ports: [] });
  });
  test('anything but a list is refused', () => {
    expect(() => parseInspect('{}')).toThrow();
  });
});

describe('networkExposure (scenario 9)', { tags: ['quick'] }, () => {
  const containers = (
    ports: Record<string, { HostIp: string; HostPort: string }[] | null>,
    mode?: string,
  ) => parseInspect(JSON.stringify([inspect('backend', ports, mode)]));

  test('127.0.0.1 and ::1 are this computer only', () => {
    expect(isOwnAddress('127.0.0.1')).toBe(true);
    expect(isOwnAddress('::1')).toBe(true);
    expect(networkExposure(containers({ '80/tcp': local('8040'), '3306/tcp': null }))).toEqual([]);
  });

  test.each(['0.0.0.0', '::', '', '192.168.1.20'])('"%s" is open to the network', (hostIp) => {
    const problems = networkExposure(
      containers({ '8080/tcp': [{ HostIp: hostIp, HostPort: '8080' }] }),
    );
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('backend');
    expect(problems[0]).toContain('8080');
  });

  test('one open binding among closed ones is still found (the usual IPv4 + IPv6 pair)', () => {
    const problems = networkExposure(
      containers({
        '80/tcp': local('8040'),
        '8080/tcp': [
          { HostIp: '127.0.0.1', HostPort: '8080' },
          { HostIp: '::', HostPort: '8080' },
        ],
      }),
    );
    expect(problems).toHaveLength(1);
  });

  test('host networking is reported', () => {
    expect(networkExposure(containers({}, 'host'))).toHaveLength(1);
  });
});

describe('hostPorts and containerOnPort', { tags: ['quick'] }, () => {
  const containers = parseInspect(
    JSON.stringify([
      inspect('o4', { '80/tcp': local('8040') }),
      inspect('o3', { '80/tcp': [...local('8030'), { HostIp: '::1', HostPort: '8030' }] }),
    ]),
  );
  test('each host port once, in order', () => {
    expect(hostPorts(containers)).toEqual([8030, 8040]);
  });
  test('the container on a port', () => {
    expect(containerOnPort(containers, 8040)?.name).toBe('o4');
    expect(containerOnPort(containers, 8080)).toBeNull();
  });
});
