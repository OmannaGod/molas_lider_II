import { zodResolver } from '@hookform/resolvers/zod'
import type { CreateUserInput, UpdateUserInput, User } from '@molas/shared'
import { Lock, Mail, User as UserIcon } from 'lucide-react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { FormDialog } from '@/components/data'
import { CheckboxField, type Option, PasswordInput, Select, TextInput } from '@/components/form'
import { createUserFormSchema, editUserFormSchema } from './schemas'

interface UserFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  groupOptions: Option[]
  /** Sem usuário = criar; com usuário = editar. */
  user?: User
  onSubmit: (values: CreateUserInput | UpdateUserInput) => Promise<void>
}

const errorCodes = { EMAIL_IN_USE: 'email', CANNOT_LEAVE_ADMIN_GROUP: 'groupId', CANNOT_DEACTIVATE_SELF: 'active' }

export function UserFormDialog({ user, ...props }: UserFormDialogProps) {
  // Conteúdo só existe aberto: o formulário recomeça a cada abertura.
  if (!props.open) return null
  return user ? <EditUserDialog user={user} {...props} /> : <CreateUserDialog {...props} />
}

type CreateValues = z.input<typeof createUserFormSchema>

function CreateUserDialog({ open, onOpenChange, groupOptions, onSubmit }: Omit<UserFormDialogProps, 'user'>) {
  const form = useForm<CreateValues, unknown, z.output<typeof createUserFormSchema>>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '', groupId: '' },
  })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Novo usuário"
      description="A pessoa vai entrar com este e-mail e senha."
      submitLabel="Criar usuário"
      form={form}
      errorCodes={errorCodes}
      onSubmit={({ name, email, password, groupId }) => onSubmit({ name, email, password, groupId })}
    >
      <TextInput<CreateValues> name="name" label="Nome" required leftIcon={<UserIcon />} autoComplete="off" autoFocus />
      <TextInput<CreateValues> name="email" label="E-mail" type="email" required leftIcon={<Mail />} autoComplete="off" />
      <div className="grid gap-5 sm:grid-cols-2">
        <PasswordInput<CreateValues>
          name="password"
          label="Senha"
          required
          leftIcon={<Lock />}
          autoComplete="new-password"
          description="Mínimo de 8 caracteres."
        />
        <PasswordInput<CreateValues> name="confirmPassword" label="Confirmar senha" required leftIcon={<Lock />} autoComplete="new-password" />
      </div>
      <Select<CreateValues> name="groupId" label="Grupo" required options={groupOptions} searchable placeholder="Selecione o grupo" />
    </FormDialog>
  )
}

type EditValues = z.input<typeof editUserFormSchema>

function EditUserDialog({ open, onOpenChange, groupOptions, user, onSubmit }: UserFormDialogProps & { user: User }) {
  const form = useForm<EditValues, unknown, z.output<typeof editUserFormSchema>>({
    resolver: zodResolver(editUserFormSchema),
    defaultValues: { name: user.name, email: user.email, groupId: user.group?.id ?? '', active: user.active },
  })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Editar usuário"
      description="A senha é trocada pela ação “Trocar senha”."
      submitLabel="Salvar"
      form={form}
      errorCodes={errorCodes}
      onSubmit={onSubmit}
    >
      <TextInput<EditValues> name="name" label="Nome" required leftIcon={<UserIcon />} autoComplete="off" />
      <TextInput<EditValues> name="email" label="E-mail" type="email" required leftIcon={<Mail />} autoComplete="off" />
      <Select<EditValues> name="groupId" label="Grupo" required options={groupOptions} searchable placeholder="Selecione o grupo" />
      <CheckboxField<EditValues>
        name="active"
        label="Usuário ativo"
        description="Inativo não consegue entrar no sistema e as sessões abertas caem."
      />
    </FormDialog>
  )
}
