import { it, expect, vi } from 'vitest'
import { join, resolve } from 'node:path'
import { inspect } from '../src/main/files'

// Simulate reparse points and hard links without developer-mode privileges.
vi.mock('node:fs/promises', () => ({
  lstat: async (path: string) => ({
    isFile: () => true,
    nlink: path.endsWith('linked.csv') ? 2n : 1n,
    size: 10n
  }),
  realpath: async () => resolve('outside', 'file.csv')
}))

it('rejects a regular-looking file that resolves outside the selected folder', async () => {
  const root = resolve('recordings')
  await expect(inspect(root, 'file.csv')).rejects.toThrow(/inside/)
  await expect(inspect(root, 'linked.csv')).rejects.toThrow(/inside/)
  await expect(inspect(root, join('nested', 'file.csv'))).rejects.toThrow(/Invalid/)
})
