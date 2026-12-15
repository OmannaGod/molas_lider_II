import { Menu } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSidebar } from '@/components/ui/sidebar'
import { cn } from '@/lib/utils'

/** Botão hambúrguer: recolhe/expande a sidebar no desktop e abre/fecha o menu (Sheet) no mobile. */
export function SidebarToggle({ className }: { className?: string }) {
  const { toggleSidebar, open, openMobile, isMobile } = useSidebar()
  const isOpen = isMobile ? openMobile : open
  const label = isMobile ? (isOpen ? 'Fechar menu' : 'Abrir menu') : isOpen ? 'Recolher menu' : 'Expandir menu'
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleSidebar}
      aria-label={label}
      title={label}
      aria-expanded={isOpen}
      className={cn('text-muted-foreground hover:bg-muted hover:text-foreground size-8 shrink-0', className)}
    >
      <Menu />
    </Button>
  )
}
