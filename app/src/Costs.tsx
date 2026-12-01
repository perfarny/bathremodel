import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { BudgetPicture } from './Overview'
import { categorySpend, itemLink, type SpendView } from './lib/cost-view'
import { fmtMoney, parseAmount, splitLine, stageOf, todayISO, totalsOf } from './lib/tracker-calc'
import { COST_CATEGORIES, type CostLine, type Payment, type TrackerData } from './lib/tracker-types'

type Props = { data: TrackerData; canEdit: boolean; saving: boolean; update: (data: TrackerData) => Promise<boolean> }
const colors = ['#32688b', '#80b4ce', '#303c45', '#84929b', '#50999b', '#bd955e', '#8076a4', '#b3c2c9']
const stages = ['No amount', 'Estimate', 'Committed', 'Partly paid', 'Paid', 'Cancelled'] as const
const blankLine = (): CostLine => ({ id: '', description: '', category: 'Other', vendor: '', estimate: null, committed: null, payments: [], cancelled: false, sourceUrl: '', sourceId: '', verification: 'unverified', notes: '' })

export function Costs({ data, canEdit, saving, update }: Props) {
  const [category, setCategory] = useState('')
  const [stage, setStage] = useState('')
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<CostLine | null>(null)
  const [paying, setPaying] = useState<string | null>(null)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const money = (value: number | null) => value === null ? 'Not entered' : fmtMoney(value, data.settings.currency)
  const rows = data.costs.filter((line) => (!category || category === line.category) && (!stage || stageOf(line) === stage) && `${line.description} ${line.vendor} ${line.notes}`.toLowerCase().includes(search.trim().toLowerCase()))
  const totals = totalsOf(rows)
  const paymentLine = data.costs.find((line) => line.id === paying)

  async function saveLine(line: CostLine) {
    const ok = await update({ ...data, costs: line.id ? data.costs.map((existing) => existing.id === line.id ? line : existing) : [...data.costs, { ...line, id: `cost-${crypto.randomUUID()}` }] })
    if (ok) { setEditing(null); setNotice('Cost line saved.') }
    return ok
  }
  async function removeLine(line: CostLine) {
    if (!window.confirm(`Delete "${line.description}" and its ${line.payments.length} payment(s)? This cannot be undone.`)) return
    if (await update({ ...data, costs: data.costs.filter((existing) => existing.id !== line.id) })) setNotice('Cost line deleted.')
  }
  return <div className="section costs-page">
    <div className="section-head"><h1>Costs</h1>{canEdit && <div className="cost-actions"><button disabled={saving} onClick={() => setBudgetOpen(true)}>Budget &amp; contingency</button><button className="primary-button" disabled={saving} onClick={() => setEditing(blankLine())}>+ Add cost line</button></div>}</div>
    <p role="status">{notice}</p>
    <section className="card overview-card"><BudgetPicture settings={data.settings} totals={totalsOf(data.costs)} /></section>
    <SpendByCategory costs={data.costs} currency={data.settings.currency} />
    <section aria-labelledby="ledger-heading">
      <div className="ledger-heading"><h2 id="ledger-heading">Ledger <small className="hint">({rows.length} of {data.costs.length})</small></h2>
        <div className="ledger-filters"><label>Search<input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Item or vendor" /></label>
          <label>Category<select value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{Array.from(new Set(data.costs.map((line) => line.category))).sort().map((name) => <option key={name}>{name}</option>)}</select></label>
          <label>Stage<select value={stage} onChange={(e) => setStage(e.target.value)}><option value="">All stages</option>{stages.map((name) => <option key={name}>{name}</option>)}</select></label>
        </div>
      </div>
      <div className="table-wrap"><table className="cost-ledger"><caption className="sr-only">Cost ledger, filtered totals below</caption>
        <thead><tr><th scope="col">Item</th><th scope="col">Stage</th><th scope="col">Estimate</th><th scope="col">Committed</th><th scope="col">Paid</th><th scope="col">Projected</th><th scope="col">Links &amp; source</th><th scope="col">Actions</th></tr></thead>
        <tbody>{rows.map((line) => {
          const split = splitLine(line)
          const source = data.sources.find((source) => source.id === line.sourceId)
          const direct = itemLink(line.sourceUrl)
          const sourceLink = itemLink(source?.url ?? '')
          const currentStage = stageOf(line)
          return <tr key={line.id}>
            <th scope="row"><strong className={line.cancelled ? 'cancelled-item' : ''}>{line.description || 'Untitled item'}</strong><small>{line.category}{line.vendor && ` · ${line.vendor}`}</small>{line.notes && <details><summary>Notes</summary><p>{line.notes}</p></details>}{split.overpaid && <small className="cost-warning">Payments exceed the committed amount.</small>}</th>
            <td><span className={`badge stage-${currentStage.toLowerCase().replaceAll(' ', '-')}`}>{currentStage}</span></td>
            <td className="amount">{money(line.estimate)}</td><td className="amount">{money(line.committed)}</td><td className="amount">{line.payments.length ? money(split.paid) : 'No payments'}<small>{line.payments.length > 0 && `${line.payments.length} payment${line.payments.length === 1 ? '' : 's'}`}</small></td>
            <td className="amount"><strong>{currentStage === 'No amount' ? 'Not entered' : money(split.projected)}</strong></td>
            <td className="cost-links"><span className={`badge verification-${line.verification}`}>{line.verification === 'confirmed' ? 'Confirmed' : 'Unverified'}</span>{direct ? <a href={direct.href} target="_blank" rel="noreferrer">{direct.label} ↗</a> : <small>No item link saved</small>}{sourceLink && sourceLink.href !== direct?.href && <a href={sourceLink.href} target="_blank" rel="noreferrer">Source ↗</a>}{source && <small>{source.title}</small>}</td>
            <td><div className="row-actions"><button onClick={() => setPaying(line.id)}>Payments<span className="sr-only"> for {line.description}</span></button>{canEdit && <><button disabled={saving} aria-label={`Edit ${line.description}`} onClick={() => setEditing(line)}>Edit</button><button disabled={saving} aria-label={`Delete ${line.description}`} onClick={() => void removeLine(line)}>Delete</button></>}</div></td>
          </tr>
        })}</tbody>
        <tfoot><tr><th scope="row" colSpan={4}>Shown total</th><td className="amount">{money(totals.paid)}</td><td className="amount">{money(totals.projected)}</td><td colSpan={2} /></tr></tfoot>
      </table></div>
      {!rows.length && <p className="card">No cost lines match these filters.</p>}
      <p className="hint cost-explainer">Projected = paid + remaining commitments, or unpaid estimates when nothing is committed. A commitment replaces its estimate. Blank amounts mean not entered, not zero. Shopping-list prices and stock may have changed since they were recorded.</p>
    </section>
    {editing && canEdit && <Modal title={editing.id ? 'Edit cost line' : 'Add cost line'} onClose={() => setEditing(null)} busy={saving}><LineForm key={editing.id} line={editing} sources={data.sources} busy={saving} save={saveLine} /></Modal>}
    {paymentLine && <Modal title={`Payments: ${paymentLine.description}`} onClose={() => setPaying(null)} busy={saving}><Payments line={paymentLine} data={data} canEdit={canEdit} saving={saving} update={update} /></Modal>}
    {budgetOpen && canEdit && <Modal title="Budget & contingency" onClose={() => setBudgetOpen(false)} busy={saving}><BudgetForm data={data} busy={saving} save={async (settings) => { const ok = await update({ ...data, settings }); if (ok) { setBudgetOpen(false); setNotice('Budget saved.') } return ok }} /></Modal>}
  </div>
}

