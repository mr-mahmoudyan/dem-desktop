import { X } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { buildClarifyInput, initialForm, primaryLabel, quickInput, type ClarifyForm } from '@/core/inbox/form'
import { kindLabel } from '@/core/inbox/logic'
import type { ClarifyField } from '@/core/inbox/logic'
import type { ClarifyInput, InboxItem } from '@/core/inbox/types'
import { cn } from '@/lib/utils'
import type { ProjectOption } from './inboxRoute'
import { Field, Segmented, SectionLabel, inputClass, outlineButton } from './ui'

type Quick = 'done' | 'maybe_one_day' | 'reference'

/** Render with key={item.id} so the form resets for every item. */
export function ClarifyPanel(props: {
  item: InboxItem
  projects: ProjectOption[]
  busy: boolean
  error: string | null
  onClarify: (input: ClarifyInput) => void
  onTrash: () => void
  onSkip: () => void
  onHide: () => void
}) {
  const { item } = props
  const [actionable, setActionable] = useState<'yes' | 'no'>('yes')
  const [form, setForm] = useState<ClarifyForm>(() => initialForm(item.title))
  const [fieldError, setFieldError] = useState<{ field: ClarifyField; message: string } | null>(null)

  const set = <K extends keyof ClarifyForm>(key: K, value: ClarifyForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setFieldError(null)
  }
  const errorFor = (f: ClarifyField) => (fieldError?.field === f ? fieldError.message : undefined)

  const quick = (outcome: Quick) => props.onClarify(quickInput(item.id, outcome))

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    if (props.busy) return
    const r = buildClarifyInput(item.id, form, new Date())
    if (!r.ok) return setFieldError({ field: r.field, message: r.message })
    props.onClarify(r.input)
  }
  const onTextKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit()
  }

  const toggle = (on: boolean, extra = '') =>
    cn(
      'min-h-11 cursor-pointer rounded-full border border-foreground px-[18px] text-sm font-semibold',
      on ? 'bg-foreground text-background' : 'bg-transparent text-foreground',
      extra,
    )

  return (
    <aside aria-label="Clarify and organize" className="flex w-[400px] flex-none flex-col gap-[18px] border-l border-border bg-card p-6">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-0.5">
          <h2 className="m-0 text-base font-semibold">Clarify</h2>
          <span className="text-xs text-muted-foreground">Optional. Ignore it and keep capturing.</span>
        </div>
        <button
          type="button"
          aria-label="Hide clarify panel"
          onClick={props.onHide}
          className="flex size-11 cursor-pointer items-center justify-center rounded-[10px] border-0 bg-transparent text-muted-foreground"
        >
          <X size={18} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-[18px]">
        <div className="flex flex-col gap-1.5">
          <span className="text-base font-semibold [overflow-wrap:anywhere]">{item.title}</span>
          {item.note && <p className="m-0 line-clamp-3 text-sm text-muted-foreground [overflow-wrap:anywhere]">{item.note}</p>}
          {item.kind !== 'text' && <span className="text-xs text-muted-foreground">{kindLabel(item)}</span>}
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[13px] font-medium">Actionable?</span>
            <Segmented
              label="Actionable"
              value={actionable}
              onChange={setActionable}
              options={[
                { value: 'yes', label: 'Yes' },
                { value: 'no', label: 'No' },
              ]}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={outlineButton} disabled={props.busy} onClick={() => quick('done')}>
              Do it now (2 min)
            </button>
            <button type="button" className={outlineButton} disabled={props.busy} onClick={() => quick('maybe_one_day')}>
              Maybe one day
            </button>
            <button type="button" className={outlineButton} disabled={props.busy} onClick={() => quick('reference')}>
              Reference
            </button>
            <button type="button" className={outlineButton} disabled={props.busy} onClick={props.onTrash}>
              Trash
            </button>
          </div>
        </div>

        {actionable === 'yes' && (
          <>
            <Field id="clarify-text" label="Next action and context" error={errorFor('actionText')}>
              <textarea
                id="clarify-text"
                rows={2}
                value={form.actionText}
                onChange={(e) => set('actionText', e.target.value)}
                onKeyDown={onTextKey}
                maxLength={1000}
                aria-invalid={!!errorFor('actionText')}
                aria-describedby={errorFor('actionText') ? 'clarify-text-error' : undefined}
                placeholder="Start with a verb, then add where or what you need, like @computer"
                className={cn(inputClass, 'resize-none py-3')}
              />
            </Field>

            <button
              type="button"
              aria-pressed={form.isProject}
              onClick={() => set('isProject', !form.isProject)}
              className={cn(outlineButton, 'self-start', form.isProject && 'border-foreground font-semibold')}
            >
              More than one step? Make it a project
            </button>

            {!form.isProject && (
              <>
                <div className="flex flex-col gap-2">
                  <span className="text-xs text-muted-foreground">Eisenhower</span>
                  <div role="group" aria-label="Importance and urgency" className="flex gap-2">
                    <button type="button" aria-pressed={form.important} className={toggle(form.important, 'flex-1')} onClick={() => set('important', !form.important)}>
                      Important
                    </button>
                    <button type="button" aria-pressed={form.urgent} className={toggle(form.urgent, 'flex-1')} onClick={() => set('urgent', !form.urgent)}>
                      Urgent
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <SectionLabel>Organize</SectionLabel>
                  <div className="grid grid-cols-2 gap-3">
                    <Field id="clarify-project" label="Project">
                      <select id="clarify-project" value={form.projectId} onChange={(e) => set('projectId', e.target.value)} className={inputClass}>
                        <option value="">No project</option>
                        {props.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field id="clarify-estimate" label="Estimate" error={errorFor('estimateMin')}>
                      <input id="clarify-estimate" type="text" inputMode="text" placeholder="25 min" value={form.estimate} onChange={(e) => set('estimate', e.target.value)} aria-invalid={!!errorFor('estimateMin')} className={inputClass} />
                    </Field>
                    <Field id="clarify-due" label="Due" error={errorFor('dueDate')}>
                      <input id="clarify-due" type="text" placeholder="tomorrow, mon, 2026-12-24" value={form.due} onChange={(e) => set('due', e.target.value)} aria-invalid={!!errorFor('dueDate')} className={inputClass} />
                    </Field>
                    <Field id="clarify-who" label="Waiting for" error={errorFor('waitingFor')}>
                      <input id="clarify-who" type="text" placeholder="Person" value={form.waitingFor} onChange={(e) => set('waitingFor', e.target.value)} maxLength={200} aria-invalid={!!errorFor('waitingFor')} className={inputClass} />
                    </Field>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {props.error && (
          <p role="alert" className="m-0 text-sm text-destructive">
            {props.error}
          </p>
        )}

        <div className="mt-auto flex items-center gap-2.5 border-t border-border pt-3.5">
          {actionable === 'yes' && (
            <button
              type="submit"
              disabled={props.busy}
              className="min-h-12 cursor-pointer rounded-full border-0 bg-foreground px-[22px] text-[15px] font-semibold text-background disabled:opacity-60"
            >
              {primaryLabel(form)}
            </button>
          )}
          <button type="button" disabled={props.busy} onClick={props.onTrash} className="min-h-12 cursor-pointer border-0 bg-transparent px-4 text-[15px] text-muted-foreground">
            Trash
          </button>
          <button type="button" onClick={props.onSkip} className="min-h-12 cursor-pointer border-0 bg-transparent px-4 text-[15px] text-muted-foreground">
            Skip
          </button>
        </div>
      </form>
    </aside>
  )
}