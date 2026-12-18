import { X } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { useTranslation } from '@/app/i18n'
import { SelectField } from '@/components/ui/select'
import { buildClarifyInput, initialForm, outcomeOf, quickInput, type ClarifyForm } from '@/core/inbox/form'
import { formatBytes } from '@/core/inbox/logic'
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
  const { t } = useTranslation()
  const [actionable, setActionable] = useState<'yes' | 'no'>('yes')
  const [form, setForm] = useState<ClarifyForm>(() => initialForm(item.title))
  const [fieldError, setFieldError] = useState<{ field: ClarifyField; message: string } | null>(null)

  const set = <K extends keyof ClarifyForm>(key: K, value: ClarifyForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    setFieldError(null)
  }
  const errorFor = (f: ClarifyField) => (fieldError?.field === f ? fieldError.message : undefined)

  const quick = (outcome: Quick) => props.onClarify(quickInput(item.id, outcome))
  const primaryAction = outcomeOf(form)
  const itemKind = t(`inbox.types.${item.kind}`)
  const kindLabel = item.kind === 'file' && item.fileSize != null
    ? `${itemKind} · ${formatBytes(item.fileSize)}`
    : item.kind === 'voice' && item.durationMs != null
      ? `${itemKind} · ${Math.floor(Math.round(item.durationMs / 1000) / 60)}:${String(Math.round(item.durationMs / 1000) % 60).padStart(2, '0')}`
      : itemKind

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
    <aside aria-label={t("inbox.clarify.panelLabel")} className="flex w-[400px] flex-none flex-col gap-[18px] border-s border-border bg-card p-6">
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-0.5">
          <h2 className="m-0 text-base font-semibold">{t("inbox.clarify.title")}</h2>
          <span className="text-xs text-muted-foreground">{t("inbox.clarify.description")}</span>
        </div>
        <button
          type="button"
          aria-label={t("inbox.clarify.hide")}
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
          {item.kind !== 'text' && <span className="text-xs text-muted-foreground">{kindLabel}</span>}
        </div>

        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[13px] font-medium">{t("inbox.clarify.actionableQuestion")}</span>
            <Segmented
              label={t("inbox.clarify.actionable")}
              value={actionable}
              onChange={setActionable}
              options={[
                { value: 'yes', label: t("inbox.clarify.yes") },
                { value: 'no', label: t("inbox.clarify.no") },
              ]}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={outlineButton} disabled={props.busy} onClick={() => quick('done')}>
              {t("inbox.clarify.doNow")}
            </button>
            <button type="button" className={outlineButton} disabled={props.busy} onClick={() => quick('maybe_one_day')}>
              {t("inbox.clarify.maybeOneDay")}
            </button>
            <button type="button" className={outlineButton} disabled={props.busy} onClick={() => quick('reference')}>
              {t("inbox.clarify.reference")}
            </button>
            <button type="button" className={outlineButton} disabled={props.busy} onClick={props.onTrash}>
              {t("inbox.trash")}
            </button>
          </div>
        </div>

        {actionable === 'yes' && (
          <>
            <Field id="clarify-text" label={t("inbox.clarify.nextActionContext")} error={errorFor('actionText')}>
              <textarea
                id="clarify-text"
                rows={2}
                value={form.actionText}
                onChange={(e) => set('actionText', e.target.value)}
                onKeyDown={onTextKey}
                maxLength={1000}
                aria-invalid={!!errorFor('actionText')}
                aria-describedby={errorFor('actionText') ? 'clarify-text-error' : undefined}
                placeholder={t("inbox.clarify.nextActionPlaceholder")}
                className={cn(inputClass, 'resize-none py-3')}
              />
            </Field>

            <button
              type="button"
              aria-pressed={form.isProject}
              onClick={() => set('isProject', !form.isProject)}
              className={cn(outlineButton, 'self-start', form.isProject && 'border-foreground font-semibold')}
            >
              {t("inbox.clarify.makeProject")}
            </button>

            {!form.isProject && (
              <>
                <div className="flex flex-col gap-2">
                  <span className="text-xs text-muted-foreground">{t("inbox.clarify.eisenhower")}</span>
                  <div role="group" aria-label={t("inbox.clarify.importanceUrgency")} className="flex gap-2">
                    <button type="button" aria-pressed={form.important} className={toggle(form.important, 'flex-1')} onClick={() => set('important', !form.important)}>
                      {t("inbox.clarify.important")}
                    </button>
                    <button type="button" aria-pressed={form.urgent} className={toggle(form.urgent, 'flex-1')} onClick={() => set('urgent', !form.urgent)}>
                      {t("inbox.clarify.urgent")}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-3">
                  <SectionLabel>{t("inbox.clarify.organize")}</SectionLabel>
                  <div className="grid grid-cols-2 gap-3">
                    <Field id="clarify-project" label={t("inbox.clarify.project")}>
                      <SelectField
                        id="clarify-project"
                        value={form.projectId}
                        placeholder={t("inbox.clarify.noProject")}
                        onValueChange={(value) => set('projectId', value)}
                        options={props.projects.map((p) => ({ value: p.id, label: p.name }))}
                      />
                    </Field>
                    <Field id="clarify-estimate" label={t("inbox.clarify.estimate")} error={errorFor('estimateMin')}>
                      <input id="clarify-estimate" type="text" inputMode="text" placeholder={t("inbox.clarify.estimatePlaceholder")} value={form.estimate} onChange={(e) => set('estimate', e.target.value)} aria-invalid={!!errorFor('estimateMin')} className={inputClass} />
                    </Field>
                    <Field id="clarify-due" label={t("inbox.clarify.due")} error={errorFor('dueDate')}>
                      <input id="clarify-due" type="text" placeholder={t("inbox.clarify.duePlaceholder")} value={form.due} onChange={(e) => set('due', e.target.value)} aria-invalid={!!errorFor('dueDate')} className={inputClass} />
                    </Field>
                    <Field id="clarify-who" label={t("inbox.clarify.waitingFor")} error={errorFor('waitingFor')}>
                      <input id="clarify-who" type="text" placeholder={t("inbox.clarify.person")} value={form.waitingFor} onChange={(e) => set('waitingFor', e.target.value)} maxLength={200} aria-invalid={!!errorFor('waitingFor')} className={inputClass} />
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
              {t(`inbox.clarify.primaryAction.${primaryAction === 'waiting_for' ? 'waiting' : primaryAction === 'next_action' ? 'nextAction' : 'project'}`)}
            </button>
          )}
          <button type="button" disabled={props.busy} onClick={props.onTrash} className="min-h-12 cursor-pointer border-0 bg-transparent px-4 text-[15px] text-muted-foreground">
            {t("inbox.trash")}
          </button>
          <button type="button" onClick={props.onSkip} className="min-h-12 cursor-pointer border-0 bg-transparent px-4 text-[15px] text-muted-foreground">
            {t("inbox.clarify.skip")}
          </button>
        </div>
      </form>
    </aside>
  )
}