import { zodResolver } from '@hookform/resolvers/zod'
import type { SetUserPasswordInput } from '@molas/shared'
import { Lock } from 'lucide-react'
import { useForm } from 'react-hook-form'
import type { z } from 'zod'
import { FormDialog } from '@/components/data'
import { PasswordInput } from '@/components/form'
import { passwordFormSchema } from './schemas'

interface PasswordDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  userName: string
  onSubmit: (values: SetUserPasswordInput) => Promise<void>
}

type Values = z.input<typeof passwordFormSchema>

export function PasswordDialog(props: PasswordDialogProps) {
  if (!props.open) return null
  return <PasswordForm {...props} />
}

function PasswordForm({ open, onOpenChange, userName, onSubmit }: PasswordDialogProps) {
  const form = useForm<Values, unknown, z.output<typeof passwordFormSchema>>({
    resolver: zodResolver(passwordFormSchema),
    defaultValues: { password: '', confirmPassword: '' },
  })
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Trocar senha"
      description={
        <>
          Nova senha de <strong>{userName}</strong>. As sessões abertas dessa pessoa serão encerradas.
        </>
      }
      submitLabel="Trocar senha"
      form={form}
      onSubmit={({ password }) => onSubmit({ password })}
    >
      <PasswordInput<Values>
        name="password"
        label="Nova senha"
        required
        leftIcon={<Lock />}
        autoComplete="new-password"
        description="Mínimo de 8 caracteres."
        autoFocus
      />
      <PasswordInput<Values> name="confirmPassword" label="Confirmar nova senha" required leftIcon={<Lock />} autoComplete="new-password" />
    </FormDialog>
  )
}
