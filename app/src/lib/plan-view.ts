import { isBlocked } from './tracker-calc'
import type { Task } from './tracker-types'

export const planViews = ['Open', 'Ready to work', 'Blocked', 'Suggested', 'Done', 'All'] as const
export type PlanView = typeof planViews[number]

export function matchesPlanView(task: Task, tasks: Task[], view: PlanView): boolean {
  if (view === 'All') return true
  if (view === 'Done') return task.status === 'done'
  if (view === 'Suggested') return task.status === 'suggested'
  if (view === 'Blocked') return isBlocked(task, tasks)
  const open = task.status !== 'done' && task.status !== 'suggested'
  return open && (view === 'Open' || !isBlocked(task, tasks))
}

export function removeTask(tasks: Task[], id: string): Task[] {
  return tasks
    .filter((task) => task.id !== id)
    .map((task) => task.dependsOn.includes(id)
      ? { ...task, dependsOn: task.dependsOn.filter((dependency) => dependency !== id) }
      : task)
}
