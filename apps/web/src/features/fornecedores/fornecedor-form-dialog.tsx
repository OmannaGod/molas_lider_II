import { zodResolver } from '@hookform/resolvers/zod'
import { type CepLookup, type CnpjLookup, type CreateFornecedorInput, type Fornecedor, isValidCnpj, onlyDigits } from '@molas/shared'
import { CircleAlert, Search, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { type Path, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { ADDRESS_GRID, FormDialog } from '@/components/data'
import { TextInput } from '@/components/form'
import { Button } from '@/components/ui/button'
import { formatCep, formatCnpj, formatPhone } from '@/lib/masks'
import { lookupCep, lookupCnpj, lookupErrorMessage } from '@/features/lookup/lookup-api'
import {
  EMPTY_FORNECEDOR,
  type FornecedorFormValues,
  type LookupConflict,
  fornecedorFormSchema,
  fromFornecedor,
  mergeLookup,
  toFornecedorInput,
} from './fornecedor-form'

interface FornecedorFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  fornecedor?: Fornecedor
  onSubmit: (input: CreateFornecedorInput) => Promise<void>
}

const resolver = zodResolver(fornecedorFormSchema)

export function FornecedorFormDialog(props: FornecedorFormDialogProps) {
  if (!props.open) return null
  return <FornecedorForm {...props} />
}

function FornecedorForm({ open, onOpenChange, fornecedor, onSubmit }: FornecedorFormDialogProps) {
  const form = useForm<FornecedorFormValues>({
    resolver,
    defaultValues: fornecedor ? fromFornecedor(fornecedor) : EMPTY_FORNECEDOR,
  })
  const [loading, setLoading] = useState<'cnpj' | 'cep' | null>(null)
  const [conflicts, setConflicts] = useState<LookupConflict[]>([])
  const [cnpjInfo, setCnpjInfo] = useState<Pick<CnpjLookup, 'situacaoCadastral' | 'existingFornecedorId'> | null>(null)
  // Último CNPJ/CEP consultado (ou o que já veio salvo): não consulta de novo o mesmo valor.
  const lastCnpj = useRef(onlyDigits(fornecedor?.cnpj ?? ''))
  const lastCep = useRef(onlyDigits(fornecedor?.cep ?? ''))

  const apply = (data: CnpjLookup | CepLookup) => {
    const { fills, conflicts: found } = mergeLookup(form.getValues(), data)
    if (fills.cep) lastCep.current = onlyDigits(fills.cep)
    for (const [field, value] of Object.entries(fills)) {
      form.setValue(field as Path<FornecedorFormValues>, value, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
    }
    setConflicts(found)
  }

  const runCnpj = async (value: string) => {
    const digits = onlyDigits(value)
    if (!isValidCnpj(digits)) {
      form.setError('cnpj', { type: 'manual', message: 'CNPJ inválido' })
      return
    }
    lastCnpj.current = digits
    setLoading('cnpj')
    try {
      const data = await lookupCnpj(digits)
      if (lastCnpj.current !== digits) return // trocou o CNPJ durante a consulta
      apply(data)
      setCnpjInfo({ situacaoCadastral: data.situacaoCadastral, existingFornecedorId: data.existingFornecedorId })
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
      const data = await lookupCep(digits)
      if (lastCep.current === digits) apply(data)
    } catch (err) {
      toast.error(lookupErrorMessage(err, 'CEP'))
    } finally {
      setLoading(null)
    }
  }

  // Consulta automática ao completar CNPJ (14 dígitos) ou CEP (8 dígitos).
  const runCnpjRef = useRef(runCnpj)
  const runCepRef = useRef(runCep)
  useEffect(() => {
    runCnpjRef.current = runCnpj
    runCepRef.current = runCep
  })
  useEffect(() => {
    return form.subscribe({
      name: ['cnpj', 'cep'],
      formState: { values: true },
      callback: ({ values, name }) => {
        if (name === 'cnpj') {
          const digits = onlyDigits(values.cnpj ?? '')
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

  const replaceConflicts = () => {
    conflicts.forEach((c) => form.setValue(c.field, c.incoming, { shouldDirty: true, shouldValidate: form.formState.isSubmitted }))
    setConflicts([])
  }

  const situacao = cnpjInfo?.situacaoCadastral
  const existing = cnpjInfo?.existingFornecedorId && cnpjInfo.existingFornecedorId !== fornecedor?.id

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={fornecedor ? 'Editar fornecedor' : 'Novo fornecedor'}
      description="Dados cadastrais e endereço do fornecedor."
      submitLabel="Salvar"
      form={form}
      errorCodes={{ CNPJ_IN_USE: 'cnpj' }}
      className="sm:max-w-xl"
      onSubmit={(values) => onSubmit(toFornecedorInput(values))}
    >
      <div className="grid gap-2">
        <TextInput<FornecedorFormValues>
          name="cnpj"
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
              onClick={() => void runCnpj(form.getValues('cnpj'))}
              className="hover:text-foreground rounded p-0.5"
            >
              <Search />
            </button>
          }
        />
        {situacao && situacao !== 'ATIVA' && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-warning">
            <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
            Situação cadastral: {situacao}
          </p>
        )}
        {existing && (
          <p role="status" className="text-destructive flex items-center gap-1.5 text-sm font-medium">
            <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
            Este CNPJ já está cadastrado em outro fornecedor.
          </p>
        )}
      </div>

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

      <TextInput<FornecedorFormValues> name="razaoSocial" label="Razão social" required placeholder="Razão social" maxLength={150} />
      <TextInput<FornecedorFormValues> name="nomeFantasia" label="Nome fantasia" placeholder="Nome fantasia" maxLength={150} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextInput<FornecedorFormValues>
          name="telefone"
          label="Telefone"
          placeholder="(00) 00000-0000"
          inputMode="tel"
          format={formatPhone}
        />
        <TextInput<FornecedorFormValues> name="email" label="E-mail" type="email" placeholder="email@exemplo.com" maxLength={150} />
      </div>
      <TextInput<FornecedorFormValues> name="responsavel" label="Responsável" placeholder="Nome do responsável" maxLength={100} />

      <fieldset className="grid min-w-0 gap-5">
        <legend className="text-muted-foreground mb-4 text-xs font-semibold tracking-wide uppercase">Endereço</legend>
        <div className={ADDRESS_GRID.grid}>
          <TextInput<FornecedorFormValues>
            name="cep"
            label="CEP"
            placeholder="00000-000"
            inputMode="numeric"
            format={formatCep}
            loading={loading === 'cep'}
            className={ADDRESS_GRID.narrow}
          />
          <TextInput<FornecedorFormValues> name="rua" label="Rua" placeholder="Rua / Avenida" maxLength={150} className={ADDRESS_GRID.wide} />
          <TextInput<FornecedorFormValues> name="numero" label="Número" placeholder="Nº" maxLength={20} className={ADDRESS_GRID.narrow} />
          <TextInput<FornecedorFormValues> name="bairro" label="Bairro" placeholder="Bairro" maxLength={100} className={ADDRESS_GRID.wide} />
          <TextInput<FornecedorFormValues> name="cidade" label="Cidade" placeholder="Cidade" maxLength={100} className={ADDRESS_GRID.full} />
        </div>
      </fieldset>
    </FormDialog>
  )
}
