import multer from 'multer';
import { loadConfig } from '../../config/env.js';
import { AppError } from '../../middleware/errors.js';
import { IMAGE_MIME_TYPES, LOG_MIME_TYPES } from './evidence.validator.js';

interface UploadOptions {
  allowLogs: boolean;
  maxFiles: number;
}

/**
 * Buffers a single upload while enforcing its category size limit as bytes arrive,
 * instead of accepting an unbounded stream and checking only afterwards.
 */
class LimitedMemoryStorage implements multer.StorageEngine {
  constructor(
    private readonly limitFor: (file: Express.Multer.File) => number,
  ) {}

  _handleFile(
    _req: Express.Request,
    file: Express.Multer.File,
    callback: (error?: Error | null, info?: Partial<Express.Multer.File>) => void,
  ): void {
    const chunks: Buffer[] = [];
    const limit = this.limitFor(file);
    let size = 0;
    let finished = false;

    const fail = (error: Error) => {
      if (finished) return;
      finished = true;
      chunks.length = 0;
      callback(error);
    };

    file.stream.on('data', (chunk: Buffer) => {
      if (finished) return;
      size += chunk.length;
      if (size > limit) {
        fail(new AppError(413, 'FILE_TOO_LARGE', 'File exceeds the configured size limit'));
        return;
      }
      chunks.push(chunk);
    });
    file.stream.on('end', () => {
      if (finished) return;
      finished = true;
      callback(null, { buffer: Buffer.concat(chunks), size });
    });
    file.stream.on('error', (error: Error) => fail(error));
  }

  _removeFile(
    _req: Express.Request,
    _file: Express.Multer.File,
    callback: (error: Error | null) => void,
  ): void {
    callback(null);
  }
}

export function createEvidenceUpload(options: UploadOptions) {
  const config = loadConfig();
  const allowed = new Set<string>([
    ...IMAGE_MIME_TYPES,
    ...(options.allowLogs ? LOG_MIME_TYPES : []),
  ]);
  return multer({
    storage: new LimitedMemoryStorage((file) => {
      const mime = file.mimetype.toLowerCase();
      return mime.startsWith('image/') ? config.IMAGE_MAX_BYTES : config.LOG_MAX_BYTES;
    }),
    limits: { files: options.maxFiles },
    fileFilter: (_req, file, callback) => {
      if (allowed.has(file.mimetype.toLowerCase())) callback(null, true);
      else callback(new AppError(415, 'UNSUPPORTED_FILE_TYPE', 'Only supported screenshot and log files are allowed'));
    },
  });
}
