import { zodResolver } from '@hookform/resolvers/zod'
import { type OsDetail, type TipoOs, todaySP } from '@molas/shared'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { FormDialog } from '@/components/data'
import { DateInput, MultiSelect, Select, TextInput, zDate } from '@/components/form'
import { ClienteSelect } from '@/features/clientes/cliente-select'
import { fromIsoDate, toIsoDate } from '@/lib/date'
import { formatPlaca } from '@/lib/masks'
import { cn } from '@/lib/utils'
import { veiculosLookupQuery } from '@/features/lookup/lookup-api'
import { colaboradoresAtivosQuery } from './os-api'
import { osCodigo } from './os-format'

const PLACA = /^[A-Z]{3}\d[A-Z0-9]\d{2}$/

const schema = z.object({
  tipo: z.enum(['SERVICO', 'ORCAMENTO']),
  data: zDate(),
  clienteId: z.string().min(1, 'Selecione um cliente'),
  funcionarioIds: z.array(z.string()),
  veiculoId: z.string(),
  modelo: z.string().trim().max(60, 'Máximo de 60 caracteres'),
  placa: z
    .string()
    .trim()
    .refine((v) => v === '' || PLACA.test(v.replace('-', '')), 'Placa inválida (ex.: ABC-1234 ou ABC1D23)'),
  nf: z.string().trim().max(30, 'Máximo de 30 caracteres'),
  nfs: z.string().trim().max(30, 'Máximo de 30 caracteres'),
  vencimento: z.date({ error: 'Data inválida' }).nullable(),
})
type Values = z.input<typeof schema>
type Output = z.output<typeof schema>
const resolver = zodResolver(schema)

/** Cabeçalho da OS como a API recebe (o tipo só vai na criação). */
export interface OsHeaderInput {
  tipo?: TipoOs
  data: string
  clienteId: string
  funcionarioIds: string[]
  veiculoId: string | null
  modelo: string | null
  placa: string | null
  nf: string | null
  nfs: string | null
  vencimento: string | null
}

interface OsFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Editar o cabeçalho de uma OS (o tipo não muda por aqui). */
  os?: OsDetail
  onSubmit: (input: OsHeaderInput) => Promise<void>
}

const legendClass = 'mb-3 text-xs font-semibold tracking-wide text-neutral-400 uppercase'
/** Opção "nenhum veículo" do select (Radix não aceita valor vazio). */
const NENHUM = '__nenhum__'

/** Nova OS / editar cabeçalho: tipo, data, cliente, funcionários, veículo (cadastrado ou digitado) e notas fiscais. */
export function OsFormDialog(props: OsFormDialogProps) {
  if (!props.open) return null
  return <OsForm {...props} />
}

function defaults(os?: OsDetail): Values {
  return {
    tipo: os?.tipo ?? 'SERVICO',
    data: fromIsoDate(os ? os.data : todaySP()),
    clienteId: os?.cliente.id ?? '',
    funcionarioIds: os?.funcionarios.map((f) => f.id) ?? [],
    veiculoId: os?.veiculoId ?? '',
    modelo: os?.modelo ?? '',
    placa: os?.placa ? formatPlaca(os.placa) : '',
    nf: os?.nf ?? '',
    nfs: os?.nfs ?? '',
    vencimento: os?.vencimento ? fromIsoDate(os.vencimento) : null,
  }
}

