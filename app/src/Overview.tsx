import { useId, useState, type FormEvent } from 'react'
import { blockersOf, contingencyAmount, fmtMoney, isBlocked, planOrder, totalsOf } from './lib/tracker-calc'
import { STATUS_LABEL } from './lib/tracker-labels'
import { noteBullets } from './lib/note-bullets'
import { SHOWER_SIDES, SHOWER_SIDE_LABEL, WALL_LABEL, WALL_TYPES, type ProjectSettings, type ShowerSide, type TrackerData, type WallType } from './lib/tracker-types'

type Props = {
  data: TrackerData
  canEdit: boolean
  saving: boolean
  update: (data: TrackerData) => Promise<boolean>
  onNavigate: (section: 'costs' | 'plan' | 'decisions') => void
  onTask: (id: string) => void
}

export function Overview({ data, canEdit, saving, update, onNavigate, onTask }: Props) {
  const totals = totalsOf(data.costs)
  const { settings, tasks } = data
  const accepted = tasks.filter((task) => task.status !== 'suggested')
  const done = accepted.filter((task) => task.status === 'done').length
  const open = planOrder(accepted.filter((task) => task.status !== 'done'), tasks)
  const ready = open.filter((task) => !isBlocked(task, tasks)).slice(0, 6)
  const blocked = open.filter((task) => isBlocked(task, tasks))
  const counts = (['done', 'in-progress', 'blocked', 'todo'] as const).map((status) => ({
    status, count: accepted.filter((task) => task.status === status).length,
  }))

  return <div className="grid overview">
    <div>
      <h1>{settings.name}</h1>
      <section className="card overview-card"><BudgetPicture settings={settings} totals={totals} /><div className="overview-actions"><button onClick={() => onNavigate('costs')}>Open costs →</button></div></section>
      <section className="card overview-card" aria-labelledby="progress-heading">
        <div className="overview-heading"><h2 id="progress-heading">Plan progress</h2><p>{accepted.length ? `${done} of ${accepted.length} tasks done (${Math.round(done / accepted.length * 100)}%)` : 'No accepted tasks yet'}</p></div>
        {accepted.length > 0 && <div className="progress-bar" aria-hidden="true">{counts.map(({ status, count }) => <span key={status} className={`progress-${status}`} style={{ width: `${count / accepted.length * 100}%` }} />)}</div>}
        <ul className="progress-legend">{counts.map(({ status, count }) => <li key={status}><span className={`badge badge-${status}`}>{STATUS_LABEL[status]}</span> {count}</li>)}</ul>
      </section>
      <section aria-labelledby="next-heading">
        <div className="overview-heading"><h2 id="next-heading">Next actions</h2><button className="text-button" onClick={() => onNavigate('plan')}>Action plan →</button></div>
        {ready.length ? <ul className="action-list">{ready.map((task) => <li key={task.id}>
          <div><button className="link-button action-title" onClick={() => onTask(task.id)}>{task.title}</button><small>{task.owner || 'Unassigned'}{task.due ? ` · due ${task.due}` : ''}</small></div>
          <div className="action-badges"><span className={`badge badge-${task.status}`}>{STATUS_LABEL[task.status]}</span>{task.priority && <span className={`badge priority-${task.priority}`}>{task.priority} priority</span>}</div>
        </li>)}</ul> : <p className="card">No unblocked tasks.</p>}
      </section>
    </div>
    <aside>
      <RoomCard data={data} canEdit={canEdit} saving={saving} update={update} />
      <section className="card overview-card" aria-labelledby="blockers-heading">
        <h2 id="blockers-heading">Blockers</h2>
        <p className="hint">Tasks waiting on unfinished prerequisites or something outside the plan.</p>
        {blocked.length ? <ul className="blocker-list">{blocked.map((task) => {
          const { waitingOn, outside } = blockersOf(task, tasks)
          return <li key={task.id}><strong>{task.title}</strong>
            {waitingOn.length > 0 && <div>Waiting on {waitingOn.map((dependency, index) => <span key={dependency.id}>{index > 0 && ', '}<button className="link-button" onClick={() => onTask(dependency.id)}>{dependency.title}</button></span>)}</div>}
            {outside && <div>Outside: {outside}</div>}
            {task.status === 'blocked' && !outside && waitingOn.length === 0 && <div>Marked blocked</div>}
          </li>
        })}</ul> : <p>Nothing is blocked.</p>}
      </section>
      <section className="card overview-card"><h2>Selections &amp; decisions</h2><p>{data.decisions.filter((d) => d.status !== 'confirmed' && d.status !== 'dropped').length} topics need a choice</p><button className="text-button" onClick={() => onNavigate('decisions')}>Review decisions →</button></section>
    </aside>
  </div>
}

