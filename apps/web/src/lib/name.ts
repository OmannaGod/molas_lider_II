const parts = (name: string) => name.trim().split(/\s+/).filter(Boolean)

/** Primeiro nome + último sobrenome ("Lucas Pereira da Silva" → "Lucas Silva"). */
export function shortName(name: string): string {
  const p = parts(name)
  return p.length <= 2 ? p.join(' ') : `${p[0]} ${p[p.length - 1]}`
}

/** Iniciais do primeiro e do último nome, para o avatar. */
export function initials(name: string): string {
  return parts(shortName(name))
    .map((p) => p[0]!.toUpperCase())
    .join('')
}
