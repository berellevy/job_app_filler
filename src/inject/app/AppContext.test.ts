import { describe, expect, it, vi } from 'vitest';
import { runHandleFill } from './AppContext';

describe('runHandleFill', () => {
  it('catches fill failures so they do not become unhandled rejections', async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (event: PromiseRejectionEvent) => {
      unhandled.push(event.reason);
      event.preventDefault();
    };
    window.addEventListener('unhandledrejection', onUnhandled);

    const setDisabled = vi.fn();
    const setError = vi.fn();
    const fill = vi.fn(async () => {
      throw new Error('fill exploded');
    });

    await expect(
      runHandleFill({
        fill,
        refresh: async () => undefined,
        setDisabled,
        setError,
      }),
    ).resolves.toBeUndefined();

    await new Promise((resolve) => setTimeout(resolve, 0));
    window.removeEventListener('unhandledrejection', onUnhandled);

    expect(unhandled).toEqual([]);
    expect(setError).toHaveBeenCalledWith('fill exploded');
    expect(setDisabled).toHaveBeenNthCalledWith(1, true);
    expect(setDisabled).toHaveBeenLastCalledWith(false);
  });
});
