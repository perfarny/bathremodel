import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Overview } from '../src/Overview'
import { noteBullets } from '../src/lib/note-bullets'
import { parseTrackerData } from '../src/lib/tracker-parse'

const data = parseTrackerData(JSON.parse(readFileSync(new URL('../../bathroom-remodel-tracker-old/data/tracker-data.json', import.meta.url), 'utf8')))
if (!data) throw new Error('Invalid project backup')

describe('overview', () => {
  it('breaks existing sentences and newline-separated details into bullets without splitting decimals', () => {
    expect(noteBullets('Glass is 3.5 in thick. Confirm with fabricator.\n- Hinges on left.')).toEqual([
      'Glass is 3.5 in thick.', 'Confirm with fabricator.', 'Hinges on left.',
    ])
    expect(noteBullets('  \n')).toEqual([])
  })

  it('shows room and shower details and actual unfinished prerequisites', () => {
    const markup = renderToStaticMarkup(<Overview data={data!} canEdit={false} saving={false} update={vi.fn()} onNavigate={vi.fn()} onTask={vi.fn()} />)
    expect(markup).toContain('48')
    expect(markup).toContain('Shower layout, top view')
    expect(markup).toContain('Entry side: glass door + short fixed glass panel.')
    expect(markup).toContain('Waiting on')
    expect(markup).toContain('Move electrical in bump out')
    expect(markup).toContain('$5,490.99')
  })

  it('distinguishes an unset budget from zero', () => {
    const noBudget = { ...data!, settings: { ...data!.settings, budget: null } }
    const markup = renderToStaticMarkup(<Overview data={noBudget} canEdit={false} saving={false} update={vi.fn()} onNavigate={vi.fn()} onTask={vi.fn()} />)
    expect(markup).toContain('Budget not entered')
    expect(markup).toContain('Not entered')
  })
})
