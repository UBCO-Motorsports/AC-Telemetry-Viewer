import { build } from 'esbuild'
import { copyFile, mkdir, readdir } from 'node:fs/promises'

await build({
  entryPoints: { main: 'src/main/index.ts', preload: 'src/preload/index.ts' },
  bundle: true, platform: 'node', external: ['electron'], outdir: 'dist',
  outExtension: { '.js': '.cjs' }
})
await build({
  entryPoints: { dashboard: 'src/renderer/index.tsx' },
  loader: { '.woff2': 'file', '.ttf': 'file' },
  bundle: true, outdir: 'dist', minify: true, legalComments: 'eof'
})
await copyFile('src/renderer/index.html', 'dist/index.html')
await copyFile('src/renderer/assets/ubco-motorsports.png', 'dist/ubco-motorsports.png')
await copyFile('src/renderer/assets/viewer-icon.png', 'dist/viewer-icon.png')
await mkdir('dist/licenses', { recursive: true })
for (const name of await readdir('src/renderer/assets')) {
  if (name.endsWith('.txt')) await copyFile('src/renderer/assets/' + name, 'dist/licenses/' + name)
}
