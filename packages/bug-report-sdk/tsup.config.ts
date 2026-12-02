import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  // dts disabled: tsup's rollup-plugin-dts needs the TS5 compiler API, which the
  // workspace-root typescript@7 does not ship. Declarations come from tsc instead.
  dts: false,
  clean: true,
  sourcemap: true,
})
