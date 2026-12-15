import { TriangleAlert } from 'lucide-react'
import { PageHeader } from '@/components/data'

interface EmDesenvolvimentoProps {
  eyebrow?: string
  title: string
}

/** Tela provisória de um módulo ainda não construído (visual do postomolas). */
export function EmDesenvolvimento({ eyebrow, title }: EmDesenvolvimentoProps) {
  return (
    <section className="flex h-full min-h-0 flex-col gap-4">
      <PageHeader eyebrow={eyebrow} title={title} />
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10">
        <div className="relative select-none" aria-hidden="true">
          <p className="font-display text-[96px] leading-none font-bold text-neutral-100">WIP</p>
          <span className="absolute -top-2 -right-4 flex size-5">
            <span className="bg-accent-300 absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:animate-none" />
            <span className="bg-accent-300 relative inline-flex size-5 rounded-full" />
          </span>
        </div>
        <div className="mt-4 max-w-sm text-center">
          <h2 className="font-display text-xl font-semibold text-neutral-800">Em desenvolvimento</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-neutral-400">
            Esta página ainda está sendo construída. Em breve estará disponível para uso.
          </p>
        </div>
        <div className="border-accent-200 bg-accent-50 mt-6 flex items-center gap-2 rounded-xl border px-4 py-2.5">
          <TriangleAlert className="text-accent-500 size-4 shrink-0" aria-hidden="true" />
          <p className="text-accent-700 text-xs font-medium">Funcionalidade em construção</p>
        </div>
      </div>
    </section>
  )
}
