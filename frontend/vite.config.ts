import path from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import tailwindcss from '@tailwindcss/vite'

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Read VITE_API_URL from repo-root .env (or the deployment environment);
  // fail the build rather than shipping a build that cannot reach the backend.
  const env = loadEnv(mode, rootDir, '')
  const apiUrl = env.VITE_API_URL?.trim()
  if (!apiUrl) {
    throw new Error('VITE_API_URL is required (set it in repo-root .env or the deployment environment)')
  }
  return {
    envDir: rootDir,
    plugins: [react(), tailwindcss()],
  }
})
