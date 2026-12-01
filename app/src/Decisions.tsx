import { useState, type FormEvent } from 'react'
import { DecisionHelper } from './DecisionHelper'
import { Modal } from './Modal'
import { httpUrl } from './lib/decision-helper'
import { fmtDate, todayISO } from './lib/tracker-calc'
import { DECISION_LABEL } from './lib/tracker-labels'
import { blankDecision, type Decision, type TrackerData } from './lib/tracker-types'

type Props = { data: TrackerData; canEdit: boolean; saving: boolean; update: (data: TrackerData) => Promise<boolean> }
const statusOrder: Decision['status'][] = ['unverified-topic', 'open', 'reviewing', 'confirmed', 'dropped']

export function Decisions({ data, canEdit, saving, update }: Props) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'confirmed'>('all')
  const [kind, setKind] = useState('')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [editing, setEditing] = useState<Decision | null>(null)
  const [helping, setHelping] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const pending = data.decisions.filter((decision) => decision.status !== 'confirmed' && decision.status !== 'dropped').length
  const confirmed = data.decisions.filter((decision) => decision.status === 'confirmed').length
  const rows = data.decisions.filter((decision) => (
    (filter === 'all' || (filter === 'confirmed' ? decision.status === 'confirmed' : decision.status !== 'confirmed' && decision.status !== 'dropped')) &&
    (!kind || decision.kind === kind) &&
    `${decision.topic} ${decision.question} ${decision.choice} ${decision.product} ${decision.vendor}`.toLowerCase().includes(search.trim().toLowerCase())
  )).sort((a, b) => statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status))
  const selected = rows.find((decision) => decision.id === selectedId) ?? rows[0]
  const helperDecision = data.decisions.find((decision) => decision.id === helping)
  async function saveDecision(decision: Decision) {
    const next = { ...decision, id: decision.id || `decision-${crypto.randomUUID()}` }
    if (await update({ ...data, decisions: decision.id ? data.decisions.map((item) => item.id === decision.id ? next : item) : [...data.decisions, next] })) {
      setEditing(null); setSelectedId(next.id); setFilter('all'); setKind(''); setSearch(''); setNotice(`Saved: ${next.topic}`)
      return true
    }
    return false
  }
  return <div className="section decisions-page">
    <div className="section-head"><div><h1>Selections &amp; decisions</h1><p className="hint plan-subtitle">Compare the possibilities. Keep the choices you agree on.</p></div>{canEdit && <div className="cost-actions"><button disabled={saving} onClick={() => setEditing(blankDecision('product'))}>+ Product selection</button><button className="primary-button" disabled={saving} onClick={() => setEditing(blankDecision('decision'))}>+ Decision</button></div>}</div>
    <div className="decision-summary"><span><strong>{pending}</strong> need a choice</span><span><strong>{confirmed}</strong> confirmed</span><span><strong>{data.decisions.length}</strong> topics total</span></div>
    <div className="ledger-heading"><div className="cost-actions" role="group" aria-label="Decision view">{([['all', 'All topics'], ['pending', 'Need a choice'], ['confirmed', 'Confirmed']] as const).map(([key, label]) => <button key={key} aria-pressed={filter === key} className={filter === key ? 'primary-button' : ''} onClick={() => setFilter(key)}>{label}</button>)}</div><div className="ledger-filters"><label>Search topics<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Topic, product or choice" /></label><label>Type<select value={kind} onChange={(event) => setKind(event.target.value)}><option value="">All types</option><option value="decision">Decisions</option><option value="product">Product selections</option></select></label></div></div>
    <p role="status">{notice}</p>
    {selected ? <div className="decision-workspace">
      <section className="decision-index" aria-label="Topics"><p className="hint">{rows.length} topics shown · select one for details</p><ul>{rows.map((decision) => <li key={decision.id}><button className={`decision-topic ${selected.id === decision.id ? 'selected' : ''}`} aria-pressed={selected.id === decision.id} onClick={() => setSelectedId(decision.id)}><span className="eyebrow">{decision.kind === 'product' ? 'Product selection' : 'Decision'}</span><strong>{decision.topic}</strong><span className={`badge decision-${decision.status}`}>{DECISION_LABEL[decision.status]}</span><small>{decision.choice || decision.product || decision.question || 'No choice recorded'}</small></button></li>)}</ul></section>
      <article className="card decision-detail" aria-label={`Details: ${selected.topic}`}>
        <div className="section-head"><span className={`badge decision-${selected.status}`}>{DECISION_LABEL[selected.status]}</span>{canEdit && <button disabled={saving} onClick={() => setEditing(selected)}>Edit topic</button>}</div>
        <h2>{selected.topic}</h2>
        {selected.status === 'unverified-topic' && <p className="decision-caution">Historical topic, not a confirmed choice. Review the details before treating it as agreed.</p>}
        {selected.question && <div className="decision-detail-block"><h3>The question</h3><p className="decision-prose">{selected.question}</p></div>}
        <section className="decision-choice"><h3>{selected.status === 'confirmed' ? 'Agreed choice' : 'Current leaning'}</h3><p>{[selected.choice, selected.product].filter(Boolean).join(' — ') || 'No choice recorded yet'}</p>{selected.vendor && <p className="hint">{selected.vendor}</p>}{httpUrl(selected.productUrl) && <a href={httpUrl(selected.productUrl)} target="_blank" rel="noreferrer">Product page</a>}{(selected.decidedBy || selected.decidedOn) && <small>Recorded{selected.decidedBy && ` by ${selected.decidedBy}`}{selected.decidedOn && ` on ${fmtDate(selected.decidedOn)}`}</small>}</section>
        {selected.status !== 'dropped' && <div className="helper-callout"><div><strong>Need a second opinion?</strong><p>Compare options, ask a question or draft a shopping list with your AI app.</p></div><button className="primary-button" disabled={saving} onClick={() => setHelping(selected.id)}>Help me decide</button></div>}
        {selected.alternatives && <section className="decision-detail-block"><h3>Options considered</h3><ul>{selected.alternatives.split('\n').filter((line) => line.trim()).map((line, index) => <li key={index}>{line}</li>)}</ul></section>}
        {selected.rationale && <section className="decision-detail-block"><h3>Decision notes &amp; rationale</h3><p className="decision-prose">{selected.rationale}</p></section>}
        {selected.sourceIds.length > 0 && <details className="decision-references"><summary>Historical references</summary><ul>{selected.sourceIds.map((id) => {
          const source = data.sources.find((source) => source.id === id)
          return <li key={id}>{source ? <>{httpUrl(source.url) ? <a href={httpUrl(source.url)} target="_blank" rel="noreferrer">{source.title}</a> : <strong>{source.title}</strong>} <span className="hint">({source.verification})</span>{source.excerpt && <p className="decision-prose">{source.excerpt}</p>}</> : 'Reference unavailable'}</li>
        })}</ul></details>}
      </article>
    </div> : <div className="card"><h2>No matching topics</h2><p className="hint">Try a different search or filter, or add a new decision.</p><button onClick={() => { setFilter('all'); setKind(''); setSearch('') }}>Show all topics</button></div>}
    {editing && canEdit && <Modal title={editing.id ? 'Edit topic' : 'Add topic'} onClose={() => setEditing(null)} busy={saving}><DecisionForm decision={editing} busy={saving} save={saveDecision} /></Modal>}
    {helperDecision && <DecisionHelper data={data} decision={helperDecision} canEdit={canEdit} saving={saving} update={update} onClose={() => setHelping(null)} />}
  </div>
}

