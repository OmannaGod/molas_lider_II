import type { Fornecedor, MeResponse } from '@molas/shared'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TooltipProvider } from '@/components/ui/tooltip'
import type { FornecedorSearch } from '@/features/fornecedores/fornecedor-search'
import { FornecedoresPage } from '@/features/fornecedores/fornecedores-page'
import { api } from '@/lib/api'

const fornecedor = (over: Partial<Fornecedor> = {}): Fornecedor => ({
  id: 'f1',
  razaoSocial: 'Aço Forte LTDA',
  nomeFantasia: 'Aço Forte',
  cnpj: '11222333000181',
  telefone: '1233334444',
  email: null,
  responsavel: 'Carlos',
  cep: null,
  rua: null,
  numero: null,
  bairro: null,
  cidade: 'São José dos Campos',
  createdAt: '',
  updatedAt: '',
  ...over,
})

const me = (permissions: string[]): MeResponse => ({ user: { id: 'u', name: 'Ana', email: 'a@b.c' }, group: null, role: null, isAdmin: false, permissions })

function setup(permissions: string[], search: FornecedorSearch = {}) {
  const get = vi.spyOn(api, 'get').mockResolvedValue({
    data: {
      data: [fornecedor(), fornecedor({ id: 'f2', razaoSocial: 'Molas Brasil', nomeFantasia: null, cnpj: null, responsavel: null, cidade: null })],
      meta: { page: 1, pageSize: 15, total: 2, totalPages: 1 },
    },
  })
  const onSearchChange = vi.fn<(p: Partial<FornecedorSearch>) => void>()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['me'], me(permissions))
  render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <FornecedoresPage search={search} onSearchChange={onSearchChange} />
      </TooltipProvider>
    </QueryClientProvider>,
  )
  return { get, onSearchChange, user: userEvent.setup() }
}

afterEach(() => vi.restoreAllMocks())

describe('FornecedoresPage', () => {
  it('lista com CNPJ e telefone formatados, responsável e cidade; filtros vão para a API', async () => {
    const { get } = setup(['fornecedores.ver', 'fornecedores.criar', 'fornecedores.editar', 'fornecedores.excluir'], { search: 'aco', cidade: 'São José', page: 2 })
    const row = (await screen.findByText('Aço Forte LTDA')).closest('tr')!
    expect(within(row).getByText('11.222.333/0001-81')).toBeInTheDocument()
    expect(within(row).getByText('(12) 3333-4444')).toBeInTheDocument()
    expect(within(row).getByText('Carlos')).toBeInTheDocument()
    expect(within(row).getByText('São José dos Campos')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/fornecedores', { params: { page: 2, pageSize: 15, search: 'aco', cidade: 'São José' } })
    expect(screen.getByRole('button', { name: 'Novo fornecedor' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Ações de Aço Forte LTDA' }).length).toBeGreaterThan(0)
  })

  it('só visualização: sem Novo nem ações', async () => {
    setup(['fornecedores.ver'])
    await screen.findByText('Aço Forte LTDA')
    expect(screen.queryByRole('button', { name: 'Novo fornecedor' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Ações de/ })).not.toBeInTheDocument()
  })

  it('remove o filtro de cidade pelo chip', async () => {
    const { onSearchChange, user } = setup(['fornecedores.ver'], { cidade: 'Jacareí' })
    await user.click(await screen.findByRole('button', { name: 'Remover filtro Cidade: Jacareí' }))
    expect(onSearchChange).toHaveBeenCalledWith({ cidade: undefined, page: undefined })
  })
})
