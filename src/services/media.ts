import { readFile, stat } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';
import type { ImageAttachment } from '../clients/errors.js';

export const TELEGRAM_MAX_PHOTO_BYTES = 10 * 1024 * 1024;
export const DISCORD_MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const SUPPORTED_IMAGE_MIME_TYPES: Readonly<Record<string, string>> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export async function loadImageAttachment(
  imagePath: string,
  maxBytes: number,
): Promise<ImageAttachment> {
  const trimmed = imagePath.trim();
  if (trimmed.length === 0) {
    throw new ValidationError('Image path must not be empty');
  }

  const resolvedPath = resolve(trimmed);
  const ext = extname(resolvedPath).toLowerCase();
  const contentType = SUPPORTED_IMAGE_MIME_TYPES[ext];
  if (contentType === undefined) {
    const allowed = Object.keys(SUPPORTED_IMAGE_MIME_TYPES).join(', ');
    throw new ValidationError(
      `Unsupported image extension "${ext || '(none)'}". Allowed: ${allowed}`,
    );
  }

  let fileStat: Awaited<ReturnType<typeof stat>>;
  try {
    fileStat = await stat(resolvedPath);
  } catch {
    throw new ValidationError(`Image file does not exist or cannot be accessed: ${resolvedPath}`);
  }

  if (!fileStat.isFile()) {
    throw new ValidationError(`Image path must point to a regular file: ${resolvedPath}`);
  }

  if (fileStat.size === 0) {
    throw new ValidationError(`Image file is empty: ${resolvedPath}`);
  }

  if (fileStat.size > maxBytes) {
    const limitMb = (maxBytes / (1024 * 1024)).toFixed(1);
    const actualMb = (fileStat.size / (1024 * 1024)).toFixed(1);
    throw new ValidationError(
      `Image file is too large (${actualMb} MB). Maximum allowed size is ${limitMb} MB`,
    );
  }

  const buffer = await readFile(resolvedPath);
  // Copy into a plain ArrayBuffer-backed Uint8Array for strict BlobPart typing.
  const bytes = new Uint8Array(buffer.byteLength);
  bytes.set(buffer);

  return {
    bytes,
    filename: basename(resolvedPath),
    contentType,
  };
}
