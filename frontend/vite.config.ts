import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { resolveApiBaseUrl } from './src/services/apiConfig.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Read VITE_API_URL from repo-root .env (or the deployment environment).
  // Production builds fail clearly instead of silently falling back to localhost;
  // local development keeps the http://localhost:3000 fallback in apiConfig.ts.
  const env = loadEnv(mode, rootDir, '')
  resolveApiBaseUrl(env.VITE_API_URL, mode === 'production')
  return {
    envDir: rootDir,
    plugins: [react(), tailwindcss()],
  }
})
