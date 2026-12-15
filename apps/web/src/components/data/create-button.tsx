import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface CreateButtonProps {
  label: string
  onClick: () => void
}

/** Botão "Novo ..." do cabeçalho; no mobile vira um quadrado só com "+" (mesmo tamanho do filtro). */
export function CreateButton({ label, onClick }: CreateButtonProps) {
  return (
    <Button onClick={onClick} className="max-md:size-9 max-md:p-0">
      <Plus aria-hidden="true" />
      <span className="max-md:sr-only">{label}</span>
    </Button>
  )
}
