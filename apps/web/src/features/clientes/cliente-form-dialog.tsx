import { zodResolver } from '@hookform/resolvers/zod'
import { type CepLookup, type Cliente, type CnpjLookup, type CreateClienteInput, TIPOS_CLIENTE, type TipoCliente, UFS, isValidCnpj, onlyDigits } from '@molas/shared'
import { CircleAlert, Search, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { FormDialog } from '@/components/data'
import { CheckboxField, Select, TextInput } from '@/components/form'
import { Button } from '@/components/ui/button'
import { HttpError, getErrorMessage } from '@/lib/api'
import { formatCep, formatCnpj, formatCpf, formatPhone } from '@/lib/masks'
import { cn } from '@/lib/utils'
import {
  type ClienteFormValues,
  EMPTY_CLIENTE,
  INDICADOR_IE_OPTIONS,
  type LookupConflict,
  REGIME_OPTIONS,
  TIPO_LABELS,
  cepLookupFields,
  clienteFormSchema,
  cnpjLookupFields,
  fromCliente,
  mergeLookup,
  toClienteInput,
} from './cliente-form'
import { lookupCep, lookupCnpj } from './clientes-api'

interface ClienteFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cliente?: Cliente
  onSubmit: (input: CreateClienteInput) => Promise<void>
}

const UF_OPTIONS = UFS.map((uf) => ({ value: uf, label: uf }))
const resolver = zodResolver(clienteFormSchema)
const legendClass = 'text-muted-foreground mb-4 text-xs font-semibold tracking-wide uppercase'

/** Mensagem amigável das consultas externas (a API devolve 404/502/429). */
function lookupErrorMessage(err: unknown, what: 'CNPJ' | 'CEP'): string {
  if (err instanceof HttpError) {
    if (err.code === `${what}_NOT_FOUND`)
      return what === 'CNPJ' ? 'CNPJ não encontrado na Receita. Preencha os dados manualmente.' : 'CEP não encontrado. Preencha o endereço manualmente.'
    if (err.code === `${what}_LOOKUP_FAILED`) return `Consulta de ${what} indisponível agora. Preencha manualmente.`
  }
  return getErrorMessage(err)
}

export function ClienteFormDialog(props: ClienteFormDialogProps) {
  if (!props.open) return null
  return <ClienteForm {...props} />
}

