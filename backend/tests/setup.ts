// ??= so CI or a local test container can point the suite at its own database.
process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:5432/qalchemist';
process.env.SESSION_SECRET ??= 'test-secret-with-at-least-32-characters';
process.env.NODE_ENV ??= 'test';
process.env.AI_PROVIDER ??= 'fake';
