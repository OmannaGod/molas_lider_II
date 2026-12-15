import type { Documento } from '@molas/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { DocumentosDialog } from '@/features/documentos/documentos-dialog'
import { HttpError, api } from '@/lib/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn<(m: string) => void>(), error: vi.fn<(m: string) => void>() } }))

const doc = (over: Partial<Documento> = {}): Documento => ({
  id: 'd1',
  tipo: { id: 't1', nome: 'CNH' },
  data: '2026-12-10',
  observacao: 'Renovada',
  osNumero: null,
  osCodigo: null,
  fileName: 'cnh.pdf',
  mimeType: 'application/pdf',
  size: 2048,
  createdAt: '',
  createdBy: { id: 'u', name: 'Ana' },
  ...over,
})

const TIPOS = { data: [{ id: 't1', nome: 'CNH', documentosCount: 1 }, { id: 't2', nome: 'Atestados', documentosCount: 0 }] }

function setup({ canEdit = true, canDelete = true, osNumero, osCodigo }: { canEdit?: boolean; canDelete?: boolean; osNumero?: number; osCodigo?: string } = {}) {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
    if (url.endsWith('/doc-tipos')) return { data: TIPOS }
    if (url === '/api/lookup/clientes/c1/ordens-servico') return { data: { data: [{ numero: 7, codigo: '2026-0007', tipo: 'SERVICO', data: '2026-12-10', placa: 'ABC1D23', modelo: null }] } }
    return { data: { data: [osNumero ? doc({ osNumero, osCodigo: osCodigo ?? null }) : doc()], meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 }, porTipo: [] } }
  })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <DocumentosDialog open onOpenChange={() => {}} escopo="clientes" dono={{ id: 'c1', nome: 'Transportes Silva' }} canEdit={canEdit} canDelete={canDelete} osNumero={osNumero} osCodigo={osCodigo} />
      </TooltipProvider>
    </QueryClientProvider>,
  )
  return { get, user: userEvent.setup() }
}

afterEach(() => vi.clearAllMocks())
afterEach(() => vi.restoreAllMocks())

