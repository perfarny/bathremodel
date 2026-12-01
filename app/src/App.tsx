import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import './App.css'
import { Overview } from './Overview'
import { Costs } from './Costs'
import { ActionPlan } from './ActionPlan'
import { Decisions } from './Decisions'
import { costsToCsv } from './lib/tracker-calc'
import { loadSnapshot as loadGitHubSnapshot, saveSnapshot as saveGitHubSnapshot, type Snapshot as GitHubSnapshot } from './lib/github'
import { loadShared, saveShared, supabase, type Snapshot } from './lib/supabase'
import { parseTrackerData } from './lib/tracker-parse'
import type { TrackerData } from './lib/tracker-types'

type Section = 'overview' | 'costs' | 'plan' | 'decisions' | 'backup'

const nav: { id: Section; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'costs', label: 'Costs' },
  { id: 'plan', label: 'Action plan' },
  { id: 'decisions', label: 'Selections & decisions' },
  { id: 'backup', label: 'Backup' },
]

export default function App() {
  const [section, setSection] = useState<Section>('overview')
  const [targetTask, setTargetTask] = useState<string | null>(null)
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [data, setData] = useState<TrackerData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [authorizedUser, setAuthorizedUser] = useState('')
  const [githubSnapshot, setGitHubSnapshot] = useState<GitHubSnapshot | null>(null)
  const [token, setToken] = useState(() => supabase ? '' : localStorage.getItem('bathremodel-github-token') ?? '')
  const [githubUser, setGitHubUser] = useState('')
  const [email, setEmail] = useState('')
  const [showSignIn, setShowSignIn] = useState(false)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (supabase) localStorage.removeItem('bathremodel-github-token')
    void (async () => {
      const shared = supabase ? await loadShared(supabase) : null
      if (shared) return shared
      const existing = await loadGitHubSnapshot()
      if (!supabase) setGitHubSnapshot(existing)
      return { data: existing.data, revision: null }
    })().then((result) => {
      setSnapshot(result)
      setData(result.data)
    }).catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load tracker')).finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    if (supabase || !token) return
    let active = true
    void fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } })
      .then(async (response) => {
        if (!response.ok) throw new Error('GitHub token was rejected.')
        const user = await response.json() as { login?: string }
        if (active) setGitHubUser(user.login?.toLowerCase() ?? '')
      }).catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : 'Could not verify GitHub token.') })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !session) return
    let active = true
    void supabase.rpc('is_tracker_editor').then(({ data: allowed, error: authError }) => {
      if (!active) return
      if (authError) {
        setError(`Could not check editing access: ${authError.message}`)
      } else {
        setAuthorizedUser(allowed === true ? session.user.id : '')
      }
    })
    return () => { active = false }
  }, [session])

  const legacyEditors = (import.meta.env.VITE_EDITOR_LOGINS as string | undefined)?.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) ?? []
  const legacyCanEdit = Boolean(!supabase && token && githubUser && (legacyEditors.length ? legacyEditors.includes(githubUser) : githubUser === 'perfarny'))
  const canEdit = supabase ? Boolean(session && authorizedUser === session.user.id) : legacyCanEdit
  async function update(next: TrackerData) {
    if (!snapshot || !canEdit) {
      setError('Sign in with an approved email address to save changes.')
      return false
    }
    setSaving(true)
    setError('')
    try {
      if (supabase) {
        const result = await saveShared(supabase, snapshot, next)
        setSnapshot(result)
        setData(result.data)
      } else {
        if (!githubSnapshot) throw new Error('The GitHub copy is not loaded.')
        const result = await saveGitHubSnapshot(token, githubSnapshot, next)
        setGitHubSnapshot(result)
        setData(result.data)
      }
      return true
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save change.')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function signIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!supabase) return
    setError('')
    setMessage('')
    const { error: authError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.href).href },
    })
    if (authError) setError(`Could not send sign-in link: ${authError.message}`)
    else setMessage('Check your email for a sign-in link. Open it on this device.')
  }

  async function signOut() {
    if (!supabase) return
    const { error: authError } = await supabase.auth.signOut()
    if (authError) setError(`Could not sign out: ${authError.message}`)
    else { setAuthorizedUser(''); setMessage('Signed out.') }
  }

  function connectGitHub() {
    const entered = window.prompt('Paste your fine-grained GitHub token:')
    if (entered === null) return
    setGitHubUser('')
    setToken(entered.trim())
    localStorage.setItem('bathremodel-github-token', entered.trim())
  }

  function disconnectGitHub() {
    setToken('')
    setGitHubUser('')
    localStorage.removeItem('bathremodel-github-token')
  }

  if (loading) return <main className="state"><h1>Bathroom Remodel Tracker</h1><p>Loading shared project data…</p></main>
  if (!data) return <main className="state"><h1>Bathroom Remodel Tracker</h1><p role="alert">{error || 'The tracker could not be loaded.'}</p></main>

  return (
    <div className="app-shell">
      <header>
        <div className="brand"><strong>{data.settings.name}</strong><span>Remodel tracker</span></div>
        <nav aria-label="Sections">
          {nav.map((item) => <button key={item.id} className={section === item.id ? 'active' : ''} onClick={() => { setTargetTask(null); setSection(item.id) }}>{item.label}</button>)}
        </nav>
        <div className="account">
          {supabase ? (session ? <><span>{canEdit ? `Editing as ${session.user.email}` : 'Checking or not approved for editing'}</span><button onClick={() => void signOut()}>Sign out</button></> : <button onClick={() => setShowSignIn(!showSignIn)}>Sign in to edit</button>) : (token ? <><span>{canEdit ? `Editing as ${githubUser}` : 'GitHub token not approved'}</span><button onClick={disconnectGitHub}>Disconnect</button></> : <button onClick={connectGitHub}>Connect to edit</button>)}
        </div>
      </header>
      {showSignIn && !session && supabase && <form className="banner sign-in" onSubmit={(e) => void signIn(e)}><label>Email address <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label> <button type="submit">Email sign-in link</button></form>}
      {message && <div className="banner" role="status">{message}</div>}
      {error && <div className="banner error" role="alert">{error}</div>}
      {saving && <div className="banner" role="status">Saving…</div>}
      {supabase && snapshot?.revision === null && <div className="banner">This is the GitHub copy. {canEdit ? <button disabled={saving} onClick={() => void update(data)}>Import it into shared storage</button> : 'An approved editor must sign in and import it into shared storage.'}</div>}
      {!supabase && <div className="banner">Email sign-in is not configured. GitHub token editing remains available until setup is complete. See SETUP.md.</div>}
      <main>
        {section === 'overview' && <Overview data={data} canEdit={canEdit && (!supabase || snapshot?.revision !== null)} saving={saving} update={update} onNavigate={setSection} onTask={(id) => { setTargetTask(id); setSection('plan') }} />}
        {section === 'costs' && <Costs data={data} canEdit={canEdit && (!supabase || snapshot?.revision !== null)} saving={saving} update={update} />}
        {section === 'plan' && <ActionPlan data={data} canEdit={canEdit && (!supabase || snapshot?.revision !== null)} saving={saving} update={update} targetTask={targetTask} />}
        {section === 'decisions' && <Decisions data={data} canEdit={canEdit && (!supabase || snapshot?.revision !== null)} saving={saving} update={update} />}
        {section === 'backup' && <Backup data={data} canEdit={canEdit && (!supabase || snapshot?.revision !== null)} update={update} />}
      </main>
    </div>
  )
}

