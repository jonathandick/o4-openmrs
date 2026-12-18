// Small network questions the scenarios ask without a browser.
import net from 'node:net';
import os from 'node:os';

export interface Answer {
  status: number;
  body: string;
}

/** GET a URL. Throws with a plain message if nothing answers. */
export async function get(url: string): Promise<Answer> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    return { status: response.status, body: await response.text() };
  } catch (error) {
    throw new Error(
      `Nothing answered at ${url}: ${error instanceof Error ? error.message : String(error)}`,
      {
        cause: error,
      },
    );
  }
}

/** Can a connection be opened to this address and port? */
export function connects(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port, timeout: 3000 });
    const done = (result: boolean): void => {
      socket.destroy();
      resolve(result);
    };
    socket.once('connect', () => {
      done(true);
    });
    socket.once('timeout', () => {
      done(false);
    });
    socket.once('error', () => {
      done(false);
    });
  });
}

/** The addresses other computers would use to reach this one (IPv4, not 127.x). */
export function networkAddresses(): string[] {
  return Object.values(os.networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter((address) => address.family === 'IPv4' && !address.internal)
    .map((address) => address.address);
}

/** Hold a port on 127.0.0.1 until the returned function is called. */
export function occupy(port: number): Promise<() => Promise<void>> {
  return new Promise((resolve, reject) => {
    const server = net.createServer((socket) => socket.destroy());
    server.once('error', (error) => {
      reject(
        new Error(`The check could not take port ${String(port)} for itself: ${error.message}`),
      );
    });
    server.listen(port, '127.0.0.1', () => {
      resolve(
        () =>
          new Promise<void>((closed) => {
            server.close(() => {
              closed();
            });
          }),
      );
    });
  });
}
