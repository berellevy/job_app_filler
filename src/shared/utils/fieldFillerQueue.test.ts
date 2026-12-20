import { beforeEach, describe, expect, it } from 'vitest';
import fieldFillerQueue, { AsyncQueue } from './fieldFillerQueue';

describe('fieldFillerQueue', () => {
  beforeEach(() => {
    AsyncQueue.resetForTests();
  });

  it('resolves the caller promise when a fill succeeds', async () => {
    await expect(fieldFillerQueue.enqueue(async () => 'ok')).resolves.toBe(
      'ok',
    );
  });

  it('rejects the caller promise when a fill throws and keeps draining', async () => {
    const first = fieldFillerQueue.enqueue(async () => {
      throw new Error('fill failed');
    });
    const second = fieldFillerQueue.enqueue(async () => 'next');

    await expect(first).rejects.toThrow('fill failed');
    await expect(second).resolves.toBe('next');
  });
});
