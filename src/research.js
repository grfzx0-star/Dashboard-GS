/**
 * Phase 2 — research input validation.
 *
 * Mirrors the rules `validateSnapshot()` already enforces for research records,
 * so the user sees the reason while typing instead of after the write.
 */
import { isValidPublishedAt } from './db.js';

export function validateResearchInput({ date, url } = {}) {
  const d = typeof date === 'string' ? date.trim() : '';
  const u = typeof url === 'string' ? url.trim() : '';

  if (d && !isValidPublishedAt(d)) {
    return { ok: false, reason: 'research date must be a valid YYYY-MM or YYYY-MM-DD date' };
  }

  if (u) {
    let parsed;
    try {
      parsed = new URL(u);
    } catch {
      return { ok: false, reason: 'research url is not a valid URL' };
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { ok: false, reason: `research url scheme not allowed: ${parsed.protocol}` };
    }
  }

  return { ok: true };
}
