import { cn } from '@/lib/utils'

interface ChoiceTabsProps<T extends string> {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  /** "pill" (padrão, fundo cinza) ou "underline" (sublinhado da cor da marca). */
  variant?: 'pill' | 'underline'
}

/** Abas simples (role tablist) para alternar um filtro da tela. */
export function ChoiceTabs<T extends string>({ label, options, value, onChange, variant = 'pill' }: ChoiceTabsProps<T>) {
  if (variant === 'underline') {
    return (
      <div role="tablist" aria-label={label} className="flex items-center gap-1 border-b">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              '-mb-px h-10 rounded-t-lg border-b-2 px-4 text-sm font-medium transition-colors md:h-9',
              value === o.value ? 'border-primary text-primary bg-background' : 'text-muted-foreground hover:text-foreground border-transparent',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    )
  }
  return (
    <div role="tablist" aria-label={label} className="bg-muted inline-flex rounded-lg p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-md px-4 py-1.5 text-sm font-medium transition-colors',
            value === o.value ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
