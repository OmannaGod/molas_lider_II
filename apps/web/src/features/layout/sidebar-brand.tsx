import { OmannaIcon } from '@/components/brand/omanna-logo'
import { EMPRESA } from '@/config/empresa'
import { cn } from '@/lib/utils'

/** Logo do menu e da topbar mobile: gota do omanna + nome da empresa ("Molas" verde, "Líder" cinza). */
export function SidebarBrand({ className }: { className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)}>
      <OmannaIcon className="text-primary size-7" />
      <span className="font-display text-primary truncate text-[15px] font-semibold tracking-tight">
        {EMPRESA.logoTexto.destaque}
        <span className="text-neutral-700">{EMPRESA.logoTexto.resto}</span>
      </span>
    </span>
  )
}