function OsForm({ open, onOpenChange, os, onSubmit }: OsFormDialogProps) {
  const form = useForm<Values, unknown, Output>({ resolver, defaultValues: defaults(os) })
  const [tipo, clienteId] = useWatch({ control: form.control, name: ['tipo', 'clienteId'] })
  const funcionarios = useQuery(colaboradoresAtivosQuery())
  const veiculos = useQuery({ ...veiculosLookupQuery(clienteId), enabled: !!clienteId })
  const [clienteInicial] = useState(os?.cliente.id)

  // Funcionários inativos já gravados na OS continuam aparecendo na edição.
  const funcionarioOptions = [
    ...(funcionarios.data ?? []).map((f) => ({ value: f.id, label: f.nomeCompleto })),
    ...(os?.funcionarios ?? []).filter((f) => !funcionarios.data?.some((a) => a.id === f.id)).map((f) => ({ value: f.id, label: f.nomeCompleto })),
  ]
  const veiculoOptions = (veiculos.data ?? []).map((v) => ({ value: v.id, label: `${v.modelo} · ${formatPlaca(v.placa)}` }))

  // Veículo cadastrado escolhido: preenche modelo/placa (digitar depois desvincula, como no postomolas).
  const pickVeiculo = (id: string) => {
    form.setValue('veiculoId', id)
    const v = veiculos.data?.find((x) => x.id === id)
    form.setValue('modelo', v?.modelo ?? '')
    form.setValue('placa', v ? formatPlaca(v.placa) : '')
  }

  // Trocar de cliente limpa o veículo.
  useEffect(() => {
    if (clienteId === clienteInicial) return
    form.setValue('veiculoId', '')
    form.setValue('modelo', '')
    form.setValue('placa', '')
  }, [clienteId, clienteInicial, form])

  const veiculoError = form.formState.errors.veiculoId?.message
  const setTipo = (t: TipoOs) => form.setValue('tipo', t, { shouldDirty: true })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={os ? `Editar OS #${osCodigo(os)}` : 'Nova Ordem de Serviço'}
      description="Cliente, funcionários, veículo e notas fiscais da OS."
      submitLabel="Salvar"
      form={form}
      className="sm:max-w-2xl md:max-h-[92dvh] md:overflow-y-auto"
      onSubmit={(v) =>
        onSubmit({
          ...(os ? {} : { tipo: v.tipo }),
          data: toIsoDate(v.data),
          clienteId: v.clienteId,
          funcionarioIds: v.funcionarioIds,
          veiculoId: v.veiculoId || null,
          modelo: v.modelo.trim() || null,
          placa: v.placa.replace('-', '') || null,
          nf: v.nf.trim() || null,
          nfs: v.nfs.trim() || null,
          vencimento: v.vencimento ? toIsoDate(v.vencimento) : null,
        })
      }
    >
      {!os && (
        <section aria-label="Tipo">
          <p className={legendClass}>Tipo</p>
          <div role="radiogroup" aria-label="Tipo" className="flex h-10 overflow-hidden rounded-lg border">
            {(['SERVICO', 'ORCAMENTO'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tipo === t}
                onClick={() => setTipo(t)}
                className={cn(
                  'flex-1 text-sm font-medium transition-colors not-first:border-l',
                  tipo !== t && 'bg-background text-muted-foreground hover:bg-muted',
                  tipo === t && (t === 'SERVICO' ? 'bg-primary text-primary-foreground' : 'bg-amber-500 text-white'),
                )}
              >
                {t === 'SERVICO' ? 'Ordem de Serviço' : 'Orçamento'}
              </button>
            ))}
          </div>
        </section>
      )}

      <section aria-label="Identificação">
        <p className={legendClass}>Identificação</p>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="grid gap-2">
            <span className="text-sm leading-none font-medium">Nº OS</span>
            <span className="bg-muted text-muted-foreground flex h-9 items-center rounded-md border px-3 text-sm">{os ? `#${osCodigo(os)}` : 'Gerado automaticamente'}</span>
          </div>
          <DateInput<Values> name="data" label="Data" required />
        </div>
      </section>

      <section aria-label="Cliente">
        <p className={legendClass}>Cliente</p>
        <ClienteSelect<Values>
          name="clienteId"
          label="Cliente"
          hideLabel
          selectedCard
          initial={os ? { id: os.cliente.id, nome: os.cliente.nome, documento: os.cliente.documento } : null}
        />
      </section>

      <section aria-label="Funcionários">
        <p className={legendClass}>Funcionários</p>
        <MultiSelect<Values>
          name="funcionarioIds"
          label="Funcionários"
          options={funcionarioOptions}
          searchable
          placeholder="Selecionar funcionários..."
          emptyText="Nenhum resultado"
        />
      </section>

      <section aria-label="Veículo (opcional)" className="grid min-w-0">
        <p className={legendClass}>Veículo (opcional)</p>
        {!clienteId ? (
          <p className="text-muted-foreground text-xs">Selecione um cliente para ver os veículos.</p>
        ) : (
          <div className="grid gap-3">
            {veiculoOptions.length > 0 && (
              <Select<Values>
                name="veiculoId"
                label="Selecionar veículo cadastrado"
                options={[{ value: NENHUM, label: '— Nenhum (digitar manualmente)' }, ...veiculoOptions]}
                placeholder="— Nenhum (digitar manualmente)"
                onValueChange={(v) => pickVeiculo(v === NENHUM ? '' : v)}
              />
            )}
            {/* Erro da API no veículo quando o select não aparece (sem veículos cadastrados). */}
            {veiculoOptions.length === 0 && veiculoError && (
              <p role="alert" className="text-destructive text-sm">
                {veiculoError}
              </p>
            )}
            <div className="grid gap-3 md:grid-cols-2">
              <TextInput<Values> name="modelo" label="Modelo" placeholder="Ex: Fiat Palio" maxLength={60} onValueChange={() => form.setValue('veiculoId', '')} />
              <TextInput<Values> name="placa" label="Placa" placeholder="Ex: ABC-1234" format={formatPlaca} onValueChange={() => form.setValue('veiculoId', '')} />
            </div>
          </div>
        )}
      </section>

      <section aria-label="Notas Fiscais">
        <p className={legendClass}>{os ? 'Notas Fiscais' : 'Notas Fiscais (opcional)'}</p>
        <div className="grid gap-3 md:grid-cols-3">
          <TextInput<Values> name="nf" label="NF" placeholder="Número NF" maxLength={30} />
          <TextInput<Values> name="nfs" label="NFS" placeholder="Número NFS" maxLength={30} />
          <DateInput<Values> name="vencimento" label="Vencimento" />
        </div>
      </section>
    </FormDialog>
  )
}
