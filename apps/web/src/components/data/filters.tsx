import { ChevronsUpDown, Search, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { OptionList } from '@/components/form/option-list'
import { triggerClassName } from '@/components/form/styles'
import type { Option } from '@/components/form'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { cn } from '@/lib/utils'

interface SearchInputProps {
  /** Valor atual (da URL). */
  value: string
  /** Chamado com o texto aparado após o debounce. */
  onSearch: (value: string) => void
  placeholder: string
  delay?: number
  className?: string
}

/** Campo de busca com debounce e botão limpar. */
export function SearchInput({ value, onSearch, placeholder, delay = 350, className }: SearchInputProps) {
  const [text, setText] = useState(value)
  const [prevValue, setPrevValue] = useState(value)
  const debounced = useDebouncedValue(text, delay)

  // Valor mudou por fora (ex.: voltar no navegador): reflete no campo.
  if (value !== prevValue) {
    setPrevValue(value)
    if (text.trim() !== value) setText(value)
  }

  useEffect(() => {
    const next = debounced.trim()
    if (next !== value) onSearch(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage ao texto digitado
  }, [debounced])

  return (
    <div className={cn('relative', className)}>
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" aria-hidden="true" />
      <Input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="pr-9 pl-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {text && (
        <button
          type="button"
          aria-label="Limpar busca"
          onClick={() => setText('')}
          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  )
}

interface FilterSelectProps {
  label: string
  /** Texto da opção "sem filtro". */
  allLabel: string
  options: Option[]
  value: string | undefined
  onChange: (value: string | undefined) => void
  className?: string
}

const ALL = '__all__'

/** Select de filtro (fora de formulário), com opção "todos". */
export function FilterSelect({ label, allLabel, options, value, onChange, className }: FilterSelectProps) {
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.value === value)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" role="combobox" aria-expanded={open} aria-label={label} className={cn(triggerClassName, className)}>
          <span className={cn('flex-1 truncate', !selected && 'text-muted-foreground')}>{selected?.label ?? allLabel}</span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-48 p-0" align="start">
        <OptionList
          options={[{ value: ALL, label: allLabel }, ...options]}
          searchable={options.length > 7}
          isSelected={(v) => (v === ALL ? !value : v === value)}
          onSelect={(v) => {
            onChange(v === ALL ? undefined : v)
            setOpen(false)
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
