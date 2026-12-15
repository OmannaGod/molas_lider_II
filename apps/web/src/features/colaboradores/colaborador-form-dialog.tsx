import { zodResolver } from '@hookform/resolvers/zod'
import { type Colaborador, type CreateColaboradorInput, onlyDigits } from '@molas/shared'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { ADDRESS_GRID, FormDialog } from '@/components/data'
import { DateInput, TextInput } from '@/components/form'
import { formatCep, formatCpf, formatPhone, formatRg } from '@/lib/masks'
import { lookupCep, lookupErrorMessage } from '@/features/lookup/lookup-api'
import { type ColaboradorFormValues, EMPTY_COLABORADOR, cepFills, colaboradorFormSchema, fromColaborador, toColaboradorInput } from './colaborador-form'

interface ColaboradorFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  colaborador?: Colaborador
  onSubmit: (input: CreateColaboradorInput) => Promise<void>
}

const resolver = zodResolver(colaboradorFormSchema)

export function ColaboradorFormDialog(props: ColaboradorFormDialogProps) {
  if (!props.open) return null
  return <ColaboradorForm {...props} />
}

function ColaboradorForm({ open, onOpenChange, colaborador, onSubmit }: ColaboradorFormDialogProps) {
  const [hoje] = useState(() => new Date())
  const form = useForm<ColaboradorFormValues>({
    resolver,
    defaultValues: colaborador ? fromColaborador(colaborador) : EMPTY_COLABORADOR,
  })
  const [loadingCep, setLoadingCep] = useState(false)
  // Último CEP consultado (ou o que já veio salvo): não consulta de novo o mesmo valor.
  const lastCep = useRef(onlyDigits(colaborador?.cep ?? ''))

  // Mesma consulta de CEP de Clientes/Fornecedores: preenche Rua e Bairro vazios.
  const runCep = async (digits: string) => {
    lastCep.current = digits
    setLoadingCep(true)
    try {
      const data = await lookupCep(digits)
      if (lastCep.current !== digits) return // trocou o CEP durante a consulta
      for (const [field, value] of Object.entries(cepFills(form.getValues(), data))) {
        form.setValue(field as 'rua' | 'bairro', value, { shouldDirty: true, shouldValidate: form.formState.isSubmitted })
      }
    } catch (err) {
      toast.error(lookupErrorMessage(err, 'CEP'))
    } finally {
      setLoadingCep(false)
    }
  }

  // Consulta automática ao completar o CEP (8 dígitos).
  const runCepRef = useRef(runCep)
  useEffect(() => {
    runCepRef.current = runCep
  })
  useEffect(() => {
    return form.subscribe({
      name: ['cep'],
      formState: { values: true },
      callback: ({ values }) => {
        const digits = onlyDigits(values.cep ?? '')
        if (digits.length === 8 && digits !== lastCep.current) void runCepRef.current(digits)
      },
    })
  }, [form])

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={colaborador ? 'Editar colaborador' : 'Novo colaborador'}
      description="Dados pessoais, contato e endereço do colaborador."
      submitLabel="Salvar"
      form={form}
      className="sm:max-w-xl"
      onSubmit={(values) => onSubmit(toColaboradorInput(values))}
    >
      <TextInput<ColaboradorFormValues> name="nomeCompleto" label="Nome completo" required placeholder="Nome completo" maxLength={150} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextInput<ColaboradorFormValues> name="cpf" label="CPF" placeholder="000.000.000-00" inputMode="numeric" format={formatCpf} />
        <TextInput<ColaboradorFormValues> name="rg" label="RG" placeholder="00.000.000-0" format={formatRg} maxLength={12} />
      </div>
      <DateInput<ColaboradorFormValues> name="dataNascimento" label="Data de nascimento" max={hoje} />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextInput<ColaboradorFormValues> name="celular" label="Celular" placeholder="(00) 00000-0000" inputMode="tel" format={formatPhone} />
        <TextInput<ColaboradorFormValues> name="email" label="E-mail" type="email" placeholder="email@exemplo.com" maxLength={150} />
      </div>

      <fieldset className="grid min-w-0 gap-5">
        <legend className="text-muted-foreground mb-4 text-xs font-semibold tracking-wide uppercase">Endereço</legend>
        <div className={ADDRESS_GRID.grid}>
          <TextInput<ColaboradorFormValues> name="cep" label="CEP" placeholder="00000-000" inputMode="numeric" format={formatCep} loading={loadingCep} className={ADDRESS_GRID.narrow} />
          <TextInput<ColaboradorFormValues> name="rua" label="Rua" placeholder="Rua / Avenida" maxLength={150} className={ADDRESS_GRID.wide} />
          <TextInput<ColaboradorFormValues> name="numero" label="Número" placeholder="Nº" maxLength={20} className={ADDRESS_GRID.narrow} />
          <TextInput<ColaboradorFormValues> name="bairro" label="Bairro" placeholder="Bairro" maxLength={100} className={ADDRESS_GRID.wide} />
        </div>
      </fieldset>
    </FormDialog>
  )
}
