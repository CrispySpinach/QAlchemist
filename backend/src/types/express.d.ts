import type { User } from '../modules/auth/auth.types.js';

declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

export {};
