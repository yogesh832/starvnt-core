import { invitationPath } from './basePath.ts';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export interface StoredFileResult {
  url: string;
  storageKey: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: 'local' | 'cloudinary' | 's3';
}

export interface StorageAdapter {
  readonly provider: 'local' | 'cloudinary' | 's3';
  saveFile(params: {
    buffer: Buffer;
    mimeType: string;
    originalName: string;
    weddingId: string;
  }): Promise<StoredFileResult>;
  deleteFile(storageKey: string): Promise<void>;
}

export const ALLOWED_MEDIA_MIMES: Record<string, { ext: string; kind: 'image' | 'video' | 'audio'; maxBytes: number }> = {
  'image/jpeg': { ext: '.jpg', kind: 'image', maxBytes: 10 * 1024 * 1024 },
  'image/png': { ext: '.png', kind: 'image', maxBytes: 10 * 1024 * 1024 },
  'image/webp': { ext: '.webp', kind: 'image', maxBytes: 10 * 1024 * 1024 },
  'video/mp4': { ext: '.mp4', kind: 'video', maxBytes: 25 * 1024 * 1024 },
  'video/webm': { ext: '.webm', kind: 'video', maxBytes: 25 * 1024 * 1024 },
  'audio/mpeg': { ext: '.mp3', kind: 'audio', maxBytes: 10 * 1024 * 1024 },
  'audio/mp4': { ext: '.m4a', kind: 'audio', maxBytes: 10 * 1024 * 1024 },
  'audio/ogg': { ext: '.ogg', kind: 'audio', maxBytes: 10 * 1024 * 1024 },
  'audio/wav': { ext: '.wav', kind: 'audio', maxBytes: 10 * 1024 * 1024 },
};

export function verifyMediaMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  switch (mimeType) {
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    case 'image/webp':
      return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    case 'video/mp4':
    case 'audio/mp4':
      return buffer.subarray(4, 8).toString('ascii') === 'ftyp';
    case 'video/webm':
      return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
    case 'audio/mpeg':
      return (
        buffer.subarray(0, 3).toString('ascii') === 'ID3' ||
        (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
      );
    case 'audio/ogg':
      return buffer.subarray(0, 4).toString('ascii') === 'OggS';
    case 'audio/wav':
      return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WAVE';
    default:
      return false;
  }
}

export class LocalDiskAdapter implements StorageAdapter {
  readonly provider = 'local' as const;
  readonly baseDir: string;

  constructor(baseDir = path.resolve(process.cwd(), 'uploads')) {
    this.baseDir = path.resolve(baseDir);
  }

  async saveFile(params: {
    buffer: Buffer;
    mimeType: string;
    originalName: string;
    weddingId: string;
  }): Promise<StoredFileResult> {
    const spec = ALLOWED_MEDIA_MIMES[params.mimeType];
    if (!spec) {
      throw new Error('Unsupported file format. Allowed: JPEG, PNG, WebP, MP4, WebM, MP3, M4A, OGG, WAV.');
    }
    if (params.buffer.length > spec.maxBytes) {
      throw new Error(`File exceeds maximum size of ${Math.round(spec.maxBytes / (1024 * 1024))}MB for ${spec.kind}.`);
    }
    if (!verifyMediaMagicBytes(params.buffer, params.mimeType)) {
      throw new Error('Uploaded file signature does not match its declared media type.');
    }

    await fs.mkdir(this.baseDir, { recursive: true });
    const safePrefix = params.weddingId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'wed';
    const rand = crypto.randomBytes(10).toString('hex');
    const storageKey = `${safePrefix}-${Date.now()}-${rand}${spec.ext}`;
    const resolved = path.resolve(this.baseDir, storageKey);

    // Strict path traversal confinement
    if (!resolved.startsWith(this.baseDir + path.sep)) {
      throw new Error('Invalid storage path.');
    }

    await fs.writeFile(resolved, params.buffer);

    return {
      url: invitationPath(`/api/media/${storageKey}`),
      storageKey,
      mimeType: params.mimeType,
      sizeBytes: params.buffer.length,
      storageProvider: 'local',
    };
  }

  async deleteFile(storageKey: string): Promise<void> {
    const clean = path.basename(storageKey);
    const resolved = path.resolve(this.baseDir, clean);
    if (!resolved.startsWith(this.baseDir + path.sep)) return;
    await fs.unlink(resolved).catch(() => {});
  }
}

export class CloudinaryAdapter implements StorageAdapter {
  readonly provider = 'cloudinary' as const;
  async saveFile(): Promise<StoredFileResult> {
    throw new Error(
      'Cloudinary storage is selected but CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET are not configured.'
    );
  }
  async deleteFile(): Promise<void> {}
}

export class S3Adapter implements StorageAdapter {
  readonly provider = 's3' as const;
  async saveFile(): Promise<StoredFileResult> {
    throw new Error(
      'S3 storage is selected but AWS_S3_BUCKET, AWS_ACCESS_KEY_ID, and AWS_SECRET_ACCESS_KEY are not configured.'
    );
  }
  async deleteFile(): Promise<void> {}
}

export function getStorageAdapter(): StorageAdapter {
  const mode = (process.env.STORAGE_ADAPTER || 'local').toLowerCase();
  if (mode === 'cloudinary') return new CloudinaryAdapter();
  if (mode === 's3') return new S3Adapter();
  return new LocalDiskAdapter();
}
