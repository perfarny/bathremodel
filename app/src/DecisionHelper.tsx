import { useState, type FormEvent } from 'react'
import { Modal } from './Modal'
import { decisionPrompt, parseDecisionDraft, shoppingCost, shoppingDuplicate, storeLabels, storeSearch, type DecisionDraft, type HelperMode, type Store } from './lib/decision-helper'
import { parseAmount, todayISO } from './lib/tracker-calc'
import type { Decision, TrackerData } from './lib/tracker-types'

type Props = { data: TrackerData; decision: Decision; canEdit: boolean; saving: boolean; update: (data: TrackerData) => Promise<boolean>; onClose: () => void }
const modes = { options: 'Compare options', ask: 'Ask a question', shopping: 'Shopping list' } as const

export function DecisionHelper({ data, decision, canEdit, saving, update, onClose }: Props) {
  const [mode, setMode] = useState<HelperMode>('options')
  const [notes, setNotes] = useState('')
  const [store, setStore] = useState<Store>('either')
  const [prompt, setPrompt] = useState('')
  const [answer, setAnswer] = useState('')
  const [draft, setDraft] = useState<DecisionDraft | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saved, setSaved] = useState(false)
  function close() {
    if (answer.trim() && !saved && !window.confirm('Close the helper and discard this unsaved response?')) return
    onClose()
  }
  function changeMode(next: HelperMode) {
    if (next === mode) return
    if (answer.trim() && !saved && !window.confirm('Switch modes and discard this unsaved response?')) return
    setMode(next); setPrompt(''); setAnswer(''); setDraft(null); setError(''); setNotice(''); setSaved(false)
  }
  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (mode === 'ask' && !notes.trim()) return setError('Enter your question first.')
    setPrompt(decisionPrompt(data, decision, mode, notes, store))
    setError(''); setNotice('')
  }
  async function copyPrompt() {
    try { await navigator.clipboard.writeText(prompt); setNotice('Prompt copied. Paste it into your AI app, then bring its response back here.'); setError('') }
    catch { setError('Clipboard access is unavailable. Select and copy the prompt text below manually.') }
  }
  function review() {
    try { setDraft(parseDecisionDraft(mode, answer)); setError(''); setNotice(''); setSaved(false) }
    catch (error) { setDraft(null); setError(error instanceof Error ? error.message : 'Could not read the response.') }
  }
  async function saveNotes() {
    if (!draft || draft.mode === 'shopping' || saving || saved) return
    let alternatives = decision.alternatives
    let content: string
    if (draft.mode === 'options') {
      const have = new Set(alternatives.split('\n').map((line) => line.replace(/ \(AI suggestion\)$/i, '').trim().toLowerCase()))
      const fresh = draft.options.filter((option) => !have.has(option.name.toLowerCase()))
      alternatives = [alternatives, ...fresh.map((option) => `${option.name} (AI suggestion)`)].filter(Boolean).join('\n')
      content = [draft.summary, ...draft.options.map((option) => `${option.name}\nPros: ${option.pros.join('; ')}\nCons: ${option.cons.join('; ')}\nRough cost: ${option.costRange || 'Unknown'}`), draft.questions.length ? `Questions to settle:\n${draft.questions.join('\n')}` : ''].filter(Boolean).join('\n\n')
    } else content = `Question: ${notes}\n\n${draft.answer}`
    const next = { ...decision, alternatives, rationale: [decision.rationale, `AI ${draft.mode === 'options' ? 'comparison' : 'answer'} (unverified), ${todayISO()}:\n${content}`].filter(Boolean).join('\n\n'), status: decision.status === 'unverified-topic' ? 'reviewing' as const : decision.status }
    if (await update({ ...data, decisions: data.decisions.map((item) => item.id === decision.id ? next : item) })) { setError(''); setSaved(true); setNotice('AI draft saved to this topic. Its confirmation status has not been changed.') }
    else setError('Not saved. Your draft is still here; check the error above and try again.')
  }
  return <Modal title={`Help me decide: ${decision.topic}`} onClose={close} busy={saving}>
    <p className="hint">No API key or paid integration. Review the project context, copy a prompt into your existing AI app, then paste its response here. Nothing is sent automatically.</p>
    <div className="cost-actions" role="group" aria-label="Helper mode">{(Object.keys(modes) as HelperMode[]).map((key) => <button key={key} disabled={saving} aria-pressed={mode === key} className={mode === key ? 'primary-button' : ''} onClick={() => changeMode(key)}>{modes[key]}</button>)}</div>
    <form className="form helper-step" onSubmit={prepare}><fieldset disabled={saving || Boolean(prompt)}>
      <h3>1. Prepare your prompt</h3><label>{mode === 'ask' ? 'Your question' : 'Preferences or constraints (optional)'}<textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} maxLength={4000} required={mode === 'ask'} placeholder={mode === 'shopping' ? 'For example: waterproofing supplies only; avoid items already purchased.' : 'What matters most: price, durability, appearance, measurements?'} /></label>
      {mode === 'shopping' && <label>Preferred store<select value={store} onChange={(event) => { if (event.target.value === 'either' || event.target.value === 'homedepot' || event.target.value === 'lowes') setStore(event.target.value) }}>{Object.entries(storeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
      {!prompt && <button type="submit" className="primary-button">Prepare prompt</button>}
    </fieldset></form>
    {prompt && <>
      <section className="helper-step"><h3>2. Copy to your AI app</h3><p className="hint">The prompt includes room dimensions and notes, budget, purchases and this topic. Only copy information you are comfortable sharing with your AI provider.</p><details><summary>Review / manually copy project prompt</summary><label className="form">Project-aware prompt<textarea className="prompt-text" rows={10} value={prompt} readOnly onFocus={(event) => event.target.select()} /></label></details>
        <div className="helper-actions"><button disabled={saving} onClick={() => void copyPrompt()}>Copy prompt</button><button disabled={saving} onClick={() => { if (answer.trim() && !saved && !window.confirm('Start over and discard this unsaved response?')) return; setPrompt(''); setAnswer(''); setDraft(null); setError(''); setNotice(''); setSaved(false) }}>Start over</button></div>
      </section>
      <section className="helper-step form"><h3>3. Paste and review the response</h3><label>AI response<textarea rows={7} value={answer} disabled={saving} onChange={(event) => { setAnswer(event.target.value); setDraft(null); setSaved(false); setError(''); setNotice('') }} placeholder={mode === 'ask' ? 'Paste the answer here.' : 'Paste the JSON response from your AI app.'} /></label><button disabled={saving || !answer.trim()} onClick={review}>Review pasted response</button></section>
    </>}
    {error && <p role="alert" className="cost-warning">{error}</p>}<p role="status">{notice}</p>
    {draft && <section className="helper-step"><h3>Unverified AI draft</h3><p className="hint">Check quantities, compatibility, prices and assumptions. AI output does not confirm a choice or place an order.</p>
      {draft.mode === 'ask' ? <p className="decision-prose">{draft.answer}</p> : <p className="decision-prose">{draft.summary}</p>}
      {draft.mode === 'options' && <><div className="comparison-options">{draft.options.map((option, index) => <article className="card" key={index}><h4>{option.name}</h4><p><strong>Rough cost:</strong> {option.costRange || 'Not known'}</p><strong>Pros</strong><ul>{option.pros.map((pro, index) => <li key={index}>{pro}</li>)}</ul><strong>Cons</strong><ul>{option.cons.map((con, index) => <li key={index}>{con}</li>)}</ul></article>)}</div>{draft.questions.length > 0 && <><h4>What would settle the choice?</h4><ul>{draft.questions.map((question, index) => <li key={index}>{question}</li>)}</ul></>}</>}
      {draft.mode === 'shopping'
        ? <ShoppingReview key={answer} draft={draft} {...{ data, decision, canEdit, saving, store, update }} onSaved={() => setSaved(true)} />
        : canEdit && <button className="primary-button" disabled={saving || saved} onClick={() => void saveNotes()}>{saved ? 'Draft saved' : draft.mode === 'options' ? 'Save comparison to topic' : 'Save answer to topic notes'}</button>}
      {!canEdit && <p className="hint">Sign in to save suggestions or add estimates to Costs.</p>}
    </section>}
  </Modal>
}

function ShoppingReview({ draft, data, decision, canEdit, saving, store, update, onSaved }: Omit<Props, 'onClose'> & { draft: Extract<DecisionDraft, { mode: 'shopping' }>; store: Store; onSaved: () => void }) {
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !canEdit) return
    const form = new FormData(event.currentTarget)
    const picked = new Set(form.getAll('picked').map(String))
    if (!picked.size) return setError('Select at least one item to add.')
    try {
      const additions = draft.items.flatMap((item, index) => {
        if (!picked.has(String(index))) return []
        if (shoppingDuplicate(item, data.costs)) throw new Error(`"${item.item}" is already in Costs. Edit the existing line there instead.`)
        const quantityText = String(form.get(`quantity-${index}`) ?? '').trim()
        const quantity = quantityText ? Number(quantityText) : null
        const price = parseAmount(form.get(`price-${index}`))
        if (price === 'invalid') throw new Error(`Enter a valid unit price for "${item.item}", or leave it blank.`)
        const url = String(form.get(`url-${index}`) ?? '').trim()
        return [shoppingCost(item, quantity, price, url, store, decision)]
      })
      if (await update({ ...data, costs: [...data.costs, ...additions] })) { setError(''); setNotice(`Added ${additions.length} unverified estimate line(s) to Costs. No purchases or payments were recorded.`); onSaved() }
      else setError('Nothing was added. Your selections are still here; check the error above and try again.')
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not add the shopping items.') }
  }
  return <form className="form shopping-review" onSubmit={(event) => void add(event)}><fieldset disabled={saving}>
    {draft.items.map((item, index) => {
      const duplicate = shoppingDuplicate(item, data.costs)
      return <article className="card shopping-item" key={index}>
        <label className="checkbox-label"><input type="checkbox" name="picked" value={index} disabled={!canEdit || duplicate} /><strong>{item.item}</strong></label>
        <p className="hint">{item.category}{duplicate && ' · Already in Costs'}</p>{item.note && <p>{item.note}</p>}
        <div className="helper-actions">{item.productUrl && <a href={item.productUrl} target="_blank" rel="noreferrer">Review supplied link</a>}<a href={storeSearch(item, store)} target="_blank" rel="noreferrer">Search {store === 'lowes' ? "Lowe's" : 'Home Depot'}</a>{store === 'either' && <a href={storeSearch(item, 'lowes')} target="_blank" rel="noreferrer">Search Lowe's</a>}</div>
        {canEdit && !duplicate && <><div className="form-grid"><label>Quantity{item.unit && ` (${item.unit})`}<input name={`quantity-${index}`} inputMode="decimal" defaultValue={item.quantity ?? ''} placeholder="Unknown" /></label><label>Est. unit price ({data.settings.currency})<input name={`price-${index}`} inputMode="decimal" defaultValue={item.estUnitPrice ?? ''} placeholder="Unknown" /></label></div><label>Product URL (optional)<input name={`url-${index}`} type="url" defaultValue={item.productUrl ?? ''} placeholder="Paste a verified product link, or leave blank for store search" /></label></>}
      </article>
    })}
    {canEdit && <><p className="hint">Only selected items will be added, in one save. Estimated total = quantity × unit price; either blank keeps the total unknown. Check supplied product links; otherwise store searches are used.</p><button className="primary-button" type="submit">{saving ? 'Saving…' : 'Add selected estimates to Costs'}</button></>}
    {error && <p role="alert" className="cost-warning">{error}</p>}<p role="status">{notice}</p>
  </fieldset></form>
}
