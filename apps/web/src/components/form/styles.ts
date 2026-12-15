import { cn } from '@/lib/utils'

/** Classe visual compartilhada pelos gatilhos de Select/MultiSelect (aparência de input). */
export const triggerClassName = cn(
  'border-input dark:bg-input/30 flex min-h-9 w-full items-center gap-2 rounded-md border bg-transparent px-3 py-1.5 text-left text-base shadow-xs md:text-sm transition-[color,box-shadow] outline-none',
  'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]',
  'aria-invalid:border-destructive aria-invalid:ring-destructive/20',
  'disabled:cursor-not-allowed disabled:opacity-50',
)
