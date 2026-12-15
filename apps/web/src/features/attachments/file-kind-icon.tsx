import { FileImage, FileSpreadsheet, FileText } from 'lucide-react'
import { cn } from '@/lib/utils'

/** Ícone por tipo de arquivo (PDF vermelho, planilha verde, imagem âmbar). */
export function FileKindIcon({ name, className }: { name: string; className?: string }) {
  const Icon = /\.(png|jpe?g)$/i.test(name) ? FileImage : /\.xls[xm]$/i.test(name) ? FileSpreadsheet : FileText
  const color = /\.pdf$/i.test(name) ? 'text-danger' : /\.xls[xm]$/i.test(name) ? 'text-positive' : 'text-warning'
  return <Icon className={cn('size-5', color, className)} aria-hidden="true" />
}