function SpendByCategory({ costs, currency }: { costs: CostLine[]; currency: string }) {
  const [view, setView] = useState<SpendView>('paid')
  const all = categorySpend(costs, view)
  const grouped = all.length > 8 ? [...all.slice(0, 7), { name: 'Remaining categories', amount: all.slice(7).reduce((sum, row) => sum + row.amount, 0) }] : all
  const total = grouped.reduce((sum, row) => sum + row.amount, 0)
  const gradient = grouped.map((row, index) => {
    const start = grouped.slice(0, index).reduce((sum, entry) => sum + entry.amount, 0) / total * 100
    return `${colors[index]} ${start}% ${start + row.amount / total * 100}%`
  }).join(', ')
  return <section className="card overview-card" aria-labelledby="category-spend-heading">
    <div className="section-head"><div><h2 id="category-spend-heading">Spend by category</h2><p className="hint">{view === 'paid' ? 'Money actually paid so far.' : view === 'owed' ? 'Paid plus remaining commitments.' : 'Paid, remaining commitments and open estimates.'}</p></div>
      <div className="cost-actions" role="group" aria-label="Spend view">{([['paid', 'Paid'], ['owed', 'Paid + owed'], ['projected', 'Projected']] as const).map(([key, label]) => <button key={key} aria-pressed={view === key} className={view === key ? 'primary-button' : ''} onClick={() => setView(key)}>{label}</button>)}</div>
    </div>
    {total > 0 ? <div className="category-layout"><div className="spend-donut" style={{ background: `conic-gradient(${gradient})` }} aria-hidden="true"><div><small>{view === 'paid' ? 'Paid' : view === 'owed' ? 'Paid + owed' : 'Projected'}</small><strong>{fmtMoney(total, currency)}</strong></div></div>
      <table className="category-table"><caption className="sr-only">Spending by category</caption><thead><tr><th scope="col">Category</th><th scope="col">Amount</th><th scope="col">Share</th></tr></thead><tbody>{grouped.map((row, index) => <tr key={row.name}><th scope="row"><span className="category-swatch" style={{ background: colors[index] }} />{row.name}</th><td>{fmtMoney(row.amount, currency)}</td><td>{Math.round(row.amount / total * 100)}%</td></tr>)}</tbody><tfoot><tr><th scope="row">Total</th><td>{fmtMoney(total, currency)}</td><td>100%</td></tr></tfoot></table>
    </div> : <p>No amounts recorded for this view.</p>}
  </section>
}

