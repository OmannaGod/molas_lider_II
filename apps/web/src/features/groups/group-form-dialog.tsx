import { zodResolver } from '@hookform/resolvers/zod'
import {
  type CreateGroupInput,
  type Group,
  type PermissionCatalogResponse,
  type PermissionKey,
  type UpdateGroupInput,
  createGroupSchema,
  updateGroupSchema,
} from '@molas/shared'
import { ShieldCheck } from 'lucide-react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { FormDialog } from '@/components/data'
import { CheckboxGroup, TextArea, TextInput } from '@/components/form'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { catalogSections } from './catalog'

interface GroupFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Catálogo de GET /api/permissions; undefined enquanto carrega. */
  catalog?: PermissionCatalogResponse
  group?: Group
  onSubmit: (values: CreateGroupInput | UpdateGroupInput) => Promise<void>
}

type Values = z.input<typeof createGroupSchema>

export function GroupFormDialog(props: GroupFormDialogProps) {
  if (!props.open) return null
  return <GroupForm {...props} />
}

function GroupForm({ open, onOpenChange, catalog, group, onSubmit }: GroupFormDialogProps) {
  const isSystem = !!group?.isSystem
  // Grupo de sistema: nome e permissões bloqueados (campos desabilitados não vão no PATCH).
  const schema = isSystem ? updateGroupSchema : createGroupSchema
  const form = useForm<Values, unknown, CreateGroupInput | UpdateGroupInput>({
    resolver: zodResolver(schema as typeof createGroupSchema) as never,
    defaultValues: {
      name: group?.name ?? '',
      description: group?.description ?? '',
      // A API só devolve chaves do catálogo.
      permissions: (group?.permissions ?? []) as PermissionKey[],
    },
  })

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      className="sm:max-w-2xl"
      title={
        <span className="flex items-center gap-2">
          {group ? 'Editar grupo' : 'Novo grupo'}
          {isSystem && (
            <Badge variant="secondary" className="gap-1">
              <ShieldCheck className="size-3" aria-hidden="true" />
              Sistema
            </Badge>
          )}
        </span>
      }
      description={
        isSystem
          ? 'Grupo do sistema: tem todas as permissões e não pode ser renomeado. Só a descrição pode mudar.'
          : 'O grupo define o que os usuários dele podem acessar.'
      }
      submitLabel={group ? 'Salvar' : 'Criar grupo'}
      form={form}
      errorCodes={{ GROUP_NAME_IN_USE: 'name' }}
      onSubmit={onSubmit}
    >
      <TextInput<Values> name="name" label="Nome" required disabled={isSystem} autoComplete="off" autoFocus={!isSystem} />
      <TextArea<Values> name="description" label="Descrição" maxLength={255} showCount rows={2} />
      {catalog ? (
        <CheckboxGroup<Values>
          name="permissions"
          label="Permissões"
          groups={catalogSections(catalog)}
          disabled={isSystem}
          className="scrollbar-none max-h-[40vh] overflow-y-auto"
        />
      ) : (
        <div className="grid gap-2" aria-label="Carregando permissões">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      )}
    </FormDialog>
  )
}
