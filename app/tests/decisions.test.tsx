import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Decisions } from '../src/Decisions'
import { decisionPrompt, httpUrl, parseDecisionDraft, shoppingCost, shoppingDuplicate, storeSearch, type ShoppingItem } from '../src/lib/decision-helper'
import { parseTrackerData } from '../src/lib/tracker-parse'
import { blankDecision, seedData } from '../src/lib/tracker-types'

const decision = { ...blankDecision('decision'), id: 'selection', topic: 'Waterproofing', question: 'Which system fits?', sourceIds: ['source'] }
const item: ShoppingItem = { item: 'Waterproof board', search: 'waterproof board 1/2 in', quantity: 3, unit: 'sheets', category: 'Waterproofing', estUnitPrice: 12.25, note: 'Verify coverage.' }
const shopping = (items: unknown[] = [item]) => JSON.stringify({ summary: 'Measure first.', items })

describe('decision helper', () => {
  it('builds project-aware prompts without treating unpaid estimates as purchases or including unrelated source records', () => {
    const data = seedData()
    data.settings.budget = 10000
    data.settings.contingencyMode = 'amount'
    data.settings.contingencyValue = 1500
    data.settings.roomLength = '7 ft 6 in'
    data.costs = [shoppingCost(item, 3, 12.25, '', 'homedepot', decision)]
    data.sources[0].excerpt = 'Unrelated source excerpt'
    const prompt = decisionPrompt(data, decision, 'shopping', 'Avoid duplicate boards', 'lowes')
    expect(prompt).toContain('"contingencyWithinBudget": 1500')
    expect(prompt).toContain('"length": "7 ft 6 in"')
    expect(prompt).toContain('"stage": "Estimate"')
    expect(prompt).toContain('"paid": 0')
    expect(prompt).toContain('estimates are NOT purchases')
    expect(prompt).toContain("Preferred store: Lowe's")
    expect(prompt).not.toContain('Unrelated source excerpt')
  })

  it('accepts fenced structured comparisons and plain-text answers', () => {
    const draft = { summary: 'Two choices.', options: [{ name: 'Board', pros: ['Fast'], cons: ['Cost'], costRange: '$100-200, rough estimate' }], questions: ['Measure the walls?'] }
    expect(parseDecisionDraft('options', `Here is the draft:\n\`\`\`json\n${JSON.stringify(draft)}\n\`\`\``)).toEqual({ mode: 'options', ...draft })
    expect(parseDecisionDraft('ask', ' Verify the measurements first. ')).toEqual({ mode: 'ask', answer: 'Verify the measurements first.' })
  })

  it('rejects malformed, duplicate and invalid shopping results instead of silently importing partial lists', () => {
    expect(() => parseDecisionDraft('shopping', 'Not JSON')).toThrow('Could not read the JSON')
    expect(() => parseDecisionDraft('shopping', shopping([item, { ...item, item: ' waterproof  board ' }]))).toThrow('duplicate')
    expect(() => parseDecisionDraft('shopping', shopping([{ ...item, quantity: 0 }]))).toThrow('positive')
    expect(() => parseDecisionDraft('shopping', shopping([{ ...item, estUnitPrice: -1 }]))).toThrow('non-negative')
    expect(() => parseDecisionDraft('shopping', shopping([{ ...item, category: 'Imaginary category' }]))).toThrow('Unknown category')
    expect(() => parseDecisionDraft('shopping', shopping([item, { item: 'Missing required fields' }]))).toThrow()
    expect(parseDecisionDraft('shopping', shopping([{ ...item, quantity: null, estUnitPrice: null }]))).toMatchObject({ items: [{ quantity: null, estUnitPrice: null }] })
  })

  it('accepts long responses and long shopping notes without truncating them', () => {
    const note = 'a'.repeat(31000)
    const summary = 'b'.repeat(5000)
    const draft = parseDecisionDraft('shopping', JSON.stringify({ summary, items: [{ ...item, note }] }))
    expect(draft).toMatchObject({ summary, items: [{ note }] })
    expect(parseDecisionDraft('ask', note)).toEqual({ mode: 'ask', answer: note })
  })

  it('imports optional product URLs and rejects unsafe ones', () => {
    const productUrl = 'https://www.lowes.com/pd/example/123'
    const draft = parseDecisionDraft('shopping', shopping([{ ...item, productUrl }]))
    expect(draft).toMatchObject({ items: [{ productUrl }] })
    if (draft.mode !== 'shopping') throw new Error('Expected shopping draft')
    expect(shoppingCost(draft.items[0], 3, 12.25, draft.items[0].productUrl ?? '', 'lowes', decision).sourceUrl).toBe(productUrl)
    expect(parseDecisionDraft('shopping', shopping([item]))).toMatchObject({ items: [{ productUrl: '' }] })
    expect(() => parseDecisionDraft('shopping', shopping([{ ...item, productUrl: 'javascript:alert(1)' }]))).toThrow('Product links')
  })

  it('prefills a single labeled link from notes and keeps explicit URLs authoritative', () => {
    const productUrl = 'https://www.lowes.com/pd/example/123'
    const parsed = (note: string, extra = {}) => parseDecisionDraft('shopping', shopping([{ ...item, note, ...extra }]))
    expect(parsed(`Only if approved. Product URL: ${productUrl}`)).toMatchObject({ items: [{ productUrl }] })
    expect(parsed('Search link: https://www.lowes.com/search?searchTerm=SD9112')).toMatchObject({ items: [{ productUrl: 'https://www.lowes.com/search?searchTerm=SD9112' }] })
    expect(parsed(`This is a search, not a confirmed product page: ${productUrl}`)).toMatchObject({ items: [{ productUrl }] })
    expect(parsed(`Product URL: ${productUrl}.`, { productUrl: 'https://example.com/selected' })).toMatchObject({ items: [{ productUrl: 'https://example.com/selected' }] })
    expect(parsed(`Product URL: ${productUrl} Search link: https://example.com/search`)).toMatchObject({ items: [{ productUrl: '' }] })
    expect(parsed(`See ${productUrl}`)).toMatchObject({ items: [{ productUrl: '' }] })
    expect(parsed('Product URL: javascript:alert(1)')).toMatchObject({ items: [{ productUrl: '' }] })
  })

  it('creates only unverified estimates and keeps missing quantities/prices unknown', () => {
    const cost = shoppingCost(item, 3, 12.25, '', 'either', decision)
    expect(cost).toMatchObject({ description: 'Waterproof board (3 sheets)', estimate: 36.75, committed: null, payments: [], verification: 'unverified', vendor: '' })
    expect(cost.sourceUrl).toContain('https://www.homedepot.com/s/')
    expect(cost.notes).toContain('store search')
    expect(shoppingCost(item, null, 12.25, '', 'lowes', decision).estimate).toBeNull()
    expect(shoppingCost(item, 3, null, '', 'lowes', decision).estimate).toBeNull()
    expect(shoppingCost(item, 3, 0, 'https://example.com/product', 'lowes', decision)).toMatchObject({ estimate: 0, sourceUrl: 'https://example.com/product' })
    expect(() => shoppingCost(item, -1, 10, '', 'either', decision)).toThrow('Quantity')
    expect(() => shoppingCost(item, 1, 10, 'javascript:alert(1)', 'either', decision)).toThrow('Product links')
    const data = { ...seedData(), costs: [cost] }
    expect(parseTrackerData(JSON.parse(JSON.stringify(data)))?.costs).toEqual([cost])
  })

  it('detects existing shopping lines regardless of quantity and generates safe store searches', () => {
    const cost = shoppingCost(item, 3, 12.25, '', 'either', decision)
    expect(shoppingDuplicate(item, [cost])).toBe(true)
    expect(shoppingDuplicate(item, [{ ...cost, description: ' WATERPROOF  board ' }])).toBe(true)
    expect(shoppingDuplicate(item, [{ ...cost, cancelled: true }])).toBe(false)
    expect(storeSearch({ item: 'A & B #2', search: '' }, 'lowes')).toBe('https://www.lowes.com/search?searchTerm=A%20%26%20B%20%232')
    expect(httpUrl('javascript:alert(1)')).toBeUndefined()
    expect(httpUrl('data:text/html,test')).toBeUndefined()
  })
})

describe('decisions view', () => {
  it('shows a topic/detail workspace, helper and historical references without visitor edit controls', () => {
    const data = seedData()
    data.decisions = [decision]
    data.sources = [{ ...data.sources[0], id: 'source', title: 'Historical note', url: 'https://example.com/reference' }]
    const markup = renderToStaticMarkup(<Decisions data={data} canEdit={false} saving={false} update={vi.fn()} />)
    expect(markup).toContain('Details: Waterproofing')
    expect(markup).toContain('Help me decide')
    expect(markup).toContain('Historical references')
    expect(markup).toContain('https://example.com/reference')
    expect(markup).not.toContain('Edit topic')
    expect(markup).not.toContain('+ Decision')
  })
})