function Modal({ title, children, onClose, busy }: { title: string; children: ReactNode; onClose: () => void; busy: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close() }, [])
  return <dialog ref={ref} className="cost-dialog" aria-labelledby="cost-dialog-title" onCancel={(event) => { event.preventDefault(); if (!busy) onClose() }}>
    <div className="section-head"><h2 id="cost-dialog-title">{title}</h2><button type="button" disabled={busy} onClick={onClose} aria-label="Close dialog">Close</button></div>{children}
  </dialog>
}

function LineForm({ line, sources, busy, save }: { line: CostLine; sources: TrackerData['sources']; busy: boolean; save: (line: CostLine) => Promise<boolean> }) {
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const estimate = parseAmount(form.get('estimate'))
    const committed = parseAmount(form.get('committed'))
    if (!text('description')) return setError('Enter an item description.')
    if (estimate === 'invalid' || committed === 'invalid') return setError('Amounts must be non-negative numbers, or blank if not entered.')
    if (text('sourceUrl') && !itemLink(text('sourceUrl'))) return setError('Use an http or https item/listing URL.')
    const ok = await save({ ...line, description: text('description'), category: text('category'), vendor: text('vendor'), estimate, committed, sourceUrl: text('sourceUrl'), sourceId: text('sourceId'), verification: text('verification') === 'confirmed' ? 'confirmed' : 'unverified', notes: text('notes'), cancelled: form.get('cancelled') === 'on' })
    if (!ok) setError('Not saved. Your entries are still here; check the error above and try again.')
  }
  return <form className="form" onSubmit={(event) => void submit(event)}><fieldset disabled={busy}>
    <p className="hint">Leave unknown amounts blank. Payments are recorded separately.</p>
    <label>Description<input name="description" defaultValue={line.description} required /></label>
    <div className="form-grid"><label>Category<select name="category" defaultValue={line.category}>{Array.from(new Set([...COST_CATEGORIES, line.category])).map((name) => <option key={name}>{name}</option>)}</select></label><label>Vendor<input name="vendor" defaultValue={line.vendor} /></label></div>
    <div className="form-grid"><label>Estimate<input name="estimate" inputMode="decimal" defaultValue={line.estimate ?? ''} /></label><label>Committed amount<input name="committed" inputMode="decimal" defaultValue={line.committed ?? ''} /></label></div>
    <label>Item / listing URL<input name="sourceUrl" type="url" defaultValue={line.sourceUrl} placeholder="https://" /></label>
    <div className="form-grid"><label>Related source<select name="sourceId" defaultValue={line.sourceId}><option value="">None</option>{sources.map((source) => <option key={source.id} value={source.id}>{source.title}</option>)}</select></label><label>Verification<select name="verification" defaultValue={line.verification}><option value="unverified">Unverified</option><option value="confirmed">Confirmed</option></select></label></div>
    <label>Notes<textarea name="notes" defaultValue={line.notes} rows={4} /></label>
    <label className="checkbox-label"><input type="checkbox" name="cancelled" defaultChecked={line.cancelled} />Cancelled (only payments still count)</label>
    {error && <p role="alert" className="cost-warning">{error}</p>}<button type="submit" className="primary-button">{busy ? 'Saving…' : 'Save cost line'}</button>
  </fieldset></form>
}

