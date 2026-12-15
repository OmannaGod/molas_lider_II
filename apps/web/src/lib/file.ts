/** Confere o arquivo contra regras de accept: MIME, curinga (image/*) ou extensão (.pdf). */
export function matchesAccept(file: { name: string; type: string }, accept: string[]): boolean {
  const name = file.name.toLowerCase()
  return accept.some((rule) => {
    const r = rule.trim().toLowerCase()
    if (r.startsWith('.')) return name.endsWith(r)
    if (r.endsWith('/*')) return file.type.toLowerCase().startsWith(r.slice(0, -1))
    return file.type.toLowerCase() === r
  })
}
