import type { LucideIcon } from 'lucide-react'
import { MoreHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export interface RowAction {
  label: string
  icon?: LucideIcon
  onSelect: () => void
  destructive?: boolean
  disabled?: boolean
  /** Motivo exibido como dica quando desabilitada. */
  disabledReason?: string
}

interface RowActionsProps {
  /** Nome acessível do botão ⋯ (ex.: "Ações de Ana"). */
  label: string
  actions: RowAction[]
}

/** Menu ⋯ de ações por linha; ações destrutivas ficam ao final, separadas. */
export function RowActions({ label, actions }: RowActionsProps) {
  const normal = actions.filter((a) => !a.destructive)
  const destructive = actions.filter((a) => a.destructive)
  const item = (a: RowAction) => (
    <DropdownMenuItem
      key={a.label}
      disabled={a.disabled}
      variant={a.destructive ? 'destructive' : 'default'}
      title={a.disabled ? a.disabledReason : undefined}
      onSelect={a.onSelect}
    >
      {a.icon && <a.icon />}
      {a.label}
    </DropdownMenuItem>
  )
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} className="text-muted-foreground size-8">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {normal.map(item)}
        {normal.length > 0 && destructive.length > 0 && <DropdownMenuSeparator />}
        {destructive.map(item)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
