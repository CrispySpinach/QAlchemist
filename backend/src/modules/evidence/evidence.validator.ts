import path from 'node:path';
import { AppError } from '../../middleware/errors.js';

export const IMAGE_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const LOG_MIME_TYPES = ['text/plain', 'application/json', 'text/log'] as const;
export type ImageMimeType = (typeof IMAGE_MIME_TYPES)[number];
export type LogMimeType = (typeof LOG_MIME_TYPES)[number];
export type EvidenceCategory = 'image' | 'log';
export type EvidenceMimeType = ImageMimeType | LogMimeType;

export interface EvidenceLimits {
  imageMaxBytes: number;
  logMaxBytes: number;
  maxFiles: number;
  maxFilenameLength: number;
}

export interface IncomingEvidenceFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

export interface ValidatedEvidenceFile {
  fileName: string;
  mimeType: EvidenceMimeType;
  category: EvidenceCategory;
  size: number;
  buffer: Buffer;
  extension: string;
}

const IMAGE_EXTENSIONS: Record<ImageMimeType, string[]> = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
};

const LOG_EXTENSIONS: Record<string, string[]> = {
  '.txt': ['text/plain'],
  '.log': ['text/plain', 'text/log'],
  '.json': ['application/json'],
};

const KEY_EXTENSIONS: Record<EvidenceMimeType, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/json': '.json',
  'text/plain': '.log',
  'text/log': '.log',
};

function isImageMime(value: string): value is ImageMimeType {
  return (IMAGE_MIME_TYPES as readonly string[]).includes(value);
}

function isLogMime(value: string): value is LogMimeType {
  return (LOG_MIME_TYPES as readonly string[]).includes(value);
}

function detectImageMime(buffer: Buffer): ImageMimeType | null {
  if (buffer.length >= 16
    && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
    && buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
    && buffer.subarray(12, 16).toString('ascii') === 'IHDR') {
    return 'image/png';
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF'
    && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

function validateLogContent(buffer: Buffer, mimeType: LogMimeType): void {
  if (buffer.includes(0)) {
    throw new AppError(400, 'INVALID_FILE_CONTENT', 'Log evidence must be UTF-8 text, not binary content');
  }
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new AppError(400, 'INVALID_FILE_CONTENT', 'Log evidence must be valid UTF-8 text');
  }
  if (!text.trim()) {
    throw new AppError(400, 'INVALID_FILE_CONTENT', 'Log evidence is empty');
  }
  if (mimeType === 'application/json') {
    try {
      JSON.parse(text);
    } catch {
      throw new AppError(400, 'INVALID_FILE_CONTENT', 'JSON log evidence is not valid JSON');
    }
  }
}

export function sanitizeFilename(originalName: string, maxLength: number): string {
  const base = path.posix.basename(originalName.replace(/\\/g, '/'));
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/^\.+/, '')
    .slice(0, maxLength);
  return cleaned && cleaned !== '.' && cleaned !== '..' ? cleaned : 'evidence';
}

export class EvidenceValidator {
  constructor(private readonly limits: EvidenceLimits) {}

  validateFiles(files: readonly IncomingEvidenceFile[]): ValidatedEvidenceFile[] {
    if (files.length > this.limits.maxFiles) {
      throw new AppError(400, 'TOO_MANY_FILES', `At most ${this.limits.maxFiles} evidence files are allowed per request`);
    }
    return files.map((file) => this.validateFile(file));
  }

  validateFile(file: IncomingEvidenceFile): ValidatedEvidenceFile {
    const fileName = sanitizeFilename(file.originalname, this.limits.maxFilenameLength);
    const extension = path.extname(fileName).toLowerCase();
    const declared = file.mimetype.toLowerCase();
    const size = file.buffer.length;

    if (isImageMime(declared)) {
      if (size === 0) throw new AppError(400, 'INVALID_FILE_CONTENT', 'Evidence file is empty');
      if (size > this.limits.imageMaxBytes) {
        throw new AppError(413, 'FILE_TOO_LARGE', `Image evidence exceeds ${this.limits.imageMaxBytes} bytes`);
      }
      const detected = detectImageMime(file.buffer);
      if (!detected) {
        throw new AppError(400, 'INVALID_FILE_CONTENT', 'Image evidence content does not match a supported image format');
      }
      if (detected !== declared) {
        throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Declared image type does not match the actual file content');
      }
      if (extension && !IMAGE_EXTENSIONS[detected].includes(extension)) {
        throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'File extension does not match the image type');
      }
      return {
        fileName,
        mimeType: detected,
        category: 'image',
        size,
        buffer: file.buffer,
        extension: extension || KEY_EXTENSIONS[detected],
      };
    }

    if (isLogMime(declared)) {
      if (size === 0) throw new AppError(400, 'INVALID_FILE_CONTENT', 'Evidence file is empty');
      if (size > this.limits.logMaxBytes) {
        throw new AppError(413, 'FILE_TOO_LARGE', `Log evidence exceeds ${this.limits.logMaxBytes} bytes`);
      }
      if (extension) {
        const compatible = LOG_EXTENSIONS[extension];
        if (!compatible || !compatible.includes(declared)) {
          throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'File extension does not match the log type');
        }
      }
      validateLogContent(file.buffer, declared);
      return {
        fileName,
        mimeType: declared,
        category: 'log',
        size,
        buffer: file.buffer,
        extension: extension || KEY_EXTENSIONS[declared],
      };
    }

    throw new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Only PNG, JPEG, WebP images or text/log files are allowed');
  }

  storageExtension(validated: ValidatedEvidenceFile): string {
    return KEY_EXTENSIONS[validated.mimeType];
  }
}

export const MAX_FILENAME_LENGTH = 255;
