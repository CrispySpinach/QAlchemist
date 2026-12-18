import { loadConfig, type AppConfig } from '../../../config/env.js';
import { LocalStorageProvider } from './local-storage.provider.js';
import { R2StorageProvider } from './r2-storage.provider.js';
import { StorageError, type ObjectStorageProvider } from './object-storage.provider.js';

type StorageConfig = Pick<AppConfig,
  | 'STORAGE_PROVIDER'
  | 'UPLOAD_DIR'
  | 'R2_ACCOUNT_ID'
  | 'R2_ACCESS_KEY_ID'
  | 'R2_SECRET_ACCESS_KEY'
  | 'R2_BUCKET_NAME'
  | 'R2_ENDPOINT'
  | 'R2_REGION'
>;

let activeProvider: ObjectStorageProvider | null = null;
const providers = new Map<string, ObjectStorageProvider>();

function buildProvider(providerId: StorageConfig['STORAGE_PROVIDER'], config: StorageConfig): ObjectStorageProvider {
  switch (providerId) {
    case 'local':
      return new LocalStorageProvider(config.UPLOAD_DIR);
    case 'r2': {
      const endpoint = config.R2_ENDPOINT.trim()
        || (config.R2_ACCOUNT_ID.trim()
          ? `https://${config.R2_ACCOUNT_ID.trim()}.r2.cloudflarestorage.com`
          : '');
      return new R2StorageProvider({
        endpoint,
        bucket: config.R2_BUCKET_NAME,
        accessKeyId: config.R2_ACCESS_KEY_ID,
        secretAccessKey: config.R2_SECRET_ACCESS_KEY,
        region: config.R2_REGION,
      });
    }
  }
}

/** Provider selection/registration point. */
export function createStorageProvider(config: StorageConfig): ObjectStorageProvider {
  return buildProvider(config.STORAGE_PROVIDER, config);
}

export function initializeStorageProvider(config: StorageConfig): ObjectStorageProvider {
  providers.clear();
  activeProvider = createStorageProvider(config);
  providers.set(activeProvider.providerId, activeProvider);
  return activeProvider;
}

/**
 * Return the active provider, or the adapter recorded on a legacy metadata row.
 * Switching providers does not move existing objects; both must remain readable
 * while old records exist.
 */
export function getStorageProvider(providerId?: string): ObjectStorageProvider {
  if (!activeProvider) initializeStorageProvider(loadConfig());
  const active = activeProvider!;
  if (!providerId || providerId === active.providerId) return active;
  const cached = providers.get(providerId);
  if (cached) return cached;
  if (providerId !== 'local' && providerId !== 'r2') {
    throw new StorageError(`Unknown storage provider: ${providerId}`);
  }
  const provider = buildProvider(providerId, loadConfig());
  providers.set(providerId, provider);
  return provider;
}