describe('DocumentosDialog', () => {
  it('lista os tipos com contagem; escolher um tipo carrega os documentos dele', async () => {
    const { get, user } = setup()
    const tipos = await screen.findByRole('list', { name: 'Tipos de documento' })
    expect(within(tipos).getByText('CNH')).toBeInTheDocument()
    expect(screen.getByText('Crie ou selecione um tipo.')).toBeInTheDocument()
    await user.click(within(tipos).getByRole('button', { name: /^CNH/ }))
    const docs = await screen.findByRole('list', { name: 'Documentos' })
    expect(within(docs).getByText('cnh.pdf')).toBeInTheDocument()
    expect(within(docs).getByText('10/12/2026 · OS — · 2 KB · Ana')).toBeInTheDocument()
    expect(within(docs).getByText('Renovada')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/clientes/c1/documentos', { params: { tipoId: 't1', ano: undefined, mes: undefined, page: 1, pageSize: 10 } })
    expect(within(docs).getByRole('link', { name: 'Visualizar cnh.pdf' })).toHaveAttribute('href', expect.stringMatching(/\/api\/clientes\/c1\/documentos\/d1\/download\?inline=true$/))
  })

  it('cria tipo; nome repetido mostra o erro da API', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce({ data: { id: 't3', nome: 'Contratos', documentosCount: 0 } })
      .mockRejectedValueOnce(new HttpError({ status: 409, code: 'DOC_TIPO_EXISTS', message: 'Já existe um tipo com esse nome' }))
    const { user } = setup()
    await screen.findByRole('list', { name: 'Tipos de documento' })
    await user.type(screen.getByRole('textbox', { name: 'Novo tipo de documento' }), 'Contratos')
    await user.click(screen.getByRole('button', { name: 'Criar tipo' }))
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/clientes/doc-tipos', { nome: 'Contratos' }))
    expect(toast.success).toHaveBeenCalledWith('Tipo criado.')
    await user.type(screen.getByRole('textbox', { name: 'Novo tipo de documento' }), 'CNH')
    await user.click(screen.getByRole('button', { name: 'Criar tipo' }))
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Já existe um tipo com esse nome'))
  })

  it('envia registro: campos antes dos arquivos, no tipo escolhido', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: [doc({ id: 'd2', fileName: 'novo.pdf' })] } })
    const { user } = setup()
    await user.click(within(await screen.findByRole('list', { name: 'Tipos de documento' })).getByRole('button', { name: /^CNH/ }))
    await user.click(await screen.findByRole('button', { name: 'Novo registro' }))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Escolha ao menos um arquivo')).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Anexos'), new File(['x'], 'novo.pdf', { type: 'application/pdf' }))
    await user.type(screen.getByLabelText('Observação'), 'Frente e verso')
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(post).toHaveBeenCalled())
    const [url, body] = post.mock.calls[0]! as [string, FormData]
    expect(url).toBe('/api/clientes/c1/documentos')
    expect([...body.keys()]).toEqual(['tipoId', 'data', 'observacao', 'files'])
    expect(body.get('tipoId')).toBe('t1')
    expect(body.get('observacao')).toBe('Frente e verso')
    expect(toast.success).toHaveBeenCalledWith('Documento enviado.')
  })

  it('cliente: vincula a OS escolhida no envio e mostra a OS no registro', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: [doc({ id: 'd2', osNumero: 7, osCodigo: '2026-0007' })] } })
    const { user } = setup()
    await user.click(within(await screen.findByRole('list', { name: 'Tipos de documento' })).getByRole('button', { name: /^CNH/ }))
    await user.click(await screen.findByRole('button', { name: 'Novo registro' }))
    await user.click(screen.getByRole('combobox', { name: 'OS' }))
    await user.click(await screen.findByRole('option', { name: /OS #2026-0007/ }))
    expect(screen.getByRole('combobox', { name: 'OS' })).toHaveTextContent('OS #2026-0007')
    await user.upload(screen.getByLabelText('Anexos'), new File(['x'], 'novo.pdf', { type: 'application/pdf' }))
    await user.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(post).toHaveBeenCalled())
    const body = post.mock.calls[0]![1] as FormData
    expect([...body.keys()]).toEqual(['tipoId', 'data', 'osNumero', 'files'])
    expect(body.get('osNumero')).toBe('7')
  })

  it('campo OS busca no servidor pelo código (com hífen) ou placa, em maiúsculas', async () => {
    const { get, user } = setup()
    await user.click(within(await screen.findByRole('list', { name: 'Tipos de documento' })).getByRole('button', { name: /^CNH/ }))
    await user.click(await screen.findByRole('button', { name: 'Novo registro' }))
    await user.click(screen.getByRole('combobox', { name: 'OS' }))
    const input = await screen.findByPlaceholderText('Nº da OS (ex.: 2026-0005) ou placa...')
    await user.type(input, '2026-0012')
    await waitFor(() => expect(get).toHaveBeenCalledWith('/api/lookup/clientes/c1/ordens-servico', { params: { q: '2026-0012' } }))
    await user.clear(input)
    await user.type(input, 'abc1d')
    await waitFor(() => expect(get).toHaveBeenCalledWith('/api/lookup/clientes/c1/ordens-servico', { params: { q: 'ABC1D' } }))
  })

  it('aberto pela OS: lista só os documentos dela (dá para ver todos) e já vem com a OS no envio', async () => {
    const { get, user } = setup({ osNumero: 7, osCodigo: '2026-0007' })
    await user.click(within(await screen.findByRole('list', { name: 'Tipos de documento' })).getByRole('button', { name: /^CNH/ }))
    const docs = await screen.findByRole('list', { name: 'Documentos' })
    expect(within(docs).getByText('10/12/2026 · OS #2026-0007 · 2 KB · Ana')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/clientes/c1/documentos', { params: { tipoId: 't1', ano: undefined, mes: undefined, osNumero: 7, page: 1, pageSize: 10 } })
    await user.click(screen.getByRole('button', { name: 'Só da OS #2026-0007' }))
    expect(get).toHaveBeenCalledWith('/api/clientes/c1/documentos', { params: { tipoId: 't1', ano: undefined, mes: undefined, osNumero: undefined, page: 1, pageSize: 10 } })
    await user.click(screen.getByRole('button', { name: 'Novo registro' }))
    expect(screen.getByRole('combobox', { name: 'OS' })).toHaveTextContent('OS #2026-0007')
  })

  it('exclui documento com confirmação', async () => {
    const del = vi.spyOn(api, 'delete').mockResolvedValue({ data: null })
    const { user } = setup()
    await user.click(within(await screen.findByRole('list', { name: 'Tipos de documento' })).getByRole('button', { name: /^CNH/ }))
    await user.click(await screen.findByRole('button', { name: 'Excluir cnh.pdf' }))
    await user.click(screen.getByRole('button', { name: 'Confirmar exclusão' }))
    await waitFor(() => expect(del).toHaveBeenCalledWith('/api/clientes/c1/documentos/d1'))
  })

  it('somente leitura: sem criar tipo, enviar nem excluir', async () => {
    const { user } = setup({ canEdit: false, canDelete: false })
    await user.click(within(await screen.findByRole('list', { name: 'Tipos de documento' })).getByRole('button', { name: /^CNH/ }))
    await screen.findByText('cnh.pdf')
    expect(screen.queryByRole('textbox', { name: 'Novo tipo de documento' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Novo registro' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Excluir|Renomear/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Baixar cnh.pdf' })).toBeInTheDocument()
  })
})
