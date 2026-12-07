import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { parseDue, parseEstimate } from '@/core/inbox/form'
import { formatMinutes, sameEdit, toEdit } from '@/core/next-actions/logic'
import type { TaskEdit, TaskRow } from '@/core/next-actions/types'
import { Field, inputClass, outlineButton, SectionLabel } from '@/features/inbox/ui'
import { useSubtasks } from './useSubtasks'
import type { ProjectOption } from './nextActionsRoute'

export function TaskDetail(props: {
  task: TaskRow
  projects: ProjectOption[]
  error: string | null
  onSave: (edit: TaskEdit) => void
  onStart: () => void
  onFinish: () => void
  onBackToInbox: () => void
}) {
  const { task } = props
  const [edit, setEdit] = useState(() => toEdit(task))
  const [estimate, setEstimate] = useState(task.estimateMin == null ? '' : formatMinutes(task.estimateMin))
  const [fieldError, setFieldError] = useState<{ field: 'title' | 'dueDate' | 'estimateMin'; message: string } | null>(null)
  const subtasks = useSubtasks(task.id)
  const lastSaved = useRef<TaskEdit | null>(null)
  useEffect(() => { if (props.error) lastSaved.current = null }, [props.error])

  const save = (next: TaskEdit) => {
    if (!next.title.trim()) {
      setFieldError({ field: 'title', message: 'Give the task a name' })
      return
    }
    if (!sameEdit(lastSaved.current ?? toEdit(task), next)) {
      lastSaved.current = next
      props.onSave(next)
    }
  }

  const saveParsed = () => {
    const parsedEstimate = parseEstimate(estimate)
    if (!parsedEstimate.ok) {
      setFieldError({ field: 'estimateMin', message: 'Use minutes or hours, like 25 min or 1h30' })
      return
    }
    const parsedDue = parseDue(edit.dueDate ?? '', new Date())
    if (!parsedDue.ok) {
      setFieldError({ field: 'dueDate', message: 'Use today, tomorrow, a weekday or YYYY-MM-DD' })
      return
    }
    const next = { ...edit, estimateMin: parsedEstimate.value ?? null, dueDate: parsedDue.value ?? null }
    setFieldError(null)
    if (parsedEstimate.value != null) setEstimate(formatMinutes(parsedEstimate.value))
    setEdit(next)
    save(next)
  }

  const setField = <K extends keyof TaskEdit>(key: K, value: TaskEdit[K]) => {
    setEdit((current) => ({ ...current, [key]: value }))
    setFieldError(null)
  }

  const errorFor = (field: NonNullable<typeof fieldError>['field']) =>
    fieldError?.field === field ? fieldError.message : undefined

  const addSubtask = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const input = event.currentTarget
    const title = input.value.trim()
    if (!title) return
    void subtasks.add(title).then((ok) => { if (ok) input.value = '' })
  }

  return (
    <aside aria-label="Task details" className="flex w-[400px] flex-none flex-col gap-[18px] border-l border-border bg-card p-6">
      <div className="flex flex-col gap-1">
        <SectionLabel>Next action</SectionLabel>
      </div>

      <div className="flex flex-col gap-[18px]">
        <Field id="task-title" label="Task" error={errorFor('title')}>
          <input
            id="task-title"
            value={edit.title}
            onChange={(event) => setField('title', event.target.value)}
            onBlur={saveParsed}
            className={inputClass}
          />
        </Field>
        <Field id="task-notes" label="Notes">
          <textarea
            id="task-notes"
            value={edit.notes}
            onChange={(event) => setField('notes', event.target.value)}
            onBlur={saveParsed}
            rows={3}
            className={`${inputClass} resize-none py-3`}
          />
        </Field>
        <Field id="task-project" label="Project">
          <select
            id="task-project"
            value={edit.projectId ?? ''}
            onChange={(event) => {
              const next = { ...edit, projectId: event.target.value || null }
              setField('projectId', next.projectId)
              save(next)
            }}
            className={inputClass}
          >
            <option value="">No project</option>
            {props.projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="task-estimate" label="Estimate" error={errorFor('estimateMin')}>
            <input
              id="task-estimate"
              value={estimate}
              onChange={(event) => { setEstimate(event.target.value); setFieldError(null) }}
              onBlur={saveParsed}
              placeholder="25 min"
              className={inputClass}
            />
          </Field>
          <Field id="task-due" label="Due" error={errorFor('dueDate')}>
            <input
              id="task-due"
              value={edit.dueDate ?? ''}
              onChange={(event) => setField('dueDate', event.target.value || null)}
              onBlur={saveParsed}
              placeholder="tomorrow"
              className={inputClass}
            />
          </Field>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <SectionLabel>Subtasks</SectionLabel>
        <input aria-label="Add a subtask" placeholder="Add a subtask" onKeyDown={addSubtask} className={inputClass} />
        {subtasks.items.map((subtask) => (
          <div key={subtask.id} className="flex items-center gap-2">
            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={subtask.done}
                onChange={(event) => { void subtasks.toggle(subtask.id, event.target.checked) }}
              />
              <span className={subtask.done ? 'text-muted-foreground line-through' : ''}>{subtask.title}</span>
            </label>
            <button type="button" aria-label={`Remove subtask ${subtask.title}`} onClick={() => { void subtasks.remove(subtask.id) }} className={outlineButton}>
              Remove
            </button>
          </div>
        ))}
      </div>

      {(props.error || subtasks.error) && <p role="alert" className="m-0 text-sm text-destructive">{props.error ?? subtasks.error}</p>}

      <div className="mt-auto flex flex-col gap-2.5 border-t border-border pt-3.5">
        <button type="button" onClick={props.onStart} className="min-h-12 cursor-pointer rounded-full border-0 bg-foreground px-5 text-[15px] font-semibold text-background">Start focus</button>
        <button type="button" onClick={props.onFinish} className={outlineButton + ' justify-center'}>Finish</button>
        <button type="button" aria-label="back to Inbox" onClick={props.onBackToInbox} className={outlineButton + ' justify-center'}>Back to Inbox</button>
      </div>
    </aside>
  )
}