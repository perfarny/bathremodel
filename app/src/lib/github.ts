import { parseTrackerData } from './tracker-parse'
import type { TrackerData } from './tracker-types'

const REPO = 'perfarny/bathremodel'
const BRANCH = 'main'
const DATA_PATH = 'bathroom-remodel-tracker-old/data/tracker-data.json'
const API = `https://api.github.com/repos/${REPO}`
const RAW_DATA = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${DATA_PATH}`

export interface Snapshot {
  data: TrackerData
  sha: string
}

function headers(token?: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(token ? { Authorization: 'Bearer' + ' ' + token } : {}),
  }
}

function encodeBytes(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(binary)
}

async function check(response: Response): Promise<void> {
  if (response.ok) return
  if (response.status === 409 || response.status === 422) {
    throw new Error('The saved data may have changed elsewhere. Reload the latest data before saving again.')
  }
  if (response.status === 401 || response.status === 403 || response.status === 404) {
    throw new Error('GitHub denied access. Check the repository visibility, token, permissions, and branch protection.')
  }
  throw new Error(`GitHub request failed (${response.status}). Please try again.`)
}

export async function loadSnapshot(): Promise<Snapshot> {
  const response = await fetch(`${RAW_DATA}?v=${crypto.randomUUID()}`, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error(`Could not load the public tracker data from GitHub (${response.status}). Please try again.`)
  }
  const bytes = new Uint8Array(await response.arrayBuffer())
  // The Contents API requires the Git blob SHA of the exact bytes being edited.
  const prefix = new TextEncoder().encode(`blob ${bytes.length}\0`)
  const blob = new Uint8Array(prefix.length + bytes.length)
  blob.set(prefix)
  blob.set(bytes, prefix.length)
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', blob))
  const sha = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('')
  const data = parseTrackerData(JSON.parse(new TextDecoder().decode(bytes)))
  if (!data) throw new Error('The shared backup is invalid.')
  return { data, sha }
}

export async function saveSnapshot(token: string, snapshot: Snapshot, data: TrackerData): Promise<Snapshot> {
  if (!token) throw new Error('Connect a GitHub access token to save changes.')
  const content = encodeBytes(new TextEncoder().encode(JSON.stringify(data, null, 2) + '\n'))
  const response = await fetch(`${API}/contents/${DATA_PATH}`, {
    method: 'PUT',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: 'Update bathroom remodel tracker', content, sha: snapshot.sha, branch: BRANCH }),
  })
  await check(response)
  const body: unknown = await response.json()
  if (!body || typeof body !== 'object' || !('content' in body) || !body.content ||
      typeof body.content !== 'object' || !('sha' in body.content) || typeof body.content.sha !== 'string') {
    throw new Error('GitHub saved the change but returned an unreadable response. Reload before editing again.')
  }
  return { data, sha: body.content.sha }
}

export async function uploadReceipt(token: string, file: File): Promise<string> {
  if (!token) throw new Error('Connect a GitHub access token to upload images.')
  const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
  const extension = extensions[file.type]
  if (!extension || file.size === 0 || file.size > 700_000) {
    throw new Error('Choose a JPEG, PNG, or WebP image smaller than 700 KB.')
  }
  const name = `${crypto.randomUUID()}.${extension}`
  const path = `receipts/${name}`
  const response = await fetch(`${API}/contents/${path}`, {
    method: 'PUT',
    headers: { ...headers(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Add redacted receipt image',
      content: encodeBytes(new Uint8Array(await file.arrayBuffer())),
      branch: BRANCH,
    }),
  })
  await check(response)
  return `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${path}`
}