type EditProps = { data: TrackerData; canEdit: boolean; update: (data: TrackerData) => Promise<boolean> }

function Backup({ data, canEdit, update }: EditProps) {
  const [message,setMessage]=useState('')
  const [text,setText]=useState('')
  function downloadCsv(){const url=URL.createObjectURL(new Blob([costsToCsv(data)],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='bathroom-remodel-costs.csv';a.click();URL.revokeObjectURL(url)}
  function downloadJson(){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='bathroom-remodel-backup.json';a.click();URL.revokeObjectURL(url)}
  async function restore(){if(!canEdit){setMessage('Sign in with an approved email address to restore.');return}let parsed:TrackerData|null;try{parsed=parseTrackerData(JSON.parse(text))}catch{setMessage('The backup text could not be parsed.');return}if(!parsed){setMessage('That is not a valid tracker backup.');return}if(!window.confirm('Replace all current tracker data with this backup?'))return;if(await update(parsed))setMessage('Backup restore saved.')}
  return <div className="section"><h1>Share & backup</h1><section className="card"><h2>Export</h2><div className="actions"><button onClick={downloadJson}>Full backup (.json)</button><button onClick={downloadCsv}>Costs (.csv)</button></div></section><section className="card"><h2>Restore</h2><p>Anyone can read the shared tracker. Only approved email accounts can change it.</p>{canEdit&&<><label>Paste backup JSON<textarea rows={10} value={text} onChange={(e)=>setText(e.target.value)} /></label><button onClick={() => void restore()} disabled={!text.trim()}>Restore backup</button></>}<p role="status">{message}</p></section></div>
}