function ClienteForm({ open, onOpenChange, cliente, onSubmit }: ClienteFormDialogProps) {
  const form = useForm<ClienteFormValues>({
    resolver,
    defaultValues: cliente ? fromCliente(cliente) : EMPTY_CLIENTE,
  })
  const tipo = useWatch({ control: form.control, name: 'tipo' })
  const pj = tipo === 'JURIDICA'
  const [loading, setLoading] = useState<'cnpj' | 'cep' | null>(null)
  const [conflicts, setConflicts] = useState<LookupConflict[]>([])
  const [cnpjInfo, setCnpjInfo] = useState<Pick<CnpjLookup, 'situacaoCadastral' | 'existingClienteId'> | null>(null)
  // Último CNPJ/CEP consultado (ou o que já veio salvo): não consulta de novo o mesmo valor.
  const lastCnpj = useRef(cliente?.tipo === 'JURIDICA' ? onlyDigits(cliente.documento ?? '') : '')
  const lastCep = useRef(onlyDigits(cliente?.cep ?? ''))

  const apply = (data: ReturnType<typeof cnpjLookupFields>) => {
    const { fills, conflicts: found } = mergeLookup(form.getValues(), data)
    if (fills.cep) lastCep.current = onlyDigits(fills.cep)
    for (const [field, value] of Object.entries(fills)) {
      form.setValue(field as keyof typeof fills, value, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
    }
    setConflicts(found)
  }

  const runCnpj = async (value: string) => {
    const digits = onlyDigits(value)
    if (!isValidCnpj(digits)) {
      form.setError('documento', { type: 'manual', message: 'CNPJ inválido' })
      return
    }
    lastCnpj.current = digits
    setLoading('cnpj')
    try {
      const data = await lookupCnpj(digits)
      if (lastCnpj.current !== digits || form.getValues('tipo') !== 'JURIDICA') return // trocou o CNPJ/tipo durante a consulta
      apply(cnpjLookupFields(data))
      setCnpjInfo({ situacaoCadastral: data.situacaoCadastral, existingClienteId: data.existingClienteId })
    } catch (err) {
      toast.error(lookupErrorMessage(err, 'CNPJ'))
    } finally {
      setLoading(null)
    }
  }

  const runCep = async (digits: string) => {
    lastCep.current = digits
    setLoading('cep')
    try {
      const data: CepLookup = await lookupCep(digits)
      if (lastCep.current === digits) apply(cepLookupFields(data))
    } catch (err) {
      toast.error(lookupErrorMessage(err, 'CEP'))
    } finally {
      setLoading(null)
    }
  }

  // Consulta automática ao completar CNPJ (14 dígitos, só pessoa jurídica) ou CEP (8 dígitos).
  const runCnpjRef = useRef(runCnpj)
  const runCepRef = useRef(runCep)
  useEffect(() => {
    runCnpjRef.current = runCnpj
    runCepRef.current = runCep
  })
  useEffect(() => {
    return form.subscribe({
      name: ['documento', 'cep'],
      formState: { values: true },
      callback: ({ values, name }) => {
        if (name === 'documento' && values.tipo === 'JURIDICA') {
          const digits = onlyDigits(values.documento ?? '')
          if (digits !== lastCnpj.current) setCnpjInfo(null)
          if (digits.length === 14 && digits !== lastCnpj.current) void runCnpjRef.current(digits)
        }
        if (name === 'cep') {
          const digits = onlyDigits(values.cep ?? '')
          if (digits.length === 8 && digits !== lastCep.current) void runCepRef.current(digits)
        }
      },
    })
  }, [form])

  // CPF e CNPJ não se convertem: trocar o tipo limpa o documento e o que veio da consulta.
  const changeTipo = (next: TipoCliente) => {
    if (next === tipo) return
    form.setValue('tipo', next, { shouldDirty: true })
    form.setValue('documento', '', { shouldDirty: true })
    form.clearErrors(['documento', 'razaoSocial'])
    lastCnpj.current = ''
    setCnpjInfo(null)
    setConflicts([])
  }

  const replaceConflicts = () => {
    conflicts.forEach((c) => form.setValue(c.field, c.incoming, { shouldDirty: true, shouldValidate: form.formState.isSubmitted }))
    setConflicts([])
  }

  const situacao = cnpjInfo?.situacaoCadastral
  const existing = cnpjInfo?.existingClienteId && cnpjInfo.existingClienteId !== cliente?.id

  const telefone = <TextInput<ClienteFormValues> name="telefone" label="Telefone" placeholder="(00) 00000-0000" inputMode="tel" format={formatPhone} />
  const email = <TextInput<ClienteFormValues> name="email" label="E-mail" type="email" placeholder="email@exemplo.com" maxLength={150} />

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={cliente ? 'Editar cliente' : 'Novo cliente'}
      description="Dados cadastrais, endereço e dados fiscais do cliente."
      submitLabel="Salvar"
      form={form}
      className="sm:max-w-2xl md:max-h-[92dvh] md:overflow-y-auto"
      onSubmit={(values) => onSubmit(toClienteInput(values))}
    >
      <div role="radiogroup" aria-label="Tipo de pessoa" className="grid gap-2">
        <span className="text-sm leading-none font-medium">Tipo de pessoa</span>
        <div className="grid grid-cols-2 gap-2">
          {[...TIPOS_CLIENTE].reverse().map((t) => (
            <Button
              key={t}
              type="button"
              role="radio"
              aria-checked={tipo === t}
              variant={tipo === t ? 'default' : 'outline'}
              onClick={() => changeTipo(t)}
              className={cn(tipo !== t && 'text-muted-foreground')}
            >
              {TIPO_LABELS[t]}
            </Button>
          ))}
        </div>
      </div>

      {pj && (
        <div className="grid gap-2">
          <TextInput<ClienteFormValues>
            name="documento"
            label="CNPJ"
            placeholder="00.000.000/0000-00"
            inputMode="numeric"
            format={formatCnpj}
            loading={loading === 'cnpj'}
            rightSlot={
              <button
                type="button"
                aria-label="Consultar CNPJ"
                title="Consultar CNPJ"
                onClick={() => void runCnpj(form.getValues('documento'))}
                className="hover:text-foreground rounded p-0.5"
              >
                <Search />
              </button>
            }
          />
          {situacao && situacao !== 'ATIVA' && (
            <p className="text-warning flex items-center gap-1.5 text-sm font-medium">
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
              Situação cadastral: {situacao}
            </p>
          )}
          {existing && (
            <p role="status" className="text-destructive flex items-center gap-1.5 text-sm font-medium">
              <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
              Este CNPJ já está cadastrado em outro cliente.
            </p>
          )}
        </div>
      )}

      {conflicts.length > 0 && (
        <div role="alert" className="bg-muted/60 grid gap-2 rounded-lg border p-3 text-sm">
          <p>
            A consulta trouxe dados diferentes para: <strong>{conflicts.map((c) => c.label).join(', ')}</strong>. Substituir o que você digitou?
          </p>
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={replaceConflicts}>
              Substituir
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setConflicts([])}>
              Manter
            </Button>
          </div>
        </div>
      )}

      <TextInput<ClienteFormValues> name="nome" label="Nome" required placeholder={pj ? 'Nome fantasia' : 'Nome completo'} maxLength={150} />

      {pj ? (
        <>
          <TextInput<ClienteFormValues> name="razaoSocial" label="Razão social" required placeholder="Razão social" maxLength={150} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextInput<ClienteFormValues> name="inscricaoEstadual" label="Inscrição estadual" placeholder="Inscrição estadual" maxLength={30} />
            <TextInput<ClienteFormValues> name="inscricaoMunicipal" label="Inscrição municipal" placeholder="Inscrição municipal" maxLength={30} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            {telefone}
            {email}
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextInput<ClienteFormValues> name="documento" label="CPF" placeholder="000.000.000-00" inputMode="numeric" format={formatCpf} />
            {telefone}
          </div>
          {email}
        </>
      )}

      <fieldset className="grid min-w-0 gap-5">
        <legend className={legendClass}>Endereço</legend>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
          <TextInput<ClienteFormValues> name="cep" label="CEP" placeholder="00000-000" inputMode="numeric" format={formatCep} loading={loading === 'cep'} />
          <TextInput<ClienteFormValues> name="rua" label="Logradouro" placeholder="Rua / Avenida" maxLength={150} className="col-span-2" />
          <TextInput<ClienteFormValues> name="numero" label="Número" placeholder="Nº" maxLength={20} />
          <TextInput<ClienteFormValues> name="bairro" label="Bairro" placeholder="Bairro" maxLength={100} />
          <TextInput<ClienteFormValues> name="cidade" label="Cidade" placeholder="Cidade" maxLength={100} />
          <TextInput<ClienteFormValues> name="complemento" label="Complemento" placeholder="Apto, sala, bloco..." maxLength={100} className="sm:col-span-2" />
          <Select<ClienteFormValues> name="uf" label="UF" options={UF_OPTIONS} searchable clearable placeholder="UF" />
        </div>
        <TextInput<ClienteFormValues>
          name="codigoMunicipioIbge"
          label="Código IBGE do município"
          placeholder="Ex.: 3549904 (São José dos Campos)"
          inputMode="numeric"
          format={(v) => onlyDigits(v).slice(0, 7)}
        />
      </fieldset>

      <fieldset className="grid min-w-0 gap-5">
        <legend className={legendClass}>Fiscal</legend>
        <div className="grid gap-5 sm:grid-cols-2">
          <Select<ClienteFormValues> name="regimeTributario" label="Regime tributário" options={REGIME_OPTIONS} clearable placeholder="Não informado" />
          <Select<ClienteFormValues> name="indicadorIe" label="Indicador IE (ICMS)" options={INDICADOR_IE_OPTIONS} />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <CheckboxField<ClienteFormValues> name="simplesNacional" label="Simples Nacional" />
          <CheckboxField<ClienteFormValues> name="retemIss" label="Retém ISS" />
          <CheckboxField<ClienteFormValues> name="consumidorFinal" label="Consumidor final" />
        </div>
      </fieldset>
    </FormDialog>
  )
}
