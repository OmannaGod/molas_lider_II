import {
  type DocTipo,
  type Documento,
  type ListDocumentosQuery,
  type UpdateDocumentoInput,
  docTipoListResponseSchema,
  docTipoSchema,
  documentoCreatedResponseSchema,
  documentoListResponseSchema,
  documentoSchema,
} from '@molas/shared'
import { keepPreviousData, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { env } from '@/lib/env'

/** Dono dos documentos: a rota da API e a chave de permissão têm o mesmo nome. */
export type DocEscopoPath = 'colaboradores' | 'clientes'

export const documentosKeys = {
  all: (escopo: DocEscopoPath) => ['documentos', escopo] as const,
  tipos: (escopo: DocEscopoPath) => ['documentos', escopo, 'tipos'] as const,
  list: (escopo: DocEscopoPath, donoId: string, query: ListDocumentosQuery) => ['documentos', escopo, 'list', donoId, query] as const,
}

/** GET /api/<escopo>/doc-tipos (ordem nome, com a contagem de documentos). */
export const docTiposQuery = (escopo: DocEscopoPath) =>
  queryOptions({
    queryKey: documentosKeys.tipos(escopo),
    queryFn: async () => docTipoListResponseSchema.parse((await api.get(`/api/${escopo}/doc-tipos`)).data).data,
  })

/** GET /api/<escopo>/:id/documentos (ano/mês, tipo, paginado; data desc). */
export const documentosQuery = (escopo: DocEscopoPath, donoId: string, query: ListDocumentosQuery) =>
  queryOptions({
    queryKey: documentosKeys.list(escopo, donoId, query),
    queryFn: async () => documentoListResponseSchema.parse((await api.get(`/api/${escopo}/${donoId}/documentos`, { params: query })).data),
    placeholderData: keepPreviousData,
  })

/** Link do arquivo (o cookie de sessão vai junto); `inline` abre no navegador (PDF/imagem). */
export function documentoUrl(escopo: DocEscopoPath, donoId: string, docId: string, inline = false): string {
  return `${env.apiUrl}/api/${escopo}/${donoId}/documentos/${docId}/download${inline ? '?inline=true' : ''}`
}

export interface UploadDocumentosInput {
  tipoId: string
  /** AAAA-MM-DD */
  data: string
  observacao: string | null
  /** Só documentos de cliente: OS vinculada. */
  osNumero?: number | null
  files: File[]
}

/** POST multipart: campos antes dos arquivos (exigência da API); cada arquivo vira um documento. */
export async function uploadDocumentos(
  escopo: DocEscopoPath,
  donoId: string,
  input: UploadDocumentosInput,
  onProgress?: (percent: number) => void,
): Promise<Documento[]> {
  const body = new FormData()
  body.append('tipoId', input.tipoId)
  body.append('data', input.data)
  if (input.observacao) body.append('observacao', input.observacao)
  if (input.osNumero) body.append('osNumero', String(input.osNumero))
  for (const file of input.files) body.append('files', file)
  const { data } = await api.post(`/api/${escopo}/${donoId}/documentos`, body, {
    onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)),
  })
  return documentoCreatedResponseSchema.parse(data).data
}

export function useDocTipoMutations(escopo: DocEscopoPath) {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: documentosKeys.all(escopo) })
  const create = useMutation({
    mutationFn: async (nome: string): Promise<DocTipo> => docTipoSchema.parse((await api.post(`/api/${escopo}/doc-tipos`, { nome })).data),
    onSuccess: invalidate,
  })
  const rename = useMutation({
    mutationFn: async ({ id, nome }: { id: string; nome: string }): Promise<DocTipo> =>
      docTipoSchema.parse((await api.patch(`/api/${escopo}/doc-tipos/${id}`, { nome })).data),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/${escopo}/doc-tipos/${id}`)
    },
    onSuccess: invalidate,
  })
  return { create, rename, remove }
}

export function useDocumentoMutations(escopo: DocEscopoPath, donoId: string) {
  const queryClient = useQueryClient()
  const invalidate = () => queryClient.invalidateQueries({ queryKey: documentosKeys.all(escopo) })
  const upload = useMutation({
    mutationFn: ({ input, onProgress }: { input: UploadDocumentosInput; onProgress?: (p: number) => void }) =>
      uploadDocumentos(escopo, donoId, input, onProgress),
    onSuccess: invalidate,
  })
  const update = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateDocumentoInput }): Promise<Documento> =>
      documentoSchema.parse((await api.patch(`/api/${escopo}/${donoId}/documentos/${id}`, input)).data),
    onSuccess: invalidate,
  })
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/api/${escopo}/${donoId}/documentos/${id}`)
    },
    onSuccess: invalidate,
  })
  return { upload, update, remove }
}
