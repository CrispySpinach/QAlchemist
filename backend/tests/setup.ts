import os from 'node:os';
import path from 'node:path';

// ??= so CI or a local test container can point the suite at its own database.
process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:5432/qalchemist_test';
process.env.SESSION_SECRET ??= 'test-secret-with-at-least-32-characters';
process.env.NODE_ENV ??= 'test';
process.env.AI_PROVIDER ??= 'fake';
// Always isolate test evidence from any developer or production storage directory.
process.env.STORAGE_PROVIDER = 'local';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), 'qalchemist-test-storage', String(process.pid));
