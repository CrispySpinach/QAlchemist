import { describe, expect, it } from 'vitest';
import { EvidenceValidator, sanitizeFilename } from '../src/modules/evidence/evidence.validator.js';

const limits = { imageMaxBytes: 1000, logMaxBytes: 200, maxFiles: 3, maxFilenameLength: 255 };
const validator = new EvidenceValidator(limits);

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP'), Buffer.from('VP8 ')]);
const file = (name: string, type: string, data: Buffer | string = PNG) => {
  const buffer = typeof data === 'string' ? Buffer.from(data) : data;
  return { originalname: name, mimetype: type, buffer, size: buffer.length };
};

describe('EvidenceValidator', () => {
  it('accepts valid png, jpeg and webp images', () => {
    expect(validator.validateFile(file('shot.png', 'image/png')).mimeType).toBe('image/png');
    expect(validator.validateFile(file('shot.jpg', 'image/jpeg', JPEG)).mimeType).toBe('image/jpeg');
    expect(validator.validateFile(file('shot.webp', 'image/webp', WEBP)).mimeType).toBe('image/webp');
  });

  it('accepts valid text and json logs', () => {
    const text = validator.validateFile(file('app.log', 'text/plain', 'line one\nline two'));
    expect(text.category).toBe('log');
    expect(text.mimeType).toBe('text/plain');
    expect(validator.validateFile(file('events.json', 'application/json', '{"ok":true}')).mimeType).toBe('application/json');
  });

  it('rejects unsupported MIME types', () => {
    expect(() => validator.validateFile(file('script.sh', 'text/x-shellscript', 'rm -rf /'))).toThrowError(/Only PNG/);
    expect(() => validator.validateFile(file('page.html', 'text/html', '<html>'))).toThrowError(/Only PNG/);
  });

  it('rejects extension/MIME mismatches', () => {
    expect(() => validator.validateFile(file('shot.txt', 'image/png'))).toThrowError(/extension/i);
    expect(() => validator.validateFile(file('events.txt', 'application/json', '{"ok":true}'))).toThrowError(/extension/i);
    expect(() => validator.validateFile(file('shot.png', 'image/jpeg', JPEG))).toThrowError(/extension/i);
    expect(() => validator.validateFile(file('fake.png', 'image/png', Buffer.from('not an image at all')))).toThrowError(/content/i);
  });

  it('rejects malformed content that claims to be an image', () => {
    expect(() => validator.validateFile(file('fake.jpg', 'image/jpeg', PNG))).toThrowError(/content/i);
  });

  it('rejects empty files', () => {
    expect(() => validator.validateFile(file('empty.png', 'image/png', Buffer.alloc(0)))).toThrowError(/empty/i);
    expect(() => validator.validateFile(file('empty.log', 'text/plain', ''))).toThrowError(/empty/i);
    expect(() => validator.validateFile(file('blank.log', 'text/plain', '   \n'))).toThrowError(/empty/i);
  });

  it('rejects binary content in a log', () => {
    expect(() => validator.validateFile(file('bin.log', 'text/plain', Buffer.from([0x00, 0xff, 0x10])))).toThrowError(/UTF-8|binary/i);
  });

  it('rejects invalid JSON logs', () => {
    expect(() => validator.validateFile(file('bad.json', 'application/json', '{not json'))).toThrowError(/valid JSON/i);
  });

  it('enforces the image and log size limits separately', () => {
    const bigImage = Buffer.concat([PNG, Buffer.alloc(limits.imageMaxBytes)]);
    expect(() => validator.validateFile(file('big.png', 'image/png', bigImage))).toThrowError(/exceeds/);
    const bigLog = 'x'.repeat(limits.logMaxBytes + 1);
    expect(() => validator.validateFile(file('big.log', 'text/plain', bigLog))).toThrowError(/exceeds/);
  });

  it('enforces the configured 10 MB image and 2 MB log limits', () => {
    const productionLimits = { imageMaxBytes: 10 * 1024 * 1024, logMaxBytes: 2 * 1024 * 1024, maxFiles: 10, maxFilenameLength: 255 };
    const productionValidator = new EvidenceValidator(productionLimits);
    const exactLog = 'x'.repeat(productionLimits.logMaxBytes);
    expect(productionValidator.validateFile(file('ok.log', 'text/plain', exactLog)).size).toBe(productionLimits.logMaxBytes);
    expect(() => productionValidator.validateFile(file('big.log', 'text/plain', exactLog + 'x'))).toThrowError(/exceeds/);
    const exactImage = Buffer.concat([PNG, Buffer.alloc(productionLimits.imageMaxBytes - PNG.length)]);
    expect(productionValidator.validateFile(file('ok.png', 'image/png', exactImage)).size).toBe(productionLimits.imageMaxBytes);
    expect(() => productionValidator.validateFile(file('big.png', 'image/png', Buffer.concat([exactImage, Buffer.from([0])])))).toThrowError(/exceeds/);
  });

  it('enforces the maximum file count', () => {
    const files = Array.from({ length: limits.maxFiles + 1 }, (_, i) => file(`f${i}.png`, 'image/png'));
    expect(() => validator.validateFiles(files)).toThrowError(/At most/);
  });

  it('sanitizes unsafe filenames and path traversal attempts', () => {
    expect(sanitizeFilename('../../etc/passwd', 255)).toBe('passwd');
    expect(sanitizeFilename('..\\..\\windows\\system32\\cmd.exe', 255)).toBe('cmd.exe');
    expect(sanitizeFilename('..', 255)).toBe('evidence');
    expect(sanitizeFilename('my screenshot (1).png', 255)).toBe('my_screenshot__1_.png');
    expect(sanitizeFilename('a'.repeat(400) + '.png', 255).length).toBe(255);
    const validated = validator.validateFile(file('../../evil/../../shot.png', 'image/png'));
    expect(validated.fileName).toBe('shot.png');
  });

  it('generates a safe storage extension from the validated MIME type', () => {
    expect(validator.storageExtension(validator.validateFile(file('x.jpeg', 'image/jpeg', JPEG)))).toBe('.jpg');
    expect(validator.storageExtension(validator.validateFile(file('x.log', 'text/plain', 'hi')))).toBe('.log');
  });
});
