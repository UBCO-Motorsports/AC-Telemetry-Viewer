import { expect, it } from 'vitest'
import { mkdtemp, realpath, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { inspect, scopedRead, validateRequest } from '../src/main/files'

it('rejects paths, non-string IDs and extra arguments', () => {
  for (const args of [[], ['../a.csv'], [null], [{}], ['a'.repeat(36), true]])
    expect(() => validateRequest(args, true)).toThrow()
  expect(() => validateRequest(['folder'], false)).toThrow()
  validateRequest([], false)
})

it('rejects traversal, absolute paths, alternate streams, directories and replaced files', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'viewer-')))
  try {
    const file = join(root, 'test.csv')
    await writeFile(file, 'a')
    const { stamp } = await inspect(root, 'test.csv')
    expect(await scopedRead(root, 'test.csv', stamp)).toBe('a')
    for (const path of ['../a.csv', '..\\a.csv', file, 'a:stream.csv', 'a.txt'])
      await expect(inspect(root, path)).rejects.toThrow()
    await writeFile(file, 'changed')
    await expect(scopedRead(root, 'test.csv', stamp)).rejects.toThrow()
    await mkdir(join(root, 'link.csv'))
    await expect(inspect(root, 'link.csv')).rejects.toThrow()
  } finally {
    await rm(root, { recursive: true })
  }
})
