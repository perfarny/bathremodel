import { splitLine } from './tracker-calc'
import type { CostLine } from './tracker-types'

export type SpendView = 'paid' | 'owed' | 'projected'

export function categorySpend(costs: CostLine[], view: SpendView) {
  const grouped = new Map<string, number>()
  for (const cost of costs) {
    const split = splitLine(cost)
    const amount = view === 'paid' ? split.paid : view === 'owed' ? split.paid + split.committedOpen : split.projected
    grouped.set(cost.category, (grouped.get(cost.category) ?? 0) + amount)
  }
  return Array.from(grouped, ([name, amount]) => ({ name, amount })).filter((row) => row.amount > 0).sort((a, b) => b.amount - a.amount)
}

export function itemLink(url: string): { href: string; label: string } | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return { href: parsed.href, label: parsed.hostname.endsWith('homedepot.com') && parsed.pathname.startsWith('/b/') ? 'Browse category' : 'Item / listing' }
  } catch {
    return null
  }
}
