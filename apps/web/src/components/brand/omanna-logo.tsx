import { cn } from '@/lib/utils'

/** Gota do omanna (marca do software), mesmo desenho de src/assets/omanna_icon.svg; cor por currentColor. */
export function OmannaIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 240" fill="currentColor" aria-hidden="true" className={cn('shrink-0', className)}>
      <path d="M120 56 C 150 94, 168 126, 168 152 a 48 48 0 1 1 -96 0 C 72 126, 90 94, 120 56 Z" />
    </svg>
  )
}

/** Logo do software no login: gota + "omanna" + "provisão de software" (branca no painel escuro, verde no mobile). */
export function OmannaLogo({ white = false }: { white?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <OmannaIcon className={cn('size-9', white ? 'text-white' : 'text-primary')} />
      <div>
        <span
          className={cn('font-display block text-xl leading-none font-bold tracking-tight', white ? 'text-white' : 'text-neutral-800')}
          style={{ letterSpacing: '-0.02em' }}
        >
          omanna
        </span>
        <span className={cn('mt-0.5 block text-[10px] tracking-widest uppercase', white ? 'text-brand-300' : 'text-brand-500')}>
          provisão de software
        </span>
      </div>
    </div>
  )
}