function Payments({ line, data, canEdit, saving, update }: Props & { line: CostLine }) {
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function change(payments: Payment[]) {
    const ok = await update({ ...data, costs: data.costs.map((cost) => cost.id === line.id ? { ...cost, payments } : cost) })
    if (ok) { setError(''); setNotice('Payments saved.') }
    else setError('Payment changes were not saved. Your entries are still here.')
    return ok
  }
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const element = event.currentTarget
    const form = new FormData(element)
    const amount = parseAmount(form.get('amount'))
    if (amount === 'invalid' || amount === null || amount === 0) return setError('Enter an amount greater than zero.')
    const text = (name: string) => String(form.get(name) ?? '').trim()
    if (await change([...line.payments, { id: `payment-${crypto.randomUUID()}`, amount, date: text('date'), method: text('method'), note: text('note'), receiptUrl: '' }])) element.reset()
  }
  return <><p>Total paid: <strong>{fmtMoney(splitLine(line).paid, data.settings.currency)}</strong></p><p className="hint">Never enter card numbers, addresses or order numbers.</p>
    {line.payments.length ? <ul className="payment-list">{line.payments.map((payment) => <li key={payment.id}><div><strong>{fmtMoney(payment.amount, data.settings.currency)}</strong> · {payment.date || 'Date not entered'}{payment.method && ` · ${payment.method}`}<p>{payment.note}</p>{itemLink(payment.receiptUrl) && <a href={itemLink(payment.receiptUrl)!.href} target="_blank" rel="noreferrer">Saved receipt link</a>}</div>{canEdit && <button disabled={saving} onClick={() => { if (window.confirm('Delete this payment?')) void change(line.payments.filter((entry) => entry.id !== payment.id)) }}>Delete payment</button>}</li>)}</ul> : <p>No payments recorded.</p>}
    {canEdit && <form className="form" onSubmit={(event) => void add(event)}><fieldset disabled={saving}><h3>Record a payment</h3><div className="form-grid"><label>Amount paid<input name="amount" inputMode="decimal" required /></label><label>Date<input name="date" type="date" defaultValue={todayISO()} /></label></div><label>Method<input name="method" placeholder="Cash, card, transfer (no card numbers)" /></label><label>Note<textarea name="note" /></label><button className="primary-button" type="submit">{saving ? 'Saving…' : 'Add payment'}</button></fieldset></form>}
    {error && <p role="alert" className="cost-warning">{error}</p>}<p role="status">{notice}</p>
  </>
}

function BudgetForm({ data, busy, save }: { data: TrackerData; busy: boolean; save: (settings: TrackerData['settings']) => Promise<boolean> }) {
  const [error, setError] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    const budget = parseAmount(form.get('budget'))
    const contingencyValue = parseAmount(form.get('contingency'))
    const contingencyMode = form.get('mode') === 'percent' ? 'percent' : 'amount'
    if (budget === 'invalid' || contingencyValue === 'invalid') return setError('Enter non-negative amounts, or leave them blank.')
    if (contingencyMode === 'percent' && contingencyValue !== null && contingencyValue > 100) return setError('Contingency percent cannot exceed 100.')
    if (contingencyMode === 'amount' && budget !== null && contingencyValue !== null && contingencyValue > budget) return setError('Contingency is part of the budget and cannot exceed it.')
    if (!await save({ ...data.settings, budget, contingencyMode, contingencyValue })) setError('Budget was not saved. Your entries are still here.')
  }
  return <form className="form" onSubmit={(event) => void submit(event)}><fieldset disabled={busy}><p>Contingency is reserved within the total budget, not added to it.</p><label>Total budget<input name="budget" inputMode="decimal" defaultValue={data.settings.budget ?? ''} /></label><label>Contingency type<select name="mode" defaultValue={data.settings.contingencyMode}><option value="amount">Fixed amount</option><option value="percent">Percent of budget</option></select></label><label>Contingency value<input name="contingency" inputMode="decimal" defaultValue={data.settings.contingencyValue ?? ''} /></label>{error && <p role="alert" className="cost-warning">{error}</p>}<button type="submit" className="primary-button">{busy ? 'Saving…' : 'Save budget'}</button></fieldset></form>
}
