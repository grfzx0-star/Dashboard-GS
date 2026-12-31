import { readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const read = (p) => readFileSync(resolve(root, p), 'utf8');

const manifest = JSON.parse(read('public/manifest.webmanifest'));
const indexHtml = read('index.html');

describe('PWA manifest — installability', () => {
  it('is linked from index.html', () => {
    expect(indexHtml).toContain('rel="manifest"');
    expect(indexHtml).toContain('href="/manifest.webmanifest"');
  });

  it('declares the fields a browser needs to install it', () => {
    expect(manifest.name).toBe('Dashboard-GS');
    expect(manifest.short_name).toBeTruthy();
    expect(manifest.start_url).toBe('/');
    expect(manifest.scope).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toMatch(/^#[0-9a-fA-F]{6}$/);
  });

  it('ships a 192 and a 512 icon that actually exist on disk', () => {
    const sizes = manifest.icons.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');

    for (const icon of manifest.icons) {
      const path = resolve(root, 'public', icon.src.replace(/^\//, ''));
      expect(existsSync(path), `${icon.src} must exist`).toBe(true);
      expect(statSync(path).size).toBeGreaterThan(100);
      expect(icon.type).toBe('image/png');
    }
  });

  it('declares every icon as maskable as well as any', () => {
    for (const icon of manifest.icons) {
      expect(icon.purpose).toContain('any');
      expect(icon.purpose).toContain('maskable');
    }
  });

  it('the PNG files really are PNGs of the declared size', () => {
    for (const icon of manifest.icons) {
      const buf = readFileSync(resolve(root, 'public', icon.src.replace(/^\//, '')));
      expect(buf.slice(1, 4).toString('ascii')).toBe('PNG');
      const [w, h] = icon.sizes.split('x').map(Number);
      expect(buf.readUInt32BE(16)).toBe(w);
      expect(buf.readUInt32BE(20)).toBe(h);
    }
  });

  it('index.html also exposes a touch icon', () => {
    expect(indexHtml).toContain('apple-touch-icon');
    expect(indexHtml).toContain('/icons/icon-192.png');
  });

  it('the service worker precache list is extended with the manifest and icons', () => {
    const config = read('vite.config.js');
    expect(config).toContain("'/manifest.webmanifest'");
    expect(config).toContain('icons');
  });
});
