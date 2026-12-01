import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Costs } from '../src/Costs'
import { categorySpend, itemLink } from '../src/lib/cost-view'
import { parseTrackerData } from '../src/lib/tracker-parse'

const data = parseTrackerData(JSON.parse(readFileSync(new URL('../../bathroom-remodel-tracker-old/data/tracker-data.json', import.meta.url), 'utf8')))!

describe('costs view', () => {
  it('uses the money stages for category totals including partial and cancelled payments', () => {
    const base = data.costs[0]
    const payment = { id: 'p', amount: 25, date: '', method: '', note: '', receiptUrl: '' }
    const lines = [
      { ...base, category: 'A', estimate: 100, committed: 80, payments: [payment] },
      { ...base, category: 'B', estimate: 200, committed: null, payments: [payment], cancelled: true },
    ]
    expect(categorySpend(lines, 'paid')).toEqual([{ name: 'A', amount: 25 }, { name: 'B', amount: 25 }])
    expect(categorySpend(lines, 'owed')).toEqual([{ name: 'A', amount: 80 }, { name: 'B', amount: 25 }])
    expect(categorySpend(lines, 'projected')).toEqual([{ name: 'A', amount: 80 }, { name: 'B', amount: 25 }])
    expect(categorySpend(data.costs, 'paid').reduce((sum, row) => sum + row.amount, 0)).toBeCloseTo(2828.13)
  })

  it('preserves historical URLs, distinguishes browse pages, and rejects unsafe links', () => {
    const links = data.costs.map((line) => itemLink(line.sourceUrl)).filter((link) => link !== null)
    expect(links).toHaveLength(14)
    expect(links.filter((link) => link.label === 'Browse category')).toHaveLength(2)
    expect(itemLink('javascript:alert(1)')).toBeNull()
    expect(itemLink('')).toBeNull()
  })

  it('renders historical item links and payment controls without exposing edit controls to visitors', () => {
    const markup = renderToStaticMarkup(<Costs data={data} canEdit={false} saving={false} update={vi.fn()} />)
    expect(markup).toContain(data.costs[22].sourceUrl)
    expect(markup).toContain('Browse category')
    expect(markup).toContain('No item link saved')
    expect(markup).toContain('Spend by category')
    expect(markup).toContain('Payments')
    expect(markup).not.toContain('Add cost line')
    expect(markup).not.toContain('Delete Nail')
  })
})
