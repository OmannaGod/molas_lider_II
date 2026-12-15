import { zodResolver } from '@hookform/resolvers/zod'
import { type LoginInput, loginSchema } from '@molas/shared'
import { CircleAlert, Loader2, Lock, Mail, Timer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import type { z } from 'zod'
import { Form, PasswordInput, TextInput } from '@/components/form'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/api'
import { retryAfterOf } from './auth-client'

type LoginFormValues = z.input<typeof loginSchema>

interface LoginFormProps {
  onSubmit: (values: LoginInput) => Promise<void>
}

const formatCountdown = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Contagem regressiva em segundos: `start(n)` começa; zera sozinha. */
function useCountdown(): [number, (seconds: number) => void] {
  const [until, setUntil] = useState<number | null>(null)
  const [remaining, setRemaining] = useState(0)
  useEffect(() => {
    if (!until) return
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000))
      setRemaining(left)
      if (left === 0) setUntil(null)
    }, 1000)
    return () => clearInterval(timer)
  }, [until])
  const start = (seconds: number) => {
    setRemaining(seconds)
    setUntil(Date.now() + seconds * 1000)
  }
  return [remaining, start]
}

export function LoginForm({ onSubmit }: LoginFormProps) {
  const [error, setError] = useState<string | null>(null)
  // Bloqueio por excesso de tentativas (429): botão desabilitado com contagem regressiva.
  const [remaining, startLock] = useCountdown()
  // A API bloqueia por e-mail: o botão só fica travado para o e-mail que levou o 429.
  const [lockedEmail, setLockedEmail] = useState<string | null>(null)
  const form = useForm<LoginFormValues, unknown, LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })
  const submitting = form.formState.isSubmitting
  const email = useWatch({ control: form.control, name: 'email' })
  const locked = remaining > 0 && lockedEmail === email.trim().toLowerCase()

  const handleSubmit = async (values: LoginInput) => {
    setError(null)
    try {
      await onSubmit(values)
    } catch (err) {
      setError(getErrorMessage(err))
      const seconds = retryAfterOf(err)
      if (seconds) {
        setLockedEmail(values.email)
        startLock(seconds)
      }
    }
  }

  return (
    <Form form={form} onSubmit={handleSubmit} aria-busy={submitting}>
      {error && (
        <div
          role="alert"
          className="border-destructive/30 bg-destructive/10 text-destructive flex items-start gap-2 rounded-lg border px-3 py-2 text-sm"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
      {/* fieldset nativo: desabilitar via prop do RHF removeria os valores do envio */}
      <fieldset disabled={submitting} className="grid gap-5">
        <TextInput<LoginFormValues>
          name="email"
          label="E-mail"
          type="email"
          autoComplete="email"
          inputMode="email"
          autoFocus
          placeholder="seu@email.com"
          leftIcon={<Mail />}
        />
        <PasswordInput<LoginFormValues> name="password" label="Senha" placeholder="••••••••" leftIcon={<Lock />} />
        <Button type="submit" size="lg" className="mt-1 h-11 w-full font-semibold shadow-sm" disabled={submitting || locked}>
          {submitting && <Loader2 className="animate-spin" aria-hidden="true" />}
          {locked ? (
            <>
              <Timer aria-hidden="true" />
              Aguarde {formatCountdown(remaining)}
            </>
          ) : submitting ? (
            'Entrando...'
          ) : (
            'Entrar'
          )}
        </Button>
      </fieldset>
    </Form>
  )
}