function DecisionForm({ decision, busy, save }: { decision: Decision; busy: boolean; save: (decision: Decision) => Promise<boolean> }) {
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const status = statusOrder.find((status) => status === text('status'))
    const kind = text('kind') === 'product' ? 'product' : 'decision'
    if (!text('topic') || !status) return setError('Enter a topic and choose a status.')
    if (text('productUrl') && !httpUrl(text('productUrl'))) return setError('Use an http or https product URL.')
    if (status === 'confirmed' && !text('choice') && !text('product')) return setError('Record the agreed choice or product before confirming this topic.')
    const ok = await save({ ...decision, kind, topic: text('topic'), status, question: text('question'), alternatives: text('alternatives'), choice: text('choice'), product: text('product'), vendor: text('vendor'), productUrl: text('productUrl'), rationale: text('rationale'), decidedBy: text('decidedBy'), decidedOn: text('decidedOn') || (status === 'confirmed' ? todayISO() : '') })
    if (!ok) setError('Not saved. Your entries are still here; check the error above and try again.')
  }
  return <form className="form" onSubmit={(event) => void submit(event)}><fieldset disabled={busy}>
    <label>Topic<input name="topic" defaultValue={decision.topic} required /></label><div className="form-grid"><label>Type<select name="kind" defaultValue={decision.kind}><option value="decision">Decision</option><option value="product">Product selection</option></select></label><label>Status<select name="status" defaultValue={decision.status}>{statusOrder.map((status) => <option key={status} value={status}>{DECISION_LABEL[status]}</option>)}</select></label></div>
    <label>Question<textarea name="question" defaultValue={decision.question} rows={2} /></label><label>Options considered (one per line)<textarea name="alternatives" defaultValue={decision.alternatives} rows={3} /></label>
    <label>Chosen option / current leaning<input name="choice" defaultValue={decision.choice} /></label><div className="form-grid"><label>Product / model<input name="product" defaultValue={decision.product} /></label><label>Vendor<input name="vendor" defaultValue={decision.vendor} /></label></div><label>Product URL<input name="productUrl" type="url" defaultValue={decision.productUrl} /></label>
    <label>Decision notes &amp; rationale<textarea name="rationale" defaultValue={decision.rationale} rows={4} /></label><div className="form-grid"><label>Decided by<input name="decidedBy" defaultValue={decision.decidedBy} /></label><label>Decision date<input name="decidedOn" type="date" defaultValue={decision.decidedOn} /></label></div>
    <p className="hint">Confirm only after you agree on a choice. Drop a topic to retain its history without treating it as outstanding work.</p>
    {error && <p role="alert" className="cost-warning">{error}</p>}<button type="submit" className="primary-button">{busy ? 'Saving…' : 'Save topic'}</button>
  </fieldset></form>
}
