import { cn } from '@/lib/utils'

/** No mobile (< md) o dialog vira bottom sheet: encostado embaixo, corpo rola, rodapé fixo. */
export const MOBILE_SHEET = cn(
  'max-md:top-auto max-md:bottom-0 max-md:left-0 max-md:translate-x-0 max-md:translate-y-0 max-md:max-w-none!',
  'max-md:flex max-md:max-h-[92dvh] max-md:flex-col max-md:gap-0 max-md:p-0',
  'max-md:rounded-t-2xl max-md:rounded-b-none max-md:border-x-0 max-md:border-b-0',
  'max-md:data-[state=open]:slide-in-from-bottom-10 max-md:data-[state=open]:zoom-in-100',
)

/** Bloco de endereço dos cadastros: empilhado no mobile; no desktop, CEP|Rua, Número|Bairro, Cidade|UF. */
export const ADDRESS_GRID = {
  grid: 'grid gap-5 sm:grid-cols-6',
  narrow: 'sm:col-span-2',
  wide: 'sm:col-span-4',
  full: 'sm:col-span-6',
} as const
