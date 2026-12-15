import { createUserSchema, setUserPasswordSchema } from '@molas/shared'
import { z } from 'zod'

const confirm = z.string().min(1, 'Confirme a senha')
const passwordsMatch = { message: 'As senhas não conferem', path: ['confirmPassword'] }

/** Criar usuário: contrato + confirmar senha (só na tela). */
export const createUserFormSchema = createUserSchema
  .extend({ confirmPassword: confirm })
  .refine((d) => d.password === d.confirmPassword, passwordsMatch)

/** Editar usuário: nome, e-mail, grupo e ativo (todos enviados no PATCH). */
export const editUserFormSchema = createUserSchema.pick({ name: true, email: true, groupId: true }).extend({
  active: z.boolean(),
})

export const passwordFormSchema = setUserPasswordSchema
  .extend({ confirmPassword: confirm })
  .refine((d) => d.password === d.confirmPassword, passwordsMatch)
