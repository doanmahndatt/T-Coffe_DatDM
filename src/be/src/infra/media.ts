import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AwsClient } from 'aws4fetch';
import sharp from 'sharp';

/**
 * Menu photos (REQ-PRD-02, REQ-NFR-41): stored in the PUBLIC R2 bucket, the DB keeps only the
 * object key. Uploads are normalised here — resized to ≤ 1024 px, re-encoded as WebP, metadata
 * (GPS, camera) stripped — so whatever a phone sends ends up small and safe.
 *
 * Drivers: `r2` (staging/production), `local` (dev machine without R2 keys, files under
 * `.data/media`, served by /api/media), `memory` (tests).
 */

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_EDGE_PX = 1024;
const ACCEPTED = new Set(['jpeg', 'png', 'webp', 'heif', 'avif']);

export interface MediaStore {
  readonly driver: 'r2' | 'local' | 'memory';
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** Browser URL for a key. */
  url(key: string): string;
  /** Only for the local driver (served by /api/media). */
  read?(key: string): Promise<Uint8Array | null>;
}

export class ImageRejected extends Error {}

/** Resize + re-encode. Throws ImageRejected for anything that is not a real photo. */
export async function processMenuImage(
  input: Uint8Array,
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  if (input.byteLength > MAX_UPLOAD_BYTES) throw new ImageRejected('too-large');
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    meta = await sharp(input).metadata();
  } catch {
    throw new ImageRejected('not-an-image');
  }
  if (!meta.format || !ACCEPTED.has(meta.format)) throw new ImageRejected('not-an-image');
  const { data, info } = await sharp(input, { limitInputPixels: 50_000_000 })
    .rotate() // apply EXIF orientation before metadata is dropped
    .resize({ width: MAX_EDGE_PX, height: MAX_EDGE_PX, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer({ resolveWithObject: true });
  return { bytes: new Uint8Array(data), width: info.width, height: info.height };
}

/** Content-addressed key: the same photo uploaded twice gets the same key (safe retries, INV-08 spirit). */
export function menuImageKey(bytes: Uint8Array): string {
  return `menu/${createHash('sha256').update(bytes).digest('hex').slice(0, 32)}.webp`;
}

export const MENU_IMAGE_KEY_RE = /^menu\/[0-9a-f]{32}\.webp$/;

export class R2Store implements MediaStore {
  readonly driver = 'r2' as const;
  private readonly client: AwsClient;
  constructor(
    private readonly endpoint: string,
    private readonly bucket: string,
    private readonly publicBase: string,
    accessKeyId: string,
    secretAccessKey: string,
  ) {
    this.client = new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto' });
  }
  async put(key: string, bytes: Uint8Array, contentType: string) {
    const res = await this.client.fetch(`${this.endpoint}/${this.bucket}/${key}`, {
      method: 'PUT',
      body: bytes as Uint8Array<ArrayBuffer>,
      headers: {
        'Content-Type': contentType,
        // R2 refuses a chunked upload (411 MissingContentLength). Next.js wraps global fetch and
        // the wrapper drops the length it would otherwise infer, so state it (REQ-NFR-41).
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
    });
    if (!res.ok)
      throw new Error(
        `R2 upload failed: ${res.status} ${await res.text().catch(() => '')}`.slice(0, 300),
      );
  }
  url(key: string) {
    return `${this.publicBase.replace(/\/$/, '')}/${key}`;
  }
}

class LocalStore implements MediaStore {
  readonly driver = 'local' as const;
  constructor(private readonly root: string) {}
  private file(key: string) {
    if (!MENU_IMAGE_KEY_RE.test(key)) throw new Error('bad key');
    return path.join(this.root, ...key.split('/'));
  }
  async put(key: string, bytes: Uint8Array) {
    const f = this.file(key);
    await mkdir(path.dirname(f), { recursive: true });
    await writeFile(f, bytes);
  }
  url(key: string) {
    return `/api/media/${key}`;
  }
  async read(key: string) {
    try {
      return new Uint8Array(await readFile(this.file(key)));
    } catch {
      return null;
    }
  }
}

export class MemoryStore implements MediaStore {
  readonly driver = 'memory' as const;
  readonly objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  async put(key: string, bytes: Uint8Array, contentType: string) {
    this.objects.set(key, { bytes, contentType });
  }
  url(key: string) {
    return `https://media.test/${key}`;
  }
  async read(key: string) {
    return this.objects.get(key)?.bytes ?? null;
  }
}

let cached: MediaStore | undefined;

/** Chooses the driver from the environment once per process. */
export function mediaStore(): MediaStore {
  if (cached) return cached;
  const env = process.env;
  if (env.R2_PUBLIC_BUCKET) {
    const missing = [
      'R2_ACCOUNT_ID',
      'R2_MEDIA_ACCESS_KEY_ID',
      'R2_MEDIA_SECRET_ACCESS_KEY',
      'R2_PUBLIC_BASE_URL',
    ].filter((k) => !env[k]);
    if (missing.length)
      throw new Error(`R2 media is configured but missing: ${missing.join(', ')}`);
    cached = new R2Store(
      `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      env.R2_PUBLIC_BUCKET,
      env.R2_PUBLIC_BASE_URL!,
      env.R2_MEDIA_ACCESS_KEY_ID!,
      env.R2_MEDIA_SECRET_ACCESS_KEY!,
    );
  } else if ((env.APP_ENV ?? 'local') === 'local') {
    cached = new LocalStore(
      path.resolve(env.MEDIA_LOCAL_DIR ?? path.join(process.cwd(), '.data', 'media')),
    );
  } else {
    throw new Error(`APP_ENV=${env.APP_ENV} needs R2_PUBLIC_BUCKET for menu photos (REQ-NFR-41)`);
  }
  return cached;
}

export function setMediaStore(store: MediaStore): void {
  cached = store;
}
