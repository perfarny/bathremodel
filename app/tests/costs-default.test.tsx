import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { Costs } from '../src/Costs'
import { seedData } from '../src/lib/tracker-types'

it('opens category spending with projected estimates included', () => {
  const data = seedData()
  data.costs = [{
    id: 'estimate', description: 'Unpaid item', category: 'Tools', vendor: '',
    estimate: 100, committed: null, payments: [], cancelled: false,
    sourceUrl: '', sourceId: '', verification: 'unverified', notes: '',
  }]
  const markup = renderToStaticMarkup(<Costs data={data} canEdit={false} saving={false} update={vi.fn()} />)
  expect(markup).toContain('aria-pressed="true" class="primary-button">Projected</button>')
  expect(markup).toContain('Paid, remaining commitments and open estimates.')
  expect(markup).toContain('>$100.00</strong>')
})
