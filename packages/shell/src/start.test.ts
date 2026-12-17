import { describe, expect, it, vi } from 'vitest';
import { start, rowOf, type Step } from './start.ts';

const settings = { apiUrl: '/openmrs', spaPath: '/openmrs/spa', env: 'production', configUrls: [] };

function recorder() {
  const ran: string[] = [];
  const step = (row: string, work?: () => void | Promise<void>): Step => [
    row,
    async () => {
      ran.push(row);
      await work?.();
    },
  ];
  return { ran, step };
}

describe('start', () => {
  it('runs the steps one after another, in the order given, each waiting for the one before', async () => {
    const { ran, step } = recorder();
    let slowFinished = false;
    await start(
      [
        step('B1'),
        step('B5', async () => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          slowFinished = true;
        }),
        [
          'B6',
          () => {
            ran.push(`B6 after slow: ${String(slowFinished)}`);
          },
        ],
        { row: 'B7', run: () => void ran.push('B7') },
      ],
      settings,
    );
    expect(ran).toEqual(['B1', 'B5', 'B6 after slow: true', 'B7']);
  });

  it('hands every step the same context, with the settings', async () => {
    const seen: unknown[] = [];
    await start(
      [
        ['B1', (context) => void seen.push(context.settings)],
        ['B5', (context) => void seen.push(context)],
        ['B6', (context) => void seen.push(context)],
      ],
      settings,
    );
    expect(seen[0]).toBe(settings);
    expect(seen[1]).toBe(seen[2]);
  });

  it('skips the rest after a step fails, but still runs the two closing steps', async () => {
    const { ran, step } = recorder();
    const errors: unknown[] = [];
    const failure = new Error('registering failed');
    const context = await start(
      [
        step('B1'),
        step('B17', () => {
          throw failure;
        }),
        step('B18'),
        step('B6'),
        ['B23', (context) => void errors.push(context.error)],
        step('B24'),
      ],
      settings,
    );
    expect(ran).toEqual(['B1', 'B17', 'B24']);
    expect(errors).toEqual([failure]);
    expect(context.error).toBe(failure);
  });

  it('keeps the first error when two steps would fail', async () => {
    const first = new Error('first');
    const context = await start(
      [
        [
          'B1',
          () => {
            throw first;
          },
        ],
        [
          'B23',
          () => {
            throw new Error('second, in a closing step');
          },
        ],
      ],
      settings,
    );
    expect(context.error).toBe(first);
  });

  it('reports a failing closing step in the console and goes on to the next', async () => {
    const written = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { ran, step } = recorder();
    await start(
      [
        [
          'B23',
          () => {
            throw new Error('the error page failed');
          },
        ],
        step('B24'),
      ],
      settings,
    );
    expect(ran).toEqual(['B24']);
    expect(written).toHaveBeenCalledOnce();
    written.mockRestore();
  });

  it('never rejects', async () => {
    await expect(
      start(
        [
          [
            'B1',
            () => {
              throw new Error('x');
            },
          ],
        ],
        settings,
      ),
    ).resolves.toBeDefined();
  });

  it('reads a step in either shape', () => {
    expect(rowOf(['B5', () => undefined])).toBe('B5');
    expect(rowOf({ row: 'C3', run: () => undefined })).toBe('C3');
  });
});
