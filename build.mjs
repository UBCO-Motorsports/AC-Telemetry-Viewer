import { build } from 'esbuild'
import { copyFile } from 'node:fs/promises'

await build({
  entryPoints: { main: 'src/main/index.ts', preload: 'src/preload/index.ts' },
  bundle: true, platform: 'node', external: ['electron'], outdir: 'dist',
  outExtension: { '.js': '.cjs' }
})
await build({
  entryPoints: { dashboard: 'src/renderer/index.tsx' },
  bundle: true, outdir: 'dist', minify: true, legalComments: 'eof'
})
await copyFile('src/renderer/index.html', 'dist/index.html')
