import { loadConfig, type AppConfig } from '../../../config/env.js';
import { LocalStorageProvider } from './local-storage.provider.js';
import type { ObjectStorageProvider } from './object-storage.provider.js';

let activeProvider: ObjectStorageProvider | null = null;

/** Provider selection/registration point. Only the local adapter exists in this phase. */
export function createStorageProvider(config: Pick<AppConfig, 'STORAGE_PROVIDER' | 'UPLOAD_DIR'>): ObjectStorageProvider {
  switch (config.STORAGE_PROVIDER) {
    case 'local':
      return new LocalStorageProvider(config.UPLOAD_DIR);
  }
}

export function initializeStorageProvider(config: Pick<AppConfig, 'STORAGE_PROVIDER' | 'UPLOAD_DIR'>): ObjectStorageProvider {
  activeProvider = createStorageProvider(config);
  return activeProvider;
}

export function getStorageProvider(): ObjectStorageProvider {
  activeProvider ??= createStorageProvider(loadConfig());
  return activeProvider;
}
