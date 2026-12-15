import { Check } from 'lucide-react'
import type { ReactNode } from 'react'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { cn } from '@/lib/utils'
import type { Option } from './types'

interface OptionListProps {
  options: Option[]
  searchable?: boolean
  emptyText?: string
  isSelected: (value: string) => boolean
  isDisabled?: (option: Option) => boolean
  onSelect: (value: string) => void
  /** Itens fixos antes das opções (ex.: "Selecionar todos"). */
  header?: ReactNode
}

/** Lista de opções com busca opcional (cmdk), usada dentro de um Popover. */
export function OptionList({
  options,
  searchable,
  emptyText = 'Nenhuma opção encontrada.',
  isSelected,
  isDisabled,
  onSelect,
  header,
}: OptionListProps) {
  return (
    <Command>
      {searchable && <CommandInput placeholder="Buscar..." />}
      <CommandList>
        <CommandEmpty>{emptyText}</CommandEmpty>
        {header}
        <CommandGroup>
          {options.map((option) => {
            const selected = isSelected(option.value)
            return (
              <CommandItem
                key={option.value}
                value={option.value}
                keywords={[option.label]}
                disabled={option.disabled || isDisabled?.(option)}
                onSelect={() => onSelect(option.value)}
                aria-selected={selected}
              >
                <Check className={cn('size-4', selected ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
                {option.label}
              </CommandItem>
            )
          })}
        </CommandGroup>
      </CommandList>
    </Command>
  )
}
