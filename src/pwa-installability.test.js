import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = resolve(root, 'public/manifest.webmanifest');
const indexPath = resolve(root, 'index.html');

describe('PWA installability metadata', () => {
  it('links the web app manifest from the document head', () => {
    const html = readFileSync(indexPath, 'utf8');
    expect(html).toMatch(/<link\s+rel=["']manifest["']\s+href=["']\/manifest\.webmanifest["']\s*\/?\s*>/i);
  });

  it('declares standalone launch metadata and a same-origin start URL', () => {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    expect(manifest.name).toBeTruthy();
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#0F172A');
    expect(manifest.background_color).toBeTruthy();
  });

  it('declares a scalable app icon usable for any and maskable contexts', () => {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    expect(manifest.icons).toContainEqual(expect.objectContaining({
      src: '/icons/app-icon.svg',
      sizes: 'any',
      type: 'image/svg+xml',
      purpose: 'any maskable',
    }));
    const icon = readFileSync(resolve(root, 'public/icons/app-icon.svg'), 'utf8');
    expect(icon).toMatch(/<svg\b/i);
    expect(icon).toMatch(/viewBox=["']0 0 512 512["']/);
  });
});