export function BudgetPicture({ settings, totals }: { settings: ProjectSettings; totals: ReturnType<typeof totalsOf> }) {
  const id = useId().replace(/:/g, '')
  const budget = settings.budget
  const contingency = contingencyAmount(settings)
  const scale = Math.max(budget ?? 0, totals.projected, 1)
  const width = (value: number) => Math.max(0, value) / scale * 1000
  const remaining = budget === null || totals.lineCount === 0 ? null : budget - totals.projected
  const money = (value: number) => fmtMoney(value, settings.currency)
  return <>
    <h2>Budget picture</h2>
    <svg className="budget-picture" viewBox="0 0 1000 48" preserveAspectRatio="none" role="img" aria-label={`Budget ${budget === null ? 'not entered' : money(budget)}, paid ${money(totals.paid)}, owed ${money(totals.committedOpen)}, estimates ${money(totals.estimateOpen)}, projected ${money(totals.projected)}.`}>
      <defs><pattern id={`budget-hatch-${id}`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="#edf2f6" /><line x1="0" y1="0" x2="0" y2="8" stroke="#718a9f" strokeWidth="2" /></pattern></defs>
      <rect x="0" y="6" width="1000" height="36" fill="#e8eef2" />
      {budget !== null && contingency !== null && contingency > 0 && contingency <= budget && <rect x={width(budget - contingency)} y="6" width={width(contingency)} height="36" fill="#fff1bd" />}
      <rect x="0" y="6" width={width(totals.paid)} height="36" fill="#32688b" />
      <rect x={width(totals.paid)} y="6" width={width(totals.committedOpen)} height="36" fill="#6fc8ee" />
      <rect x={width(totals.paid + totals.committedOpen)} y="6" width={width(totals.estimateOpen)} height="36" fill={`url(#budget-hatch-${id})`} />
      {budget !== null && <line x1={Math.max(1, width(budget) - 1)} x2={Math.max(1, width(budget) - 1)} y1="0" y2="48" stroke="#172833" strokeWidth="3" />}
    </svg>
    <div className="metrics budget-metrics">
      <Metric label="Budget" value={budget === null ? 'Not entered' : money(budget)} />
      <Metric label="Contingency" value={contingency === null ? 'Not entered' : money(contingency)} />
      <Metric label="Paid" value={money(totals.paid)} />
      <Metric label="Owed on commitments" value={money(totals.committedOpen)} />
      <Metric label="Open estimates" value={money(totals.estimateOpen)} />
      <Metric label="Projected" value={money(totals.projected)} />
      <Metric label={remaining !== null && remaining < 0 ? 'Over budget by' : 'Left after projected'} value={remaining === null ? 'Not available' : money(Math.abs(remaining))} />
    </div>
    {totals.linesWithoutAmount > 0 && <p className="hint">{totals.linesWithoutAmount} cost {totals.linesWithoutAmount === 1 ? 'line has' : 'lines have'} no amount and {totals.linesWithoutAmount === 1 ? 'is' : 'are'} not in the totals.</p>}
  </>
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><strong>{value}</strong></div>
}

function Notes({ notes }: { notes: string }) {
  const bullets = noteBullets(notes)
  return bullets.length ? <ul className="detail-bullets">{bullets.map((bullet, index) => <li key={index}>{bullet}</li>)}</ul> : null
}

function RoomCard({ data, canEdit, saving, update }: Pick<Props, 'data' | 'canEdit' | 'saving' | 'update'>) {
  const [editing, setEditing] = useState(false)
  const s = data.settings
  const show = (value: string) => value || 'Not entered'
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (saving) return
    const form = new FormData(e.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const walls = { ...s.showerWalls }
    for (const side of SHOWER_SIDES) {
      const value = text(`wall-${side}`)
      if (!WALL_TYPES.some((type) => type === value)) return
      walls[side] = value as WallType
    }
    const settings = { ...s, roomLength: text('roomLength'), roomWidth: text('roomWidth'), ceilingHeight: text('ceilingHeight'), roomNotes: text('roomNotes'), showerLength: text('showerLength'), showerWidth: text('showerWidth'), showerHeight: text('showerHeight'), showerNotes: text('showerNotes'), showerWalls: walls }
    if (await update({ ...data, settings })) setEditing(false)
  }
  return <section className="card overview-card" aria-labelledby="room-heading">
    <div className="overview-heading"><h2 id="room-heading">Room &amp; shower</h2>{canEdit && !editing && <button onClick={() => setEditing(true)}>Edit</button>}</div>
    {editing ? <form className="form room-form" onSubmit={(e) => void save(e)}>
      <p className="hint">Enter dimensions as measured. Put each detail on a new line for separate bullets.</p>
      <h3>Room</h3><div className="form-grid"><label>Length<input name="roomLength" defaultValue={s.roomLength} /></label><label>Width<input name="roomWidth" defaultValue={s.roomWidth} /></label><label>Ceiling<input name="ceilingHeight" defaultValue={s.ceilingHeight} /></label></div>
      <label>Room details<textarea name="roomNotes" defaultValue={s.roomNotes} rows={3} /></label>
      <h3>Shower</h3><div className="form-grid"><label>Back wall<input name="showerLength" defaultValue={s.showerLength} /></label><label>Depth<input name="showerWidth" defaultValue={s.showerWidth} /></label><label>Height<input name="showerHeight" defaultValue={s.showerHeight} /></label></div>
      <div className="form-grid">{SHOWER_SIDES.map((side) => <label key={side}>{SHOWER_SIDE_LABEL[side]}<select name={`wall-${side}`} defaultValue={s.showerWalls[side]}>{WALL_TYPES.map((type) => <option value={type} key={type}>{WALL_LABEL[type]}</option>)}</select></label>)}</div>
      <label>Shower details<textarea name="showerNotes" defaultValue={s.showerNotes} rows={5} /></label>
      <div className="form-actions"><button type="button" onClick={() => setEditing(false)} disabled={saving}>Cancel</button><button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button></div>
    </form> : <>
      <dl className="dimensions"><div><dt>Length</dt><dd>{show(s.roomLength)}</dd></div><div><dt>Width</dt><dd>{show(s.roomWidth)}</dd></div><div><dt>Ceiling</dt><dd>{show(s.ceilingHeight)}</dd></div></dl>
      <Notes notes={s.roomNotes} />
      <div className="shower-details"><h3>Shower</h3><dl className="dimensions"><div><dt>Back wall</dt><dd>{show(s.showerLength)}</dd></div><div><dt>Depth</dt><dd>{show(s.showerWidth)}</dd></div><div><dt>Height</dt><dd>{show(s.showerHeight)}</dd></div></dl>
        <ShowerDiagram walls={s.showerWalls} />
        <ul className="wall-details">{SHOWER_SIDES.map((side) => <li key={side}>{SHOWER_SIDE_LABEL[side]}: {WALL_LABEL[s.showerWalls[side]]}</li>)}</ul>
        <Notes notes={s.showerNotes} />
      </div>
    </>}
  </section>
}

const segments: Record<ShowerSide, [number, number, number, number]> = {
  back: [20, 16, 140, 16], right: [140, 16, 140, 104], entry: [140, 104, 20, 104], left: [20, 104, 20, 16],
}

function ShowerDiagram({ walls }: { walls: ProjectSettings['showerWalls'] }) {
  return <svg className="shower-diagram" viewBox="0 0 160 124" role="img" aria-label={`Shower layout, top view. ${SHOWER_SIDES.map((side) => `${SHOWER_SIDE_LABEL[side]}: ${WALL_LABEL[walls[side]]}`).join('. ')}`}>
    <rect x="20" y="16" width="120" height="88" fill="#e3f4fb" />
    {SHOWER_SIDES.map((side) => {
      const [x1, y1, x2, y2] = segments[side]
      const wall = walls[side]
      const color = wall === 'solid' ? '#172833' : wall === '' || wall === 'open' ? '#8297a2' : '#009bd4'
      const dash = wall === 'glass-door' ? '10 5' : wall === '' || wall === 'open' ? '2 4' : undefined
      if (wall === 'glass-panel-door') return <g key={side}><line x1={x1} y1={y1} x2={(x1 + x2) / 2} y2={(y1 + y2) / 2} stroke={color} strokeWidth="4" /><line x1={(x1 + x2) / 2} y1={(y1 + y2) / 2} x2={x2} y2={y2} stroke={color} strokeWidth="4" strokeDasharray="10 5" /></g>
      return <line key={side} x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={wall === 'solid' ? 7 : wall === '' || wall === 'open' ? 2 : 4} strokeDasharray={dash} />
    })}
    <text x="80" y="10" textAnchor="middle">Back</text><text x="80" y="120" textAnchor="middle">Entry</text><text x="10" y="62" textAnchor="middle" transform="rotate(-90 10 62)">Left</text><text x="150" y="62" textAnchor="middle" transform="rotate(90 150 62)">Right</text>
  </svg>
}
