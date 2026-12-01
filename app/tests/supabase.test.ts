import { createClient } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadShared, saveShared } from '../src/lib/supabase'
import { seedData } from '../src/lib/tracker-types'

afterEach(() => vi.unstubAllGlobals())

function client() {
  return createClient('https://example.supabase.co', 'public-test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
}

describe('shared storage', () => {
  it('loads the public document and revision', async () => {
    const data = seedData()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data, revision: 3 }), { status: 200 })))
    expect(await loadShared(client())).toEqual({ data, revision: 3 })
  })

  it('sends the expected revision with a save and returns the new revision', async () => {
    const data = seedData()
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify([{ data, revision: 4 }]), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    expect(await saveShared(client(), { data, revision: 3 }, data)).toEqual({ data, revision: 4 })
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ expected_revision: 3, new_data: data })
  })

  it('reports an initialization or edit conflict instead of overwriting', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(new Response('[]', { status: 200 }))))
    const data = seedData()
    await expect(saveShared(client(), { data, revision: null }, data)).rejects.toThrow('changed elsewhere')
    await expect(saveShared(client(), { data, revision: 3 }, data)).rejects.toThrow('changed elsewhere')
  })

  it('surfaces database authorization errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: 'not an approved editor' }), { status: 403 })))
    const data = seedData()
    await expect(saveShared(client(), { data, revision: 1 }, data)).rejects.toThrow('not an approved editor')
  })
})
