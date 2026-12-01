import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadSnapshot, saveSnapshot, uploadReceipt } from '../src/lib/github'
import { seedData } from '../src/lib/tracker-types'

afterEach(() => vi.unstubAllGlobals())

describe('GitHub storage', () => {
  it('reads public data without a token', async () => {
    const data = seedData()
    const content = Buffer.from(JSON.stringify(data)).toString('base64')
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ content, sha: 'abc' })))
    vi.stubGlobal('fetch', fetch)
    const result = await loadSnapshot()
    expect(result.data).toEqual(data)
    expect(result.sha).toBe('abc')
    expect(fetch.mock.calls[0][1].headers.Authorization).toBeUndefined()
  })

  it('requires a token and includes the loaded file SHA on save', async () => {
    const data = seedData()
    const snapshot = { data, sha: 'oldsha' }
    await expect(saveSnapshot('', snapshot, data)).rejects.toThrow('token')
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ content: { sha: 'newsha' } })))
    vi.stubGlobal('fetch', fetch)
    expect((await saveSnapshot('example', snapshot, data)).sha).toBe('newsha')
    expect(JSON.parse(fetch.mock.calls[0][1].body).sha).toBe('oldsha')
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer' + ' example')
  })

  it('refuses to overwrite a conflicting edit', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 409 })))
    const data = seedData()
    await expect(saveSnapshot('example', { data, sha: 'stale' }, data)).rejects.toThrow('changed elsewhere')
  })

  it('rejects unsupported images before making a request', async () => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    const image = new File(['<svg/>'], 'receipt.svg', { type: 'image/svg+xml' })
    await expect(uploadReceipt('example', image)).rejects.toThrow('JPEG, PNG, or WebP')
    expect(fetch).not.toHaveBeenCalled()
  })
})
