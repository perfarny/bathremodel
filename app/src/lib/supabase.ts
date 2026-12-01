import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { parseTrackerData } from './tracker-parse'
import type { TrackerData } from './tracker-types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase = url && key ? createClient(url, key) : null

export interface Snapshot {
  data: TrackerData
  revision: number | null
}

function parseRow(row: unknown): Snapshot {
  if (!row || typeof row !== 'object' || !('data' in row) || !('revision' in row) ||
      typeof row.revision !== 'number' || !Number.isSafeInteger(row.revision)) {
    throw new Error('The shared tracker record is invalid.')
  }
  const data = parseTrackerData(row.data)
  if (!data) throw new Error('The shared tracker data is invalid.')
  return { data, revision: row.revision }
}

export async function loadShared(client: SupabaseClient): Promise<Snapshot | null> {
  const { data, error } = await client.from('tracker_document').select('data, revision').eq('id', 1).maybeSingle()
  if (error) throw new Error(`Could not load shared tracker: ${error.message}`)
  return data ? parseRow(data) : null
}

export async function saveShared(client: SupabaseClient, snapshot: Snapshot, data: TrackerData): Promise<Snapshot> {
  const result = await client.rpc('save_tracker', { expected_revision: snapshot.revision, new_data: data })
  if (result.error) throw new Error(`Could not save tracker: ${result.error.message}`)
  if (!Array.isArray(result.data) || result.data.length === 0) {
    throw new Error('The tracker changed elsewhere. Reload before saving again.')
  }
  return parseRow(result.data[0])
}
