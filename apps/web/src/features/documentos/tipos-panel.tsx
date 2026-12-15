import type { DocTipo } from '@molas/shared'
import { Check, FolderPlus, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { getErrorMessage } from '@/lib/api'
import { cn } from '@/lib/utils'
import { type DocEscopoPath, useDocTipoMutations } from './documentos-api'

interface TiposPanelProps {
  escopo: DocEscopoPath
  tipos: DocTipo[] | undefined
  isLoading: boolean
  selectedId: string | null
  onSelect: (id: string | null) => void
  canEdit: boolean
  canDelete: boolean
  /** Ex.: "colaboradores" — "Os tipos valem para todos os colaboradores." */
  donos: string
}

const iconButton = 'text-muted-foreground hover:text-foreground hover:bg-accent inline-flex size-8 shrink-0 items-center justify-center rounded-md disabled:opacity-50'

/** Lista de tipos de documento (compartilhados no escopo): criar, renomear, excluir e escolher. */
export function TiposPanel({ escopo, tipos, isLoading, selectedId, onSelect, canEdit, canDelete, donos }: TiposPanelProps) {
  const { create, rename, remove } = useDocTipoMutations(escopo)
  const [novo, setNovo] = useState('')

  const criar = async (e: FormEvent) => {
    e.preventDefault()
    const nome = novo.trim()
    if (!nome) return
    try {
      const tipo = await create.mutateAsync(nome)
      setNovo('')
      onSelect(tipo.id)
      toast.success('Tipo criado.')
    } catch (err) {
      toast.error(getErrorMessage(err))
    }
  }

  return (
    <div className="grid min-h-0 content-start gap-3">
      {canEdit && (
        <div className="grid gap-1.5">
          <form onSubmit={(e) => void criar(e)} className="flex gap-2">
            <Input
              value={novo}
              onChange={(e) => setNovo(e.target.value)}
              placeholder="Novo tipo (ex.: Atestados)"
              aria-label="Novo tipo de documento"
              maxLength={80}
              disabled={create.isPending}
            />
            <Button type="submit" size="icon" aria-label="Criar tipo" title="Criar tipo" disabled={!novo.trim() || create.isPending}>
              {create.isPending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
            </Button>
          </form>
          <p className="text-muted-foreground text-xs">Os tipos valem para todos os {donos}.</p>
        </div>
      )}

      {isLoading ? (
        <ul aria-label="Carregando tipos" aria-busy="true" className="grid gap-1">
          {[0, 1, 2].map((i) => (
            <li key={i}>
              <Skeleton className="h-9 w-full" />
            </li>
          ))}
        </ul>
      ) : !tipos?.length ? (
        <div className="text-muted-foreground grid justify-items-center gap-2 py-6 text-center text-sm">
          <FolderPlus className="size-6" aria-hidden="true" />
          Nenhum tipo criado.
        </div>
      ) : (
        <ul aria-label="Tipos de documento" className="grid gap-1">
          {tipos.map((t) => (
            <TipoItem
              key={t.id}
              tipo={t}
              active={t.id === selectedId}
              onSelect={() => onSelect(t.id)}
              onRename={
                canEdit
                  ? async (nome) => {
                      await rename.mutateAsync({ id: t.id, nome })
                      toast.success('Tipo renomeado.')
                    }
                  : undefined
              }
              onRemove={
                canDelete
                  ? async () => {
                      try {
                        await remove.mutateAsync(t.id)
                        if (t.id === selectedId) onSelect(null)
                        toast.success('Tipo excluído.')
                      } catch (err) {
                        toast.error(getErrorMessage(err))
                      }
                    }
                  : undefined
              }
            />
          ))}
        </ul>
      )}
    </div>
  )
}

function TipoItem({
  tipo,
  active,
  onSelect,
  onRename,
  onRemove,
}: {
  tipo: DocTipo
  active: boolean
  onSelect: () => void
  onRename?: (nome: string) => Promise<void>
  onRemove?: () => Promise<void>
}) {
  const [mode, setMode] = useState<'view' | 'rename' | 'confirm'>('view')
  const [nome, setNome] = useState(tipo.nome)
  const [busy, setBusy] = useState(false)

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    const value = nome.trim()
    if (!value || value === tipo.nome) return setMode('view')
    setBusy(true)
    try {
      await onRename?.(value)
      setMode('view')
    } catch (err) {
      toast.error(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const excluir = async () => {
    setBusy(true)
    try {
      await onRemove?.()
    } finally {
      setBusy(false)
      setMode('view')
    }
  }

  if (mode === 'rename') {
    return (
      <li>
        <form onSubmit={(e) => void salvar(e)} className="flex items-center gap-1">
          <Input value={nome} onChange={(e) => setNome(e.target.value)} aria-label={`Novo nome de ${tipo.nome}`} maxLength={80} autoFocus disabled={busy} className="h-9" />
          <button type="submit" aria-label="Salvar nome" title="Salvar" disabled={busy} className={cn(iconButton, 'text-primary')}>
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Check className="size-4" />}
          </button>
          <button type="button" aria-label="Cancelar" title="Cancelar" onClick={() => setMode('view')} className={iconButton}>
            <X className="size-4" />
          </button>
        </form>
      </li>
    )
  }

  return (
    <li className={cn('group flex items-center gap-1 rounded-md', active ? 'bg-sidebar-accent text-sidebar-accent-foreground' : 'hover:bg-accent')}>
      <button
        type="button"
        onClick={onSelect}
        aria-current={active ? 'true' : undefined}
        className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-md px-2.5 text-left text-sm font-medium outline-none focus-visible:ring-2"
      >
        <span className="truncate">{tipo.nome}</span>
        <Badge variant="secondary" className="ml-auto tabular-nums">
          {tipo.documentosCount}
        </Badge>
      </button>
      {mode === 'confirm' ? (
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => void excluir()}
            disabled={busy}
            aria-label={`Confirmar exclusão de ${tipo.nome}`}
            className="text-destructive hover:bg-destructive/10 rounded-md px-2 py-1 text-xs font-semibold"
          >
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : 'Excluir'}
          </button>
          <button type="button" onClick={() => setMode('view')} aria-label="Cancelar exclusão" className={iconButton}>
            <X className="size-4" />
          </button>
        </div>
      ) : (
        (onRename || onRemove) && (
          <div className="flex items-center md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
            {onRename && (
              <button
                type="button"
                aria-label={`Renomear ${tipo.nome}`}
                title="Renomear"
                onClick={() => {
                  setNome(tipo.nome)
                  setMode('rename')
                }}
                className={iconButton}
              >
                <Pencil className="size-3.5" />
              </button>
            )}
            {onRemove && (
              <button type="button" aria-label={`Excluir ${tipo.nome}`} title="Excluir" onClick={() => setMode('confirm')} className={cn(iconButton, 'hover:text-destructive')}>
                <Trash2 className="size-3.5" />
              </button>
            )}
          </div>
        )
      )}
    </li>
  )
}
