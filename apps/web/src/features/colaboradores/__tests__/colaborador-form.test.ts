import type { Colaborador } from '@molas/shared'
import { EMPTY_COLABORADOR, colaboradorFormSchema, fromColaborador, toColaboradorInput } from '@/features/colaboradores/colaborador-form'

const colaborador: Colaborador = {
  id: 'k1',
  nomeCompleto: 'João da Silva',
  cpf: '52998224725',
  rg: '39567553-4',
  celular: '12981700249',
  email: 'joao@molas.com',
  cep: '12231030',
  rua: 'Rua Taubaté',
  numero: '36',
  bairro: 'Vila Nair',
  dataNascimento: '1990-03-05',
  ativo: true,
  createdAt: '',
  updatedAt: '',
}

const issues = (values: object) => {
  const r = colaboradorFormSchema.safeParse({ ...EMPTY_COLABORADOR, ...values })
  return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join('.'), i.message]))
}

describe('colaboradorFormSchema', () => {
  it('nome obrigatório; o resto só valida quando preenchido', () => {
    expect(issues({})).toEqual({ nomeCompleto: 'Obrigatório' })
    expect(issues({ nomeCompleto: 'A', cpf: '529.982.247-24', celular: '(12) 9', cep: '1223', email: 'x' })).toEqual({
      cpf: 'CPF inválido',
      celular: 'Celular incompleto',
      cep: 'CEP incompleto',
      email: 'E-mail inválido',
    })
  })
  it('nascimento no futuro é inválido', () => {
    expect(issues({ nomeCompleto: 'A', dataNascimento: new Date(2999, 0, 1) })).toEqual({ dataNascimento: 'Data inválida' })
  })
})

describe('fromColaborador / toColaboradorInput', () => {
  it('formata para o formulário e volta só com dígitos e data ISO', () => {
    const values = fromColaborador(colaborador)
    expect(values).toMatchObject({ cpf: '529.982.247-25', rg: '39.567.553-4', celular: '(12) 98170-0249', cep: '12231-030' })
    expect(values.dataNascimento?.getDate()).toBe(5)
    expect(toColaboradorInput(values)).toEqual({
      nomeCompleto: 'João da Silva',
      cpf: '52998224725',
      rg: '395675534',
      dataNascimento: '1990-03-05',
      celular: '12981700249',
      email: 'joao@molas.com',
      cep: '12231030',
      rua: 'Rua Taubaté',
      numero: '36',
      bairro: 'Vila Nair',
    })
  })
  it('vazio vira null', () => {
    expect(toColaboradorInput({ ...EMPTY_COLABORADOR, nomeCompleto: ' Ana ' })).toMatchObject({ nomeCompleto: 'Ana', cpf: null, dataNascimento: null, email: null })
  })
})
