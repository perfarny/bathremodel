import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ActionPlan } from '../src/ActionPlan'
import { matchesPlanView, removeTask } from '../src/lib/plan-view'
import { seedData, type Task } from '../src/lib/tracker-types'

const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id, title: id, status: 'todo', priority: '', owner: '', due: '', dependsOn: [], blocker: '', notes: '', origin: 'user', sourceId: '', ...extra,
})
const tasks = [
  task('Electrical', { priority: 'high' }),
  task('Wall', { dependsOn: ['Electrical'] }),
  task('Delivery', { blocker: 'Waiting for materials' }),
  task('Idea', { status: 'suggested' }),
  task('Finished', { status: 'done' }),
  task('Started', { status: 'in-progress' }),
  task('Manual block', { status: 'blocked' }),
]

describe('action plan', () => {
  it('separates actionable work, blocked work, suggestions and completed tasks', () => {
    const titles = (view: Parameters<typeof matchesPlanView>[2]) => tasks.filter((entry) => matchesPlanView(entry, tasks, view)).map((entry) => entry.title)
    expect(titles('Open')).toEqual(['Electrical', 'Wall', 'Delivery', 'Started', 'Manual block'])
    expect(titles('Ready to work')).toEqual(['Electrical', 'Started'])
    expect(titles('Blocked')).toEqual(['Wall', 'Delivery', 'Manual block'])
    expect(titles('Suggested')).toEqual(['Idea'])
    expect(titles('Done')).toEqual(['Finished'])
    expect(titles('All')).toHaveLength(7)
    const completed = tasks.map((entry) => entry.id === 'Electrical' ? { ...entry, status: 'done' as const } : entry)
    expect(matchesPlanView(completed[1], completed, 'Ready to work')).toBe(true)
  })

  it('shows linked blockers, progress and ordered tasks but no visitor editing controls', () => {
    const markup = renderToStaticMarkup(<ActionPlan data={{ ...seedData(), tasks }} canEdit={false} saving={false} update={vi.fn()} targetTask={null} />)
    expect(markup).toContain('1 of 7 complete')
    expect(markup).toContain('Waiting for materials')
    expect(markup).toContain('class="link-button">Electrical</button>')
    expect(markup.indexOf('<h2>Electrical</h2>')).toBeLessThan(markup.indexOf('<h2>Wall</h2>'))
    expect(markup).not.toContain('Add task')
    expect(markup).not.toContain('Mark done')
    expect(markup).not.toContain('<h2>Finished</h2>')
  })

  it('reveals a linked completed task even though the default view hides completed work', () => {
    const markup = renderToStaticMarkup(<ActionPlan data={{ ...seedData(), tasks }} canEdit={false} saving={false} update={vi.fn()} targetTask="Finished" />)
    expect(markup).toContain('<h2>Finished</h2>')
    expect(markup).toContain('target-task')
  })

  it('lets editors delete tasks and removes deleted tasks from prerequisite lists', () => {
    const withDependents = [
      task('Prerequisite'),
      task('Direct dependent', { dependsOn: ['Prerequisite'] }),
      task('Unrelated'),
    ]
    const removed = removeTask(withDependents, 'Prerequisite')
    expect(removed.map((entry) => entry.id)).toEqual(['Direct dependent', 'Unrelated'])
    expect(removed[0].dependsOn).toEqual([])
    expect(withDependents[1].dependsOn).toEqual(['Prerequisite'])

    const editorMarkup = renderToStaticMarkup(<ActionPlan data={{ ...seedData(), tasks }} canEdit saving={false} update={vi.fn()} targetTask={null} />)
    const visitorMarkup = renderToStaticMarkup(<ActionPlan data={{ ...seedData(), tasks }} canEdit={false} saving={false} update={vi.fn()} targetTask={null} />)
    expect(editorMarkup).toContain('aria-label="Delete Electrical"')
    expect(visitorMarkup).not.toContain('aria-label="Delete Electrical"')
  })
})
