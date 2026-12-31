import { lstat, open, realpath } from 'node:fs/promises'
import { dirname, join } from 'node:path'

export function validateRequest(args: unknown[], read: boolean) {
  if (!read && args.length === 0) return
  if (read && args.length === 1 && typeof args[0] === 'string' &&
      /^[0-9a-f-]{36}$/.test(args[0])) return
  throw Error('Invalid recording request')
}

// The root is resolved once when the main process selects a directory.
export async function inspect(root: string, name: string) {
  if (!/^[^\\/:*\x00-\x1f?"<>|]+\.(csv|json)$/i.test(name)) throw Error('Invalid file name')
  const path = join(root, name)
  const stat = await lstat(path, { bigint: true })
  if (!stat.isFile() || stat.nlink !== 1n || dirname(await realpath(path)) !== root)
    throw Error('Only regular files inside the recording folder can be opened')
  const limit = name.toLowerCase().endsWith('.csv') ? 64 * 1024 * 1024 : 256 * 1024
  if (!stat.size || stat.size > limit) throw Error('Empty or oversized recording')
  return { path, stat, stamp: [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':') }
}

export async function scopedRead(root: string, name: string, stamp: string) {
  const current = await inspect(root, name)
  const handle = await open(current.path, 'r')
  try {
    const stat = await handle.stat({ bigint: true })
    if (current.stamp !== stamp || stat.dev !== current.stat.dev || stat.ino !== current.stat.ino ||
        stat.size !== current.stat.size || stat.nlink !== 1n) throw Error('File changed')
    const data = Buffer.alloc(Number(stat.size))
    let offset = 0
    while (offset < data.length) {
      const { bytesRead } = await handle.read(data, offset, data.length - offset, offset)
      if (!bytesRead) throw Error('File truncated')
      offset += bytesRead
    }
    if ((await inspect(root, name)).stamp !== stamp) throw Error('File changed')
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: name.toLowerCase().endsWith('.csv') }).decode(data)
  } finally {
    await handle.close()
  }
}
