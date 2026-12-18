import { CalendarCheck, FilePlus2, ListChecks, Target, Users, type LucideIcon } from 'lucide-react'
import type { Tint } from '../../shared/lib/colors'

export interface Template {
  id: string
  name: string
  description: string
  icon: LucideIcon
  tint: Tint
  /** Title and starting content of the new document. Blank uses the server defaults. */
  title?: string
  content?: string
}

const today = () => new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date())

const task = (text: string) => `<li data-type="taskItem" data-checked="false"><p>${text}</p></li>`

/**
 * Starting points for common team documents. Content uses only the formatting the
 * editor supports, and the server sanitises it like any other save.
 */
export function templates(): Template[] {
  return [
    {
      id: 'blank',
      name: 'Blank document',
      description: 'Start from an empty page',
      icon: FilePlus2,
      tint: 'blue',
    },
    {
      id: 'meeting',
      name: 'Meeting notes',
      description: 'Agenda, notes and action items',
      icon: Users,
      tint: 'violet',
      title: `Meeting notes – ${today()}`,
      content:
        `<h1>Meeting notes</h1><p><strong>Date:</strong> ${today()}<br><strong>Attendees:</strong> </p>` +
        '<h2>Agenda</h2><ol><li><p>Updates</p></li><li><p>Decisions needed</p></li><li><p>Next steps</p></li></ol>' +
        '<h2>Notes</h2><p></p>' +
        `<h2>Action items</h2><ul data-type="taskList">${task('Owner – action – due date')}</ul>`,
    },
    {
      id: 'brief',
      name: 'Project brief',
      description: 'Goal, scope, risks and timeline',
      icon: Target,
      tint: 'teal',
      title: 'Project brief',
      content:
        '<h1>Project brief</h1>' +
        '<blockquote><p>One sentence: what are we building, and for whom?</p></blockquote>' +
        '<h2>Problem</h2><p>What is not working today, and how do we know?</p>' +
        '<h2>Goals</h2><ul><li><p>Measurable goal 1</p></li><li><p>Measurable goal 2</p></li></ul>' +
        '<h2>Out of scope</h2><ul><li><p></p></li></ul>' +
        '<h2>Risks</h2><ul><li><p></p></li></ul>' +
        `<h2>Milestones</h2><ul data-type="taskList">${task('Design review')}${task('First release')}${task('Launch')}</ul>`,
    },
    {
      id: 'weekly',
      name: 'Weekly update',
      description: 'Wins, progress and blockers',
      icon: CalendarCheck,
      tint: 'green',
      title: `Weekly update – ${today()}`,
      content:
        '<h1>Weekly update</h1>' +
        '<h2>🎉 Wins</h2><ul><li><p></p></li></ul>' +
        '<h2>📈 Progress</h2><ul><li><p></p></li></ul>' +
        '<h2>🚧 Blockers</h2><ul><li><p></p></li></ul>' +
        `<h2>Next week</h2><ul data-type="taskList">${task('')}</ul>`,
    },
    {
      id: 'todo',
      name: 'To-do list',
      description: 'A simple checklist',
      icon: ListChecks,
      tint: 'amber',
      title: 'To-do list',
      content: `<h1>To-do list</h1><ul data-type="taskList">${task('First task')}${task('Second task')}</ul>`,
    },
  ]
}
