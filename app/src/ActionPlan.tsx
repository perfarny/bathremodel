import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Modal } from './Modal'
import { matchesPlanView, planViews, removeTask, type PlanView } from './lib/plan-view'
import { blockersOf, dependents, fmtDate, isBlocked, isOverdue, planOrder, todayISO } from './lib/tracker-calc'
import type { Task, TrackerData } from './lib/tracker-types'

type Props = { data: TrackerData; canEdit: boolean; saving: boolean; update: (data: TrackerData) => Promise<boolean>; targetTask: string | null }
const statuses = { todo: 'To do', 'in-progress': 'In progress', blocked: 'Blocked', suggested: 'Suggested', done: 'Done' } as const

export function ActionPlan({ data, canEdit, saving, update, targetTask }: Props) {
  const [view, setView] = useState<PlanView>('Open')
  const [search, setSearch] = useState('')
  const [owner, setOwner] = useState('')
  const [focused, setFocused] = useState(targetTask)
  const [editing, setEditing] = useState<Task | null>(null)
  const [notice, setNotice] = useState('')
  const targetRef = useRef<HTMLLIElement>(null)
  useEffect(() => {
    if (!focused || !targetRef.current) return
    targetRef.current.focus({ preventScroll: true })
    targetRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [focused])
  const ordered = planOrder(data.tasks)
  const today = todayISO()
  const done = data.tasks.filter((task) => task.status === 'done').length
  const rows = ordered.filter((task) => task.id === focused || (
    matchesPlanView(task, data.tasks, view) &&
    (!owner || (owner === 'unassigned' ? !task.owner : `owner:${task.owner}` === owner)) &&
    `${task.title} ${task.notes} ${task.owner} ${task.blocker}`.toLowerCase().includes(search.trim().toLowerCase())
  ))
  async function saveTask(task: Task) {
    const next = task.id ? data.tasks.map((existing) => existing.id === task.id ? task : existing) : [...data.tasks, { ...task, id: `task-${crypto.randomUUID()}` }]
    const ok = await update({ ...data, tasks: next })
    if (ok) { setEditing(null); setNotice(`Saved: ${task.title}`) }
    return ok
  }
  async function changeStatus(task: Task, status: Task['status']) {
    if (status === 'done' && isBlocked(task, data.tasks) && !window.confirm('This task still has blockers. Mark it done anyway?')) return
    if (!await saveTask({ ...task, status })) setNotice('Status was not saved. Check the error above and try again.')
  }
  async function deleteTask(task: Task) {
    const directDependents = data.tasks.filter((candidate) => candidate.dependsOn.includes(task.id)).length
    const dependencyNote = directDependents
      ? ` ${directDependents} dependent task${directDependents === 1 ? '' : 's'} will no longer list it as a prerequisite.`
      : ''
    if (!window.confirm(`Delete "${task.title}"? This cannot be undone.${dependencyNote}`)) return
    if (await update({ ...data, tasks: removeTask(data.tasks, task.id) })) setNotice(`Deleted: ${task.title}`)
    else setNotice('Task was not deleted. Check the error above and try again.')
  }
  return <div className="section plan-page">
    <div className="section-head"><div><h1>Action plan</h1><p className="hint plan-subtitle">A clear next step, with prerequisites kept in order.</p></div>{canEdit && <button className="primary-button" disabled={saving} onClick={() => setEditing({ id: '', title: '', status: 'todo', priority: '', owner: '', due: '', dependsOn: [], blocker: '', notes: '', origin: 'user', sourceId: '' })}>+ Add task</button>}</div>
    <section className="card plan-summary" aria-label="Plan progress"><div><strong>{done} of {data.tasks.length} complete</strong><progress value={done} max={data.tasks.length || 1} aria-label="Tasks complete" /></div><div><strong>{data.tasks.filter((task) => matchesPlanView(task, data.tasks, 'Ready to work')).length}</strong><span>Ready to work</span></div><div><strong>{data.tasks.filter((task) => isBlocked(task, data.tasks)).length}</strong><span>Blocked</span></div><div><strong>{data.tasks.filter((task) => isOverdue(task, today)).length}</strong><span>Overdue</span></div></section>
    <div className="plan-views" role="group" aria-label="Task view">{planViews.map((name) => <button key={name} aria-pressed={view === name} className={view === name ? 'primary-button' : ''} onClick={() => { setView(name); setFocused(null) }}>{name} <span>({data.tasks.filter((task) => matchesPlanView(task, data.tasks, name)).length})</span></button>)}</div>
    <div className="ledger-heading plan-toolbar"><p className="hint">{rows.length} of {data.tasks.length} tasks</p><div className="ledger-filters"><label>Search tasks<input type="search" value={search} placeholder="Task, notes or owner" onChange={(event) => { setSearch(event.target.value); setFocused(null) }} /></label><label>Owner<select value={owner} onChange={(event) => { setOwner(event.target.value); setFocused(null) }}><option value="">All owners</option><option value="unassigned">Unassigned</option>{Array.from(new Set(data.tasks.map((task) => task.owner).filter(Boolean))).sort().map((name) => <option key={name} value={`owner:${name}`}>{name}</option>)}</select></label></div></div>
    <details className="plan-order-help"><summary>How is the plan ordered?</summary><p>Prerequisites come first. They inherit the urgency of the work waiting on them, then priority and due date determine order. Edit a task's priority, due date or prerequisites to adjust the plan without moving work ahead of its requirements. “Ready to work” excludes suggestions and blocked tasks.</p></details>
    <p role="status">{notice}</p>
    <ol className="plan-list" aria-label="Tasks in working order">{rows.map((task) => {
      const { waitingOn, outside } = blockersOf(task, data.tasks)
      const blocked = isBlocked(task, data.tasks)
      return <li key={task.id} ref={focused === task.id ? targetRef : undefined} tabIndex={focused === task.id ? -1 : undefined} className={`plan-task ${focused === task.id ? 'target-task' : ''} ${task.status === 'done' ? 'plan-task-done' : ''}`}>
        <span className="plan-number" aria-label={`Working order ${ordered.indexOf(task) + 1}`}>{ordered.indexOf(task) + 1}</span>
        <div className="plan-task-body"><div className="plan-task-heading"><h2>{task.title}</h2><div className="action-badges"><span className={`badge badge-${blocked ? 'blocked' : task.status}`}>{blocked && task.status !== 'blocked' ? 'Blocked' : statuses[task.status]}</span>{task.priority && <span className={`badge priority-${task.priority}`}>{task.priority[0].toUpperCase() + task.priority.slice(1)} priority</span>}</div></div>
          <div className="plan-meta"><span>{task.owner || 'Unassigned'}</span>{task.due && <span className={isOverdue(task, today) ? 'cost-warning' : ''}>{isOverdue(task, today) ? 'Overdue: ' : 'Due '}{fmtDate(task.due)}</span>}{task.status === 'in-progress' && blocked && <span>In progress</span>}</div>
          {(waitingOn.length > 0 || outside || task.status === 'blocked') && <div className="plan-blockers"><strong>Waiting on</strong>{waitingOn.map((prerequisite) => <button key={prerequisite.id} className="link-button" onClick={() => setFocused(prerequisite.id)}>{prerequisite.title}</button>)}{outside && <span>{outside}</span>}{!waitingOn.length && !outside && <span>Marked blocked; edit the task to add details.</span>}</div>}
          {task.notes && <details className="plan-notes"><summary>Notes</summary><p>{task.notes}</p></details>}
        </div>
        {canEdit && <div className="plan-task-actions">{task.status === 'done' ? <button disabled={saving} onClick={() => void changeStatus(task, 'todo')}>Reopen</button> : task.status === 'suggested' ? <button disabled={saving} onClick={() => void changeStatus(task, 'todo')}>Accept task</button> : <>{!blocked && task.status !== 'in-progress' && <button disabled={saving} onClick={() => void changeStatus(task, 'in-progress')}>Start</button>}<button disabled={saving} onClick={() => void changeStatus(task, 'done')}>Mark done</button></>}<button disabled={saving} aria-label={`Edit ${task.title}`} onClick={() => setEditing(task)}>Edit</button><button disabled={saving} aria-label={`Delete ${task.title}`} onClick={() => void deleteTask(task)}>Delete</button></div>}
      </li>
    })}</ol>
    {!rows.length && <div className="card"><h2>No tasks in this view</h2><p className="hint">Try a different view, owner or search.</p><button onClick={() => { setView('All'); setOwner(''); setSearch(''); setFocused(null) }}>Show all tasks</button></div>}
    {editing && canEdit && <Modal title={editing.id ? 'Edit task' : 'Add task'} onClose={() => setEditing(null)} busy={saving}><TaskForm task={editing} tasks={data.tasks} busy={saving} save={saveTask} /></Modal>}
  </div>
}

function TaskForm({ task, tasks, busy, save }: { task: Task; tasks: Task[]; busy: boolean; save: (task: Task) => Promise<boolean> }) {
  const [error, setError] = useState('')
  const forbidden = dependents(task.id, tasks)
  const candidates = tasks.filter((candidate) => candidate.id !== task.id && !forbidden.has(candidate.id))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    if (!text('title')) return setError('Enter a task title.')
    const dependsOn = form.getAll('dependsOn').map(String)
    if (dependsOn.some((id) => id === task.id || forbidden.has(id))) return setError('A task cannot depend on itself or work that depends on it.')
    const status = (['todo', 'in-progress', 'blocked', 'suggested', 'done'] as const).find((value) => value === text('status'))
    const priority = (['', 'high', 'medium', 'low'] as const).find((value) => value === text('priority'))
    if (status === undefined || priority === undefined) return setError('Choose a valid status and priority.')
    const next = { ...task, title: text('title'), status, priority, owner: text('owner'), due: text('due'), blocker: text('blocker'), notes: text('notes'), dependsOn }
    if (!await save(next)) setError('Not saved. Your entries are still here; check the error above and try again.')
  }
  return <form className="form" onSubmit={(event) => void submit(event)}><fieldset disabled={busy}>
    <label>Title<input name="title" defaultValue={task.title} required /></label>
    <div className="form-grid"><label>Status<select name="status" defaultValue={task.status}>{Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label>Priority<select name="priority" defaultValue={task.priority}><option value="">None</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></label></div>
    <div className="form-grid"><label>Owner<input name="owner" defaultValue={task.owner} /></label><label>Due date<input name="due" type="date" defaultValue={task.due} /></label></div>
    <fieldset className="plan-prerequisites"><legend>Prerequisite tasks</legend><p className="hint">Select work that must be done first. Tasks that would create a circular dependency are excluded.</p>{candidates.map((candidate) => <label className="checkbox-label" key={candidate.id}><input type="checkbox" name="dependsOn" value={candidate.id} defaultChecked={task.dependsOn.includes(candidate.id)} />{candidate.title}{candidate.status === 'done' && ' (done)'}</label>)}{!candidates.length && <p>No eligible prerequisite tasks.</p>}</fieldset>
    <label>Outside blocker<input name="blocker" defaultValue={task.blocker} placeholder="Waiting for a delivery, contractor, etc." /></label>
    <label>Notes<textarea name="notes" defaultValue={task.notes} rows={3} /></label>
    {error && <p role="alert" className="cost-warning">{error}</p>}<button type="submit" className="primary-button">{busy ? 'Saving…' : 'Save task'}</button>
  </fieldset></form>
}
