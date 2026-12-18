// Scenario 9: "Every port the command opens is bound to this computer's own address
// (127.0.0.1), including the backend's." Reads what `docker inspect` reports for each
// container. Pure functions, unit-tested.

export interface PublishedPort {
  /** The address on the computer the port is bound to. "" and "0.0.0.0" mean every address. */
  hostIp: string;
  hostPort: number;
  /** The port inside the container, as Docker names it, for example "8080/tcp". */
  containerPort: string;
}

export interface ContainerInfo {
  id: string;
  name: string;
  image: string;
  imageId: string;
  /** The compose project the container belongs to, if any. */
  project: string | null;
  networkMode: string;
  ports: PublishedPort[];
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** One entry of `docker inspect <container>` (its JSON output is a list of these). */
export function containerFromInspect(entry: unknown): ContainerInfo {
  const top = record(entry);
  const config = record(top['Config']);
  const labels = record(config['Labels']);
  const network = record(top['NetworkSettings']);
  const host = record(top['HostConfig']);
  const ports: PublishedPort[] = [];
  for (const [containerPort, bindings] of Object.entries(record(network['Ports']))) {
    if (!Array.isArray(bindings)) continue; // null: the port is not published
    for (const binding of bindings) {
      const one = record(binding);
      ports.push({
        hostIp: text(one['HostIp']),
        hostPort: Number(text(one['HostPort'])),
        containerPort,
      });
    }
  }
  const project = labels['com.docker.compose.project'];
  return {
    id: text(top['Id']),
    name: text(top['Name']).replace(/^\//, ''),
    image: text(config['Image']),
    imageId: text(top['Image']),
    project: typeof project === 'string' ? project : null,
    networkMode: text(host['NetworkMode']),
    ports,
  };
}

export function parseInspect(json: string): ContainerInfo[] {
  const parsed: unknown = JSON.parse(json);
  if (!Array.isArray(parsed)) throw new Error('docker inspect did not print a list');
  return parsed.map(containerFromInspect);
}

/** This computer's own address: 127.0.0.1, or its IPv6 form ::1. */
export function isOwnAddress(hostIp: string): boolean {
  return hostIp === '127.0.0.1' || hostIp === '::1';
}

/** Every way a set of containers is open to the network. Empty when none is. */
export function networkExposure(containers: ContainerInfo[]): string[] {
  const problems: string[] = [];
  for (const container of containers) {
    if (container.networkMode === 'host') {
      problems.push(
        `Container ${container.name} uses the computer's own network ("host" mode), so anything it listens on is open to the network.`,
      );
    }
    for (const port of container.ports) {
      if (isOwnAddress(port.hostIp)) continue;
      const where = port.hostIp === '' ? 'every address' : port.hostIp;
      problems.push(
        `Container ${container.name} publishes port ${String(port.hostPort)} (its ${port.containerPort}) on ${where}, not on 127.0.0.1.`,
      );
    }
  }
  return problems;
}

/** The host ports the containers publish, each once. */
export function hostPorts(containers: ContainerInfo[]): number[] {
  return [...new Set(containers.flatMap((c) => c.ports.map((p) => p.hostPort)))].sort(
    (a, b) => a - b,
  );
}

/** The container that publishes this host port, if any. */
export function containerOnPort(containers: ContainerInfo[], port: number): ContainerInfo | null {
  return containers.find((c) => c.ports.some((p) => p.hostPort === port)) ?? null;
}
