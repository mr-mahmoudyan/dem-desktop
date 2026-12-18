import { cn } from '@/lib/utils'

export function ToggleSwitch(props: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <input
      type="checkbox"
      role="switch"
      aria-label={props.label}
      checked={props.checked}
      onChange={(e) => props.onChange(e.target.checked)}
      className={cn(
        'relative m-0 h-6 w-11 flex-none cursor-pointer appearance-none rounded-full bg-border transition-colors checked:bg-foreground',
        'before:absolute before:start-0.5 before:top-0.5 before:size-5 before:rounded-full before:bg-background before:transition-transform before:content-[""] checked:before:translate-x-5 rtl:checked:before:-translate-x-5',
      )}
    />
  )
}
