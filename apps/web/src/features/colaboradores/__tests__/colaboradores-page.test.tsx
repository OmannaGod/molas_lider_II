import type { Colaborador, MeResponse } from '@molas/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { ColaboradorSearch } from '@/features/colaboradores/colaborador-search'
import { ColaboradoresPage } from '@/features/colaboradores/colaboradores-page'
import { api } from '@/lib/api'

vi.mock('sonner', () => ({ toast: { success: vi.fn<(m: string) => void>(), error: vi.fn<(m: string) => void>() } }))

const colaborador = (over: Partial<Colaborador> = {}): Colaborador => ({
  id: 'k1',
  nomeCompleto: 'João da Silva',
  cpf: '52998224725',
  rg: null,
  celular: '12981700249',
  email: 'joao@molas.com',
  cep: null,
  rua: null,
  numero: null,
  bairro: 'Vila Nair',
  dataNascimento: '1990-03-05',
  ativo: true,
  createdAt: '',
  updatedAt: '',
  ...over,
})

const me = (permissions: string[]): MeResponse => ({ user: { id: 'u', name: 'Ana', email: 'a@b.c' }, group: null, role: null, isAdmin: false, permissions })

function setup(permissions: string[], search: ColaboradorSearch = {}) {
  const get = vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
    if (url.endsWith('/doc-tipos')) return { data: { data: [] } }
    return {
      data: {
        data: [colaborador(), colaborador({ id: 'k2', nomeCompleto: 'Pedro Souza', cpf: null, celular: null, email: null, dataNascimento: null, bairro: null, ativo: false })],
        meta: { page: 1, pageSize: 15, total: 2, totalPages: 1 },
      },
    }
  })
  const onSearchChange = vi.fn<(p: Partial<ColaboradorSearch>) => void>()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['me'], me(permissions))
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <ColaboradoresPage search={search} onSearchChange={onSearchChange} />
      </TooltipProvider>
    </QueryClientProvider>,
  )
  return { get, onSearchChange, user: userEvent.setup() }
}

afterEach(() => vi.restoreAllMocks())

const ALL = ['colaboradores.ver', 'colaboradores.criar', 'colaboradores.editar', 'colaboradores.excluir']

describe('ColaboradoresPage', () => {
  it('lista com CPF, celular e nascimento formatados e status; filtros vão para a API', async () => {
    const { get } = setup(ALL, { search: 'joa', ativo: 'true', page: 2 })
    const row = (await screen.findByText('João da Silva')).closest('tr')!
    expect(within(row).getByText('529.982.247-25')).toBeInTheDocument()
    expect(within(row).getByText('(12) 98170-0249')).toBeInTheDocument()
    expect(within(row).getByText('05/03/1990')).toBeInTheDocument()
    expect(within(row).getByText('Ativo')).toBeInTheDocument()
    expect(within(screen.getByText('Pedro Souza').closest('tr')!).getByText('Inativo')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/colaboradores', { params: { page: 2, pageSize: 15, search: 'joa', ativo: 'true' } })
    expect(screen.getByRole('button', { name: 'Novo colaborador' })).toBeInTheDocument()
    expect(screen.getByText('Status: Ativos')).toBeInTheDocument()
  })

  it('inativar pelo menu de ações (sem exclusão)', async () => {
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: colaborador({ ativo: false }) })
    const { user } = setup(ALL)
    await screen.findByText('João da Silva')
    await user.click(screen.getAllByRole('button', { name: 'Ações de João da Silva' })[0]!)
    expect(screen.queryByRole('menuitem', { name: 'Excluir' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Inativar' }))
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/api/colaboradores/k1', { ativo: false }))
  })

  it('só visualização: sem Novo; ações só com Documentos', async () => {
    const { user, get } = setup(['colaboradores.ver'])
    await screen.findByText('João da Silva')
    expect(screen.queryByRole('button', { name: 'Novo colaborador' })).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Ações de João da Silva' })[0]!)
    expect(screen.queryByRole('menuitem', { name: 'Editar' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Documentos' }))
    expect(await screen.findByRole('dialog', { name: 'Documentos — João da Silva' })).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/colaboradores/doc-tipos')
    expect(screen.queryByRole('textbox', { name: 'Novo tipo de documento' })).not.toBeInTheDocument()
  })
})
