import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { contingencyAmount, isBlocked, planOrder, splitLine, totalsOf } from '../src/lib/tracker-calc'
import { parseTrackerData } from '../src/lib/tracker-parse'

const backup = JSON.parse(readFileSync(new URL('../../bathroom-remodel-tracker-old/data/tracker-data.json', import.meta.url), 'utf8'))
const data = parseTrackerData(backup)
if (!data) throw new Error('The project backup did not validate')

describe('migration data', () => {
  it('preserves every record and payment', () => {
    expect([data.costs.length, data.costs.flatMap((c) => c.payments).length, data.tasks.length, data.decisions.length, data.sources.length]).toEqual([36, 22, 16, 10, 12])
  })

  it('preserves the budget and independent money stages', () => {
    const totals = totalsOf(data.costs)
    expect(totals.paid).toBeCloseTo(2828.13, 2)
    expect(totals.committedOpen).toBeCloseTo(0, 2)
    expect(totals.estimateOpen).toBeCloseTo(1680.88, 2)
    expect(totals.projected).toBeCloseTo(4509.01, 2)
    expect(data.settings.budget).toBe(10000)
    expect(contingencyAmount(data.settings)).toBe(1500)
  })

  it('orders prerequisites first and identifies blocked tasks', () => {
    const first = planOrder(data.tasks).slice(0, 5)
    expect(first.map((t) => t.title)).toEqual([
      'Move electrical in bump out',
      'Remove bump out wall',
      'Cut out all flooring',
      'Reroute plumbing',
      'Sister joists',
    ])
    expect(first.map((t) => isBlocked(t, data.tasks))).toEqual([false, true, true, false, true])
  })

  it('does not double count commitments, estimates, or cancelled lines', () => {
    const cost = data.costs[0]
    const payment = { id: 'p', date: '', amount: 25, method: '', receiptUrl: '', note: '' }
    expect(splitLine({ ...cost, estimate: 100, committed: 80, payments: [payment], cancelled: false })).toMatchObject({ paid: 25, committedOpen: 55, estimateOpen: 0, projected: 80 })
    expect(splitLine({ ...cost, estimate: 100, committed: null, payments: [payment], cancelled: false })).toMatchObject({ paid: 25, committedOpen: 0, estimateOpen: 75, projected: 100 })
    expect(splitLine({ ...cost, estimate: 100, committed: 80, payments: [payment], cancelled: true })).toMatchObject({ paid: 25, committedOpen: 0, estimateOpen: 0, projected: 25 })
  })
})
