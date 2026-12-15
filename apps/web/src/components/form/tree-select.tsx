import { Check, ChevronsUpDown, X } from 'lucide-react'
import { useState } from 'react'
import type { FieldValues } from 'react-hook-form'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { PATH_SEPARATOR, type TreeNode, findPath } from '@/lib/tree'
import { cn } from '@/lib/utils'
import { FormField } from './form-field'
import { triggerClassName } from './styles'
import type { BaseFieldProps } from './types'

export interface TreeSelectProps<T extends FieldValues> extends BaseFieldProps<T> {
  /** Árvore de 2 níveis: categoria (título do grupo) > subcategorias (selecionáveis). */
  nodes: TreeNode[]
  placeholder?: string
  clearable?: boolean
  emptyText?: string
  /** Permite escolher a própria categoria (ex.: filtro que inclui todas as subcategorias). */
  selectableGroups?: boolean
  /** Texto do valor atual quando ele não está na lista (ex.: "Insumos › Antiga (inativa)"). */
  fallbackLabel?: string
}

/**
 * Select agrupado: cada categoria vira o título de um grupo e só as subcategorias são escolhidas
 * (categoria sem subcategorias não aparece). Valor exibido: "Categoria › Subcategoria".
 */
export function TreeSelect<T extends FieldValues>({
  nodes,
  placeholder = 'Selecione...',
  clearable,
  emptyText = 'Nada encontrado.',
  selectableGroups,
  fallbackLabel,
  ...fieldProps
}: TreeSelectProps<T>) {
  const [open, setOpen] = useState(false)
  const groups = nodes.filter((n) => n.children?.length)

  return (
    <FormField
      {...fieldProps}
      render={({ field, control }) => {
        const path = field.value ? findPath(nodes, field.value) : null
        const label = path ? path.join(PATH_SEPARATOR) : field.value && fallbackLabel ? fallbackLabel : null
        const showClear = clearable && !!label && !control.disabled
        const select = (id: string) => {
          field.onChange(id)
          setOpen(false)
        }
        const item = (node: TreeNode, parent?: TreeNode) => (
          <CommandItem
            key={node.id}
            value={node.id}
            keywords={[node.label, ...(parent ? [parent.label] : [])]}
            onSelect={() => select(node.id)}
            className={cn(parent && 'pl-4')}
          >
            <Check className={cn('size-4', field.value === node.id ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
            {node.label}
          </CommandItem>
        )
        return (
          <div className="relative">
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  role="combobox"
                  aria-expanded={open}
                  {...control}
                  ref={field.ref}
                  onBlur={field.onBlur}
                  className={cn(triggerClassName, showClear && 'pr-14')}
                >
                  <span className={cn('flex-1 truncate', !label && 'text-muted-foreground')}>{label ?? placeholder}</span>
                  <ChevronsUpDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) min-w-64 p-0" align="start">
                <Command>
                  <CommandInput placeholder="Buscar..." />
                  <CommandList className="scrollbar-none">
                    <CommandEmpty>{emptyText}</CommandEmpty>
                    {groups.map((parent) => (
                      <CommandGroup key={parent.id} heading={parent.label}>
                        {selectableGroups && (
                          <CommandItem
                            value={parent.id}
                            keywords={[parent.label]}
                            onSelect={() => select(parent.id)}
                            className="pl-4 font-medium"
                          >
                            <Check className={cn('size-4', field.value === parent.id ? 'opacity-100' : 'opacity-0')} aria-hidden="true" />
                            Todas de {parent.label}
                          </CommandItem>
                        )}
                        {parent.children!.map((child) => item(child, parent))}
                      </CommandGroup>
                    ))}
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {showClear && (
              <button
                type="button"
                aria-label="Limpar seleção"
                onClick={() => field.onChange('')}
                className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-8 flex items-center"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        )
      }}
    />
  )
}
