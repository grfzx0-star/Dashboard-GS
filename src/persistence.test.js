import { describe, it, expect, vi } from 'vitest';
import { commitWithPersistence } from './persistence.js';

function harness(saveStateImpl) {
  const calls = { snapshot: 0, error: [] };
  return {
    calls,
    opts: {
      saveState: saveStateImpl,
      setSnapshot: vi.fn(() => { calls.snapshot += 1; }),
      setError: vi.fn((msg) => { calls.error.push(msg); }),
    },
  };
}

describe('commitWithPersistence (C-2)', () => {
  it('saves first and only then updates the in-memory state', async () => {
    const order = [];
    const opts = {
      saveState: vi.fn(async () => { order.push('save'); }),
      setSnapshot: vi.fn(() => { order.push('snapshot'); }),
      setError: vi.fn(),
    };
    const ok = await commitWithPersistence({ schemaVersion: 3 }, opts);
    expect(ok).toBe(true);
    expect(order).toEqual(['save', 'snapshot']);
    expect(opts.setError).toHaveBeenCalledWith('');
  });

  it('keeps the previous state when the save fails', async () => {
    const h = harness(async () => { throw new Error('QuotaExceededError'); });
    const ok = await commitWithPersistence({ schemaVersion: 3 }, h.opts);
    expect(ok).toBe(false);
    expect(h.opts.setSnapshot).not.toHaveBeenCalled();
    expect(h.calls.snapshot).toBe(0);
    expect(h.calls.error[0]).toBe('Save failed: QuotaExceededError');
  });

  it('propagates a non-Error rejection as text', async () => {
    const h = harness(async () => { throw 'blocked'; });
    const ok = await commitWithPersistence({}, h.opts);
    expect(ok).toBe(false);
    expect(h.calls.error[0]).toBe('Save failed: blocked');
  });
});
