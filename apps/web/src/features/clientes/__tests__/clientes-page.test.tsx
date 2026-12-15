import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { ClienteSearch } from '@/features/clientes/cliente-search'
import { ClientesPage } from '@/features/clientes/clientes-page'
import { api } from '@/lib/api'
import { cliente, me } from './fixtures'

function setup(permissions: string[], search: ClienteSearch = {}) {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
    if (url.endsWith('/veiculos') || url.endsWith('/doc-tipos')) return { data: { data: [] } }
    return {
      data: {
        data: [
          cliente(),
          cliente({ id: 'c2', nome: 'Ana Souza', tipo: 'FISICA', razaoSocial: null, documento: '52998224725', telefone: null, cidade: null, uf: null, veiculosCount: 0 }),
        ],
        meta: { page: 1, pageSize: 15, total: 2, totalPages: 1 },
      },
    }
  })
  const onSearchChange = vi.fn<(p: Partial<ClienteSearch>) => void>()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['me'], me(permissions))
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <ClientesPage search={search} onSearchChange={onSearchChange} />
      </TooltipProvider>
    </QueryClientProvider>,
  )
  return { get, onSearchChange, user: userEvent.setup() }
}

afterEach(() => vi.restoreAllMocks())

const ALL = ['clientes.ver', 'clientes.criar', 'clientes.editar', 'clientes.excluir']

describe('ClientesPage', () => {
  it('lista com documento conforme o tipo, telefone, cidade/UF e veículos; filtros vão para a API', async () => {
    const { get } = setup(ALL, { search: 'abc', tipo: 'JURIDICA', cidade: 'Jacareí', page: 2 })
    const row = (await screen.findByText('Transportes Silva')).closest('tr')!
    expect(within(row).getByText('Jurídica')).toBeInTheDocument()
    expect(within(row).getByText('11.222.333/0001-81')).toBeInTheDocument()
    expect(within(row).getByText('Silva Transportes LTDA')).toBeInTheDocument()
    expect(within(row).getByText('(12) 99876-5432')).toBeInTheDocument()
    expect(within(row).getByText('Jacareí/SP')).toBeInTheDocument()
    expect(within(row).getByText('2')).toBeInTheDocument()
    const pf = screen.getByText('Ana Souza').closest('tr')!
    expect(within(pf).getByText('Física')).toBeInTheDocument()
    expect(within(pf).getByText('529.982.247-25')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/clientes', { params: { page: 2, pageSize: 15, search: 'abc', tipo: 'JURIDICA', cidade: 'Jacareí' } })
    expect(screen.getByRole('button', { name: 'Novo cliente' })).toBeInTheDocument()
    expect(screen.getByText('Tipo: Jurídica')).toBeInTheDocument()
    expect(screen.getByText('Cidade: Jacareí')).toBeInTheDocument()
  })

  it('todas as permissões: Veículos, Documentos, Editar e Excluir nas ações', async () => {
    const { user } = setup(ALL)
    await screen.findByText('Transportes Silva')
    await user.click(screen.getAllByRole('button', { name: 'Ações de Transportes Silva' })[0])
    expect(screen.getByRole('menuitem', { name: 'Veículos' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Documentos' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Editar' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Excluir' })).toBeInTheDocument()
  })

  it('só visualização: sem Novo; ações só com Veículos (somente leitura)', async () => {
    const { user, get } = setup(['clientes.ver'])
    await screen.findByText('Transportes Silva')
    expect(screen.queryByRole('button', { name: 'Novo cliente' })).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Ações de Transportes Silva' })[0])
    expect(screen.queryByRole('menuitem', { name: 'Editar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Excluir' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Veículos' }))
    expect(await screen.findByRole('dialog', { name: 'Veículos — Transportes Silva' })).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/clientes/c1/veiculos')
    expect(await screen.findByText('Nenhum veículo cadastrado.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Adicionar veículo' })).not.toBeInTheDocument()
  })

  it('Documentos abre o dialog no escopo de clientes', async () => {
    const { user, get } = setup(ALL)
    await screen.findByText('Transportes Silva')
    await user.click(screen.getAllByRole('button', { name: 'Ações de Transportes Silva' })[0]!)
    await user.click(screen.getByRole('menuitem', { name: 'Documentos' }))
    expect(await screen.findByRole('dialog', { name: 'Documentos — Transportes Silva' })).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/clientes/doc-tipos')
  })

  it('remove filtro pelo chip', async () => {
    const { onSearchChange, user } = setup(['clientes.ver'], { tipo: 'FISICA' })
    await user.click(await screen.findByRole('button', { name: 'Remover filtro Tipo: Física' }))
    expect(onSearchChange).toHaveBeenCalledWith({ tipo: undefined, page: undefined })
  })
})
