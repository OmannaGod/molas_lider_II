import { EMPTY_CLIENTE, clienteFormSchema, cnpjLookupFields, fromCliente, mergeLookup, toClienteInput } from '@/features/clientes/cliente-form'
import { cliente, lookup } from './fixtures'

const issues = (values: object) => {
  const r = clienteFormSchema.safeParse({ ...EMPTY_CLIENTE, ...values })
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join('.'), i.message]))
}

describe('clienteFormSchema', () => {
  it('nome sempre obrigatório; razão social só para pessoa jurídica', () => {
    expect(issues({})).toMatchObject({ nome: 'Obrigatório', razaoSocial: 'Obrigatório' })
    expect(issues({ tipo: 'FISICA', nome: 'Ana' })).toEqual({})
  })
  it('documento conforme o tipo (opcional)', () => {
    expect(issues({ nome: 'X', razaoSocial: 'X LTDA', documento: '11.222.333/0001-82' })).toEqual({ documento: 'CNPJ inválido' })
    expect(issues({ nome: 'X', razaoSocial: 'X LTDA', documento: '11.222.333/0001-81' })).toEqual({})
    expect(issues({ tipo: 'FISICA', nome: 'Ana', documento: '529.982.247-24' })).toEqual({ documento: 'CPF inválido' })
    expect(issues({ tipo: 'FISICA', nome: 'Ana', documento: '529.982.247-25' })).toEqual({})
  })
  it('telefone, CEP, e-mail e IBGE só quando preenchidos', () => {
    expect(issues({ tipo: 'FISICA', nome: 'Ana', telefone: '(12) 3333', cep: '123', email: 'x', codigoMunicipioIbge: '123' })).toEqual({
      telefone: 'Telefone incompleto',
      cep: 'CEP incompleto',
      email: 'E-mail inválido',
      codigoMunicipioIbge: 'Código IBGE tem 7 dígitos',
    })
  })
})

describe('fromCliente / toClienteInput', () => {
  it('formata para o formulário e volta só com dígitos', () => {
    const values = fromCliente(cliente())
    expect(values).toMatchObject({ documento: '11.222.333/0001-81', telefone: '(12) 99876-5432', cep: '12300-000', indicadorIe: '9', regimeTributario: 'SIMPLES' })
    expect(toClienteInput(values)).toMatchObject({
      tipo: 'JURIDICA',
      documento: '11222333000181',
      telefone: '12998765432',
      cep: '12300000',
      complemento: null,
      indicadorIe: 9,
      regimeTributario: 'SIMPLES',
      simplesNacional: true,
    })
  })
  it('pessoa física: CPF formatado, sem razão social nem inscrições', () => {
    const values = fromCliente(cliente({ tipo: 'FISICA', documento: '52998224725', razaoSocial: null }))
    expect(values.documento).toBe('529.982.247-25')
    const input = toClienteInput({ ...values, razaoSocial: 'sobrou', inscricaoEstadual: '123', regimeTributario: '' })
    expect(input).toMatchObject({ tipo: 'FISICA', razaoSocial: null, inscricaoEstadual: null, regimeTributario: null, documento: '52998224725' })
  })
})

describe('mergeLookup', () => {
  it('CNPJ: nome = fantasia; preenche vazios e aponta conflitos', () => {
    const { fills, conflicts } = mergeLookup({ ...EMPTY_CLIENTE, nome: 'Meu nome' }, cnpjLookupFields(lookup))
    expect(fills).toMatchObject({ razaoSocial: 'SILVA TRANSPORTES LTDA', telefone: '(12) 3333-4444', cep: '12300-000', cidade: 'JACAREI', codigoMunicipioIbge: '3524402' })
    expect(fills.nome).toBeUndefined()
    expect(conflicts).toEqual([{ field: 'nome', label: 'Nome', current: 'Meu nome', incoming: 'TRANSPORTES SILVA' }])
  })
  it('sem fantasia, o nome vem da razão social', () => {
    expect(mergeLookup(EMPTY_CLIENTE, cnpjLookupFields({ ...lookup, nomeFantasia: null })).fills.nome).toBe('SILVA TRANSPORTES LTDA')
  })
})
