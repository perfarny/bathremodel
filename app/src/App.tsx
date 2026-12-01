import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import './App.css'
import { costsToCsv, fmtMoney, planOrder, splitLine, totalsOf, contingencyAmount, todayISO } from './lib/tracker-calc'
import { loadSnapshot as loadGitHubSnapshot, saveSnapshot as saveGitHubSnapshot, type Snapshot as GitHubSnapshot } from './lib/github'
import { loadShared, saveShared, supabase, type Snapshot } from './lib/supabase'
import { parseTrackerData } from './lib/tracker-parse'
import { safeUrl } from './lib/safe-url'
import type { CostLine, Task, Decision, Source, TrackerData } from './lib/tracker-types'

type Section = 'overview' | 'costs' | 'plan' | 'decisions' | 'sources' | 'backup'

const nav: { id: Section; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'costs', label: 'Costs' },
  { id: 'plan', label: 'Action plan' },
  { id: 'decisions', label: 'Selections & decisions' },
  { id: 'sources', label: 'Sources & notes' },
  { id: 'backup', label: 'Backup' },
]

function newId(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`
}

export default function App() {
  const [section, setSection] = useState<Section>('overview')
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
          {nav.map((item) => <button key={item.id} className={section === item.id ? 'active' : ''} onClick={() => setSection(item.id)}>{item.label}</button>)}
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
        {section === 'overview' && <Overview data={data} onNavigate={setSection} />}
        {section === 'costs' && <Costs data={data} canEdit={canEdit && (!supabase || snapshot?.revision !== null)} update={update} />}
        {section === 'plan' && <Plan data={data} canEdit={canEdit && (!supabase || snapshot?.revision !== null)} update={update} />}
        {section === 'decisions' && <Decisions data={data} canEdit={canEdit && (!supabase || snapshot?.revision !== null)} update={update} />}
        {section === 'sources' && <Sources data={data} canEdit={canEdit && (!supabase || snapshot?.revision !== null)} update={update} />}
        {section === 'backup' && <Backup data={data} canEdit={canEdit && (!supabase || snapshot?.revision !== null)} update={update} />}
      </main>
    </div>
  )
}

function Overview({ data, onNavigate }: { data: TrackerData; onNavigate: (s: Section) => void }) {
  const totals = totalsOf(data.costs)
  const accepted = data.tasks.filter((t) => t.status !== 'suggested')
  const done = accepted.filter((t) => t.status === 'done').length
  const ready = planOrder(accepted.filter((t) => t.status !== 'done'), data.tasks).filter((t) => t.status !== 'blocked' && !t.dependsOn.some((id) => data.tasks.find((d) => d.id === id)?.status !== 'done') && !t.blocker).slice(0, 6)
  const blocked = data.tasks.filter((t) => t.status !== 'done' && (t.status === 'blocked' || t.blocker || t.dependsOn.some((id) => data.tasks.find((d) => d.id === id)?.status !== 'done')))
  const contingency = contingencyAmount(data.settings)
  return (
    <div className="grid overview">
      <div>
        <h1>{data.settings.name}</h1>
        <section className="card"><h2>Budget</h2>
          <div className="metrics">
            <Metric label="Paid" value={fmtMoney(totals.paid, data.settings.currency)} />
            <Metric label="Open commitments" value={fmtMoney(totals.committedOpen, data.settings.currency)} />
            <Metric label="Open estimates" value={fmtMoney(totals.estimateOpen, data.settings.currency)} />
            <Metric label="Projected" value={fmtMoney(totals.projected, data.settings.currency)} />
            <Metric label="Budget" value={fmtMoney(data.settings.budget ?? 0, data.settings.currency)} />
            <Metric label="Contingency" value={contingency === null ? 'Not entered' : fmtMoney(contingency, data.settings.currency)} />
          </div>
          <button className="text-button" onClick={() => onNavigate('costs')}>Open costs</button>
        </section>
        <section className="card"><h2>Plan progress</h2><p>{accepted.length ? `${done} of ${accepted.length} tasks done (${Math.round(done / accepted.length * 100)}%)` : 'No accepted tasks yet'}</p></section>
        <section className="card"><h2>Next actions</h2>{ready.length ? <ul className="rows">{ready.map((t) => <li key={t.id}><strong>{t.title}</strong><span>{t.owner || 'Unassigned'}{t.due ? ` · due ${t.due}` : ''}</span></li>)}</ul> : <p>No unblocked tasks.</p>}</section>
      </div>
      <aside>
        <section className="card"><h2>Room & shower</h2>
          <dl><dt>Room</dt><dd>{[data.settings.roomLength, data.settings.roomWidth].filter(Boolean).join(' × ') || 'Not entered'}</dd><dt>Ceiling</dt><dd>{data.settings.ceilingHeight || 'Not entered'}</dd></dl>
          {data.settings.roomNotes && <p>{data.settings.roomNotes}</p>}
        </section>
        <section className="card"><h2>Blockers</h2>{blocked.length ? <ul>{blocked.map((t) => <li key={t.id}><strong>{t.title}</strong>{t.blocker && <span>{t.blocker}</span>}</li>)}</ul> : <p>Nothing is blocked.</p>}</section>
        <section className="card"><h2>Needs review</h2><p>{data.decisions.filter((d) => d.status === 'unverified-topic').length} unverified topics</p><p>{data.sources.filter((s) => s.verification === 'unverified').length} unverified sources</p></section>
      </aside>
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><strong>{value}</strong></div>
}

function Costs({ data, canEdit, update }: EditProps) {
  const [editing, setEditing] = useState<CostLine | null>(null)
  const totals = totalsOf(data.costs)
  const blank: CostLine = { id: '', description: '', category: 'Other', vendor: '', estimate: null, committed: null, payments: [], cancelled: false, sourceUrl: '', sourceId: '', verification: 'unverified', notes: '' }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!editing) return
    const f = new FormData(e.currentTarget)
    const num = (name: string) => String(f.get(name) ?? '').trim() === '' ? null : Number(f.get(name))
    const line: CostLine = { ...editing, id: editing.id || newId('cost'), description: String(f.get('description')).trim(), category: String(f.get('category')).trim() || 'Other', vendor: String(f.get('vendor')).trim(), estimate: num('estimate'), committed: num('committed'), verification: String(f.get('verification')) as CostLine['verification'], cancelled: f.get('cancelled') === 'on', notes: String(f.get('notes')).trim(), sourceUrl: String(f.get('sourceUrl')).trim() }
    void update({ ...data, costs: editing.id ? data.costs.map((x) => x.id === line.id ? line : x) : [...data.costs, line] })
    setEditing(null)
  }
  return <div className="section"><div className="section-head"><h1>Costs</h1>{canEdit && <button onClick={() => setEditing(blank)}>Add cost line</button>}</div>
    <div className="metrics card">{['paid','committedOpen','estimateOpen','projected'].map((key) => <Metric key={key} label={key === 'committedOpen' ? 'Open commitments' : key === 'estimateOpen' ? 'Open estimates' : key[0].toUpperCase()+key.slice(1)} value={fmtMoney(totals[key as keyof typeof totals] as number, data.settings.currency)} />)}</div>
    <div className="table-wrap"><table><thead><tr><th>Item</th><th>Category</th><th>Estimate</th><th>Committed</th><th>Paid</th><th>Projected</th>{canEdit && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>{data.costs.map((line) => { const s=splitLine(line); return <tr key={line.id}><td>{line.description}</td><td>{line.category}</td><td>{line.estimate === null ? '—' : fmtMoney(line.estimate,data.settings.currency)}</td><td>{line.committed === null ? '—' : fmtMoney(line.committed,data.settings.currency)}</td><td>{fmtMoney(s.paid,data.settings.currency)}</td><td>{fmtMoney(s.projected,data.settings.currency)}</td>{canEdit && <td><button onClick={() => setEditing(line)}>Edit</button></td>}</tr> })}</tbody></table></div>
    {editing && <form className="card form" onSubmit={save}><h2>{editing.id ? 'Edit cost line' : 'Add cost line'}</h2><label>Description<input name="description" defaultValue={editing.description} required /></label><label>Category<input name="category" defaultValue={editing.category} /></label><label>Vendor<input name="vendor" defaultValue={editing.vendor} /></label><div className="form-grid"><label>Estimate<input name="estimate" type="number" step="0.01" defaultValue={editing.estimate ?? ''} /></label><label>Committed<input name="committed" type="number" step="0.01" defaultValue={editing.committed ?? ''} /></label></div><label>Verification<select name="verification" defaultValue={editing.verification}><option value="unverified">Unverified</option><option value="confirmed">Confirmed</option></select></label><label>Source URL<input name="sourceUrl" type="url" defaultValue={editing.sourceUrl} /></label><label>Notes<textarea name="notes" defaultValue={editing.notes} /></label><label><input name="cancelled" type="checkbox" defaultChecked={editing.cancelled} /> Cancelled</label><div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancel</button><button type="submit">Save</button></div></form>}
  </div>
}

type EditProps = { data: TrackerData; canEdit: boolean; update: (data: TrackerData) => Promise<boolean> }

function Plan({ data, canEdit, update }: EditProps) {
  const [editing, setEditing] = useState<Task | null>(null)
  const blank: Task = { id: '', title: '', status: 'todo', priority: '', owner: '', due: '', dependsOn: [], blocker: '', notes: '', origin: 'user', sourceId: '' }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!editing) return
    const f = new FormData(e.currentTarget)
    const task: Task = { ...editing, id: editing.id || newId('task'), title: String(f.get('title')).trim(), status: String(f.get('status')) as Task['status'], priority: String(f.get('priority')) as Task['priority'], owner: String(f.get('owner')).trim(), due: String(f.get('due')), blocker: String(f.get('blocker')).trim(), notes: String(f.get('notes')).trim() }
    void update({ ...data, tasks: editing.id ? data.tasks.map((t) => t.id === task.id ? task : t) : [...data.tasks, task] }); setEditing(null)
  }
  return <div className="section"><div className="section-head"><h1>Action plan</h1>{canEdit && <button onClick={() => setEditing(blank)}>Add task</button>}</div><p className="hint">Prerequisites are listed first, then tasks are ordered by inherited urgency, priority and due date.</p><div className="table-wrap"><table><thead><tr><th>#</th><th>Task</th><th>Status</th><th>Priority</th><th>Owner</th><th>Due</th>{canEdit && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>{planOrder(data.tasks).map((t,i) => <tr key={t.id}><td>{i+1}</td><td><strong>{t.title}</strong>{t.notes && <small>{t.notes}</small>}</td><td>{t.status}</td><td>{t.priority || '—'}</td><td>{t.owner || 'Unassigned'}</td><td>{t.due || '—'}</td>{canEdit && <td><button onClick={() => setEditing(t)}>Edit</button></td>}</tr>)}</tbody></table></div>
  {editing && <form className="card form" onSubmit={save}><h2>{editing.id ? 'Edit task' : 'Add task'}</h2><label>Title<input name="title" defaultValue={editing.title} required /></label><div className="form-grid"><label>Status<select name="status" defaultValue={editing.status}>{['suggested','todo','in-progress','blocked','done'].map((x)=><option key={x}>{x}</option>)}</select></label><label>Priority<select name="priority" defaultValue={editing.priority}><option value="">None</option><option>high</option><option>medium</option><option>low</option></select></label></div><div className="form-grid"><label>Owner<input name="owner" defaultValue={editing.owner} /></label><label>Due date<input name="due" type="date" defaultValue={editing.due} /></label></div><label>Outside blocker<input name="blocker" defaultValue={editing.blocker} /></label><label>Notes<textarea name="notes" defaultValue={editing.notes} /></label><div className="form-actions"><button type="button" onClick={() => setEditing(null)}>Cancel</button><button type="submit">Save</button></div></form>}
  </div>
}

function Decisions({ data, canEdit, update }: EditProps) {
  const [editing, setEditing] = useState<Decision | null>(null)
  const blank: Decision = { id:'',kind:'decision',topic:'',question:'',status:'open',alternatives:'',choice:'',product:'',vendor:'',productUrl:'',rationale:'',decidedBy:'',decidedOn:'',sourceIds:[] }
  function save(e: FormEvent<HTMLFormElement>) { e.preventDefault(); if(!editing)return; const f=new FormData(e.currentTarget); const d:Decision={...editing,id:editing.id||newId('decision'),topic:String(f.get('topic')).trim(),question:String(f.get('question')).trim(),status:String(f.get('status')) as Decision['status'],choice:String(f.get('choice')).trim(),rationale:String(f.get('rationale')).trim(),product:String(f.get('product')).trim(),vendor:String(f.get('vendor')).trim()}; void update({...data,decisions:editing.id?data.decisions.map((x)=>x.id===d.id?d:x):[...data.decisions,d]});setEditing(null)}
  return <div className="section"><div className="section-head"><h1>Selections & decisions</h1>{canEdit&&<button onClick={()=>setEditing(blank)}>Add decision</button>}</div><div className="cards">{data.decisions.map((d)=><article className="card" key={d.id}><span className="eyebrow">{d.kind}</span><h2>{d.topic}</h2>{d.question&&<p>{d.question}</p>}<strong>{d.choice||d.product||'Not decided'}</strong>{d.rationale&&<p>{d.rationale}</p>}<p className="status">{d.status}</p>{canEdit&&<button onClick={()=>setEditing(d)}>Edit</button>}</article>)}</div>
  {editing&&<form className="card form" onSubmit={save}><h2>{editing.id?'Edit':'Add'} decision</h2><label>Topic<input name="topic" defaultValue={editing.topic} required /></label><label>Question<textarea name="question" defaultValue={editing.question}/></label><label>Status<select name="status" defaultValue={editing.status}>{['unverified-topic','open','reviewing','confirmed','dropped'].map((x)=><option key={x}>{x}</option>)}</select></label><label>Choice<input name="choice" defaultValue={editing.choice}/></label><label>Product<input name="product" defaultValue={editing.product}/></label><label>Vendor<input name="vendor" defaultValue={editing.vendor}/></label><label>Rationale<textarea name="rationale" defaultValue={editing.rationale}/></label><div className="form-actions"><button type="button" onClick={()=>setEditing(null)}>Cancel</button><button type="submit">Save</button></div></form>}
  </div>
}

function Sources({ data, canEdit, update }: EditProps) {
  const [editing,setEditing]=useState<Source|null>(null)
  const blank:Source={id:'',title:'',type:'Note',url:'',date:'',verification:'unverified',contentStatus:'',excerpt:'',notes:'',addedOn:todayISO()}
  function save(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!editing)return;const f=new FormData(e.currentTarget);const s:Source={...editing,id:editing.id||newId('source'),title:String(f.get('title')).trim(),type:String(f.get('type')) as Source['type'],url:String(f.get('url')).trim(),date:String(f.get('date')),verification:String(f.get('verification')) as Source['verification'],excerpt:String(f.get('excerpt')).trim(),notes:String(f.get('notes')).trim()};void update({...data,sources:editing.id?data.sources.map((x)=>x.id===s.id?s:x):[...data.sources,s]});setEditing(null)}
  return <div className="section"><div className="section-head"><h1>Sources & notes</h1>{canEdit&&<button onClick={()=>setEditing(blank)}>Add source</button>}</div><ol className="timeline">{data.sources.map((s)=><li className="card" key={s.id}><div className="source-head"><h2>{s.title}</h2><span>{s.verification}</span></div><p>{s.type}{s.date&&` · ${s.date}`}</p>{safeUrl(s.url)&&<a href={safeUrl(s.url)} target="_blank" rel="noreferrer">Open source</a>}{s.excerpt&&<blockquote>{s.excerpt}</blockquote>}{s.notes&&<p>{s.notes}</p>}{canEdit&&<button onClick={()=>setEditing(s)}>Edit</button>}</li>)}</ol>
  {editing&&<form className="card form" onSubmit={save}><h2>{editing.id?'Edit':'Add'} source</h2><label>Title<input name="title" defaultValue={editing.title} required/></label><div className="form-grid"><label>Type<select name="type" defaultValue={editing.type}>{['Cowork task','Copilot chat','Email','Quote','Receipt','Web page','Note','Other'].map((x)=><option key={x}>{x}</option>)}</select></label><label>Date<input name="date" type="date" defaultValue={editing.date}/></label></div><label>URL<input name="url" type="url" defaultValue={editing.url}/></label><label>Verification<select name="verification" defaultValue={editing.verification}><option value="unverified">Unverified</option><option value="confirmed">Confirmed</option></select></label><label>Excerpt<textarea name="excerpt" defaultValue={editing.excerpt}/></label><label>Notes<textarea name="notes" defaultValue={editing.notes}/></label><div className="form-actions"><button type="button" onClick={()=>setEditing(null)}>Cancel</button><button type="submit">Save</button></div></form>}
  </div>
}

function Backup({ data, canEdit, update }: EditProps) {
  const [message,setMessage]=useState('')
  const [text,setText]=useState('')
  function downloadCsv(){const url=URL.createObjectURL(new Blob([costsToCsv(data)],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='bathroom-remodel-costs.csv';a.click();URL.revokeObjectURL(url)}
  function downloadJson(){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='bathroom-remodel-backup.json';a.click();URL.revokeObjectURL(url)}
  async function restore(){if(!canEdit){setMessage('Sign in with an approved email address to restore.');return}let parsed:TrackerData|null;try{parsed=parseTrackerData(JSON.parse(text))}catch{setMessage('The backup text could not be parsed.');return}if(!parsed){setMessage('That is not a valid tracker backup.');return}if(!window.confirm('Replace all current tracker data with this backup?'))return;if(await update(parsed))setMessage('Backup restore saved.')}
  return <div className="section"><h1>Share & backup</h1><section className="card"><h2>Export</h2><div className="actions"><button onClick={downloadJson}>Full backup (.json)</button><button onClick={downloadCsv}>Costs (.csv)</button></div></section><section className="card"><h2>Restore</h2><p>Anyone can read the shared tracker. Only approved email accounts can change it.</p>{canEdit&&<><label>Paste backup JSON<textarea rows={10} value={text} onChange={(e)=>setText(e.target.value)} /></label><button onClick={() => void restore()} disabled={!text.trim()}>Restore backup</button></>}<p role="status">{message}</p></section></div>
}
