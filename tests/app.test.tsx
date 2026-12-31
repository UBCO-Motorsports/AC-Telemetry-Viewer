import type { ReactElement, ComponentProps } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from '../src/renderer/App'
import { Toolbar } from '../src/renderer/components/layout/Toolbar'
import { StatusMessage } from '../src/renderer/components/ui'
import type { Catalog, Run } from '../src/telemetry/model'

// Drive the top-level event handlers without a desktop or real Electron bridge.
const hooks = vi.hoisted(() => ({ state: [] as unknown[], index: 0, mount: undefined as (() => void) | undefined }))
vi.mock('react', async importOriginal => {
  const react = await importOriginal<typeof import('react')>()
  function state(value: unknown) {
    const i = hooks.index++
    if (i >= hooks.state.length) hooks.state.push(value)
    return [hooks.state[i], (next: unknown) => { hooks.state[i] = next }]
  }
  return { ...react, useState: state, useRef: (current: unknown) => state({ current })[0],
    useEffect: (effect: () => void) => { hooks.mount ??= effect } }
})

function screen() {
  hooks.index = 0
  const children = App().props.children as ReactElement[]
  return {
    toolbar: children.find(c => c?.type === Toolbar)!.props as ComponentProps<typeof Toolbar>,
    status: children.find(c => c?.type === 'span')!.props as { children: string; role: string },
    error: children.find(c => c?.type === StatusMessage)?.props as { children: (string | ReactElement<{ onClick: () => void }>)[] } | undefined
  }
}

const lap = { id: 'latest', track: 'test', release: '1', synthetic: false } as Run
const other = { ...lap, id: 'earlier', release: '2' }
const fake = { ...lap, synthetic: true, id: 'fake' }
const data: Catalog = { folder: 'test', runs: [fake, lap, other], incomplete: [], notices: [] }

function mount() {
  let activate = () => {}
  const viewer = {
    onActivate: (cb: () => void) => { activate = cb },
    discover: vi.fn(async () => data),
    chooseFolder: vi.fn(async () => data),
    read: vi.fn(async (id: string) => data.runs.find(r => r.id === id) as Run)
  }
  vi.stubGlobal('window', { viewer })
  screen()
  hooks.mount!()
  return { viewer, activate }
}

afterEach(() => {
  hooks.state = []
  hooks.mount = undefined
  vi.unstubAllGlobals()
})

it('skips synthetic defaults, numbers by release and announces comparison on pick, refresh and activation', async () => {
  const { viewer, activate } = mount()
  await vi.waitFor(() => expect(screen().toolbar.run).toBe(lap))
  expect(screen().toolbar.number(other.id)).toBe('—')
  for (const pick of [true, false]) {
    screen().toolbar.setPanel('live')
    await screen().toolbar.refresh(pick)
    expect(screen().status).toMatchObject({ role: 'status', children: 'Run comparison' })
  }
  screen().toolbar.setPanel('history')
  activate()
  await vi.waitFor(() => expect(screen().toolbar.busy).toBe(false))
  expect(screen().toolbar.panel).toBe('runs')
  expect(viewer.chooseFolder).toHaveBeenCalledOnce()
  expect(viewer.discover).toHaveBeenCalledTimes(3)
  expect(viewer.read.mock.calls.flat()).toEqual(Array(4).fill('latest'))
})

it('ignores delayed reads, leaves a previous selection intact on failure and retries the requested ID', async () => {
  const { viewer, activate } = mount()
  await vi.waitFor(() => expect(screen().toolbar.run).toBe(lap))
  let resolve!: (r: Run) => void
  viewer.read.mockReturnValueOnce(new Promise<Run>(done => { resolve = done }))
  const slow = screen().toolbar.choose(other.id)
  activate()
  await vi.waitFor(() => expect(screen().toolbar.busy).toBe(false))
  resolve(other)
  await slow
  expect(screen().toolbar.run).toBe(lap)
  viewer.read.mockRejectedValueOnce(Error('read failed'))
  await screen().toolbar.choose(other.id)
  expect(screen().toolbar.run).toBe(lap)
  expect(screen().error?.children[0]).toMatch(/Could not read/)
  const retry = screen().error!.children.find(child => typeof child !== 'string')
  retry!.props.onClick()
  await vi.waitFor(() => expect(screen().toolbar.run).toBe(other))
  expect(screen().error).toBeUndefined()
})

it('reports an initial read failure separately, retries the new catalog ID and never auto-opens examples', async () => {
  const { viewer } = mount()
  viewer.read.mockRejectedValueOnce(Error('file changed'))
  await vi.waitFor(() => expect(screen().error).toBeDefined())
  expect(screen().toolbar.run).toBeUndefined()
  expect(screen().toolbar.catalog.runs).toHaveLength(3)
  screen().error!.children.find(child => typeof child !== 'string')!.props.onClick()
  await vi.waitFor(() => expect(screen().toolbar.run).toBe(lap))
  viewer.discover.mockResolvedValueOnce({ ...data, runs: [fake] })
  await screen().toolbar.refresh()
  expect(screen().toolbar.run).toBeUndefined()
  expect(viewer.read.mock.calls.flat()).toEqual(['latest', 'latest'])
})
