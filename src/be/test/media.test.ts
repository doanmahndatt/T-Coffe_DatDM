import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { MENU_IMAGE_KEY_RE, R2Store, menuImageKey, processMenuImage } from '../src/infra/media';

const photo = () =>
  sharp({ create: { width: 120, height: 90, channels: 3, background: '#6b3e26' } })
    .png()
    .toBuffer();

describe('menu photos on R2 (REQ-NFR-41)', () => {
  it('states Content-Length and signs it: R2 refuses a chunked upload with 411', async () => {
    const bytes = new Uint8Array([1, 2, 3, 4, 5]);
    let sent: Request | undefined;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      sent = input as Request;
      return new Response('', { status: 200 });
    });
    try {
      const store = new R2Store(
        'https://acc.r2.cloudflarestorage.com',
        'bucket',
        'https://cdn.test',
        'id',
        'secret',
      );
      await store.put('menu/0123456789abcdef0123456789abcdef.webp', bytes, 'image/webp');
    } finally {
      fetchSpy.mockRestore();
    }
    expect(sent?.method).toBe('PUT');
    expect(sent?.headers.get('content-length')).toBe('5');
  });

  it('upload failures carry the status and R2 message', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        new Response('<Error><Code>MissingContentLength</Code></Error>', { status: 411 }),
      );
    try {
      const store = new R2Store(
        'https://acc.r2.cloudflarestorage.com',
        'b',
        'https://cdn.test',
        'id',
        'secret',
      );
      await expect(
        store.put('menu/0123456789abcdef0123456789abcdef.webp', new Uint8Array([1]), 'image/webp'),
      ).rejects.toThrow(/411.*MissingContentLength/s);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('the public URL is the base plus the key, with no double slash', () => {
    const store = new R2Store(
      'https://acc.r2.cloudflarestorage.com',
      'b',
      'https://cdn.test/',
      'id',
      'secret',
    );
    expect(store.url('menu/0123456789abcdef0123456789abcdef.webp')).toBe(
      'https://cdn.test/menu/0123456789abcdef0123456789abcdef.webp',
    );
  });

  it('the key is the content hash, so the same photo uploads once', async () => {
    const png = await photo();
    const a = await processMenuImage(new Uint8Array(png));
    const b = await processMenuImage(new Uint8Array(png));
    expect(menuImageKey(a.bytes)).toBe(menuImageKey(b.bytes));
    expect(menuImageKey(a.bytes)).toMatch(MENU_IMAGE_KEY_RE);
  });
});
