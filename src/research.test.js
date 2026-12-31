import { describe, it, expect } from 'vitest';
import { validateResearchInput } from './research.js';

describe('research input validation', () => {
  it('accepts empty fields (they are optional)', () => {
    expect(validateResearchInput({ date: '', url: '' })).toEqual({ ok: true });
    expect(validateResearchInput({})).toEqual({ ok: true });
    expect(validateResearchInput()).toEqual({ ok: true });
  });

  it('accepts a valid date', () => {
    expect(validateResearchInput({ date: '2026-12-31' }).ok).toBe(true);
    expect(validateResearchInput({ date: '2026-12' }).ok).toBe(true);
  });

  it('rejects an impossible date', () => {
    expect(validateResearchInput({ date: '2026-02-31' }).ok).toBe(false);
    expect(validateResearchInput({ date: '2026-99' }).ok).toBe(false);
    expect(validateResearchInput({ date: '31.12.2026' }).ok).toBe(false);
  });

  it('accepts http and https urls', () => {
    expect(validateResearchInput({ url: 'https://example.org/a' }).ok).toBe(true);
    expect(validateResearchInput({ url: 'http://example.org' }).ok).toBe(true);
  });

  it('rejects a non-http scheme', () => {
    const r = validateResearchInput({ url: 'javascript:alert(1)' });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('scheme not allowed');
  });

  it('rejects a malformed url', () => {
    expect(validateResearchInput({ url: 'not a url' }).ok).toBe(false);
  });

  it('trims before validating', () => {
    expect(validateResearchInput({ date: '  2026-12-31  ', url: '  https://example.org  ' }).ok).toBe(true);
  });
});
