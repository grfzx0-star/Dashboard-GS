import { describe, it, expect } from 'vitest';
import { translations, createT } from './i18n.js';

const IMPORT_KEYS = ['importPreview', 'importReplaceWarning', 'confirmImport', 'importApplied'];

describe('i18n — import preview strings', () => {
  for (const lang of ['en', 'de', 'ar']) {
    it(`${lang} defines every import-preview key as a non-empty string`, () => {
      for (const key of IMPORT_KEYS) {
        const value = translations[lang][key];
        expect(typeof value, `${lang}.${key}`).toBe('string');
        expect(value.trim().length, `${lang}.${key}`).toBeGreaterThan(0);
      }
    });
  }

  it('createT returns the Arabic string for ar and falls back to English', () => {
    expect(createT('ar')('confirmImport')).toBe('تأكيد الاستيراد');
    expect(createT('xx')('confirmImport')).toBe(translations.en.confirmImport);
  });

  it('the Arabic warning is not the English text', () => {
    expect(translations.ar.importReplaceWarning).not.toBe(translations.en.importReplaceWarning);
  });
});

import { revisionOf } from './utils.js';

describe('phase 3 — the revision a preview is pinned to', () => {
  it('uses the snapshot revision', () => expect(revisionOf({ revision: 7 })).toBe(7));
  it('falls back to 0 for a workspace created before revisions', () => {
    expect(revisionOf({})).toBe(0);
    expect(revisionOf(null)).toBe(0);
    expect(revisionOf({ revision: 'x' })).toBe(0);
  });
});
