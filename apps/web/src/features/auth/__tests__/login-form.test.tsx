import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LoginForm } from '@/features/auth/login-form'
import { HttpError } from '@/lib/api'

describe('LoginForm', () => {
  it('valida e-mail e senha antes de enviar', async () => {
    const onSubmit = vi.fn<(v: { email: string; password: string }) => Promise<void>>()
    const user = userEvent.setup()
    render(<LoginForm onSubmit={onSubmit} />)
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('E-mail inválido')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('envia credenciais normalizadas e mostra carregando', async () => {
    let resolve!: () => void
    const onSubmit = vi.fn<(v: { email: string; password: string }) => Promise<void>>(
      () => new Promise<void>((r) => (resolve = r)),
    )
    const user = userEvent.setup()
    render(<LoginForm onSubmit={onSubmit} />)
    await user.type(screen.getByLabelText(/E-mail/), ' Ana@JB.com ')
    await user.type(screen.getByLabelText(/Senha/), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ email: 'ana@jb.com', password: 'segredo123' }))
    expect(screen.getByRole('button', { name: /Entrando/ })).toBeDisabled()
    resolve()
  })

  it('mostra erro amigável da API', async () => {
    const onSubmit = vi.fn<(v: { email: string; password: string }) => Promise<void>>(() =>
      Promise.reject(new HttpError({ status: 401, code: 'INVALID_EMAIL_OR_PASSWORD', message: 'E-mail ou senha inválidos.' })),
    )
    const user = userEvent.setup()
    render(<LoginForm onSubmit={onSubmit} />)
    await user.type(screen.getByLabelText(/E-mail/), 'ana@jb.com')
    await user.type(screen.getByLabelText(/Senha/), 'segredo123')
    await user.click(screen.getByRole('button', { name: 'Entrar' }))
    expect(await screen.findByText('E-mail ou senha inválidos.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
  })

  it('não tem link de cadastro', () => {
    render(<LoginForm onSubmit={vi.fn<(v: { email: string; password: string }) => Promise<void>>()} />)
    expect(screen.queryByText(/cadastr|criar conta/i)).not.toBeInTheDocument()
  })

  it('429: mostra a mensagem e bloqueia o botão com contagem regressiva', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const onSubmit = vi.fn<(v: { email: string; password: string }) => Promise<void>>(() =>
        Promise.reject(
          new HttpError({ status: 429, code: 'RATE_LIMITED', message: 'Muitas tentativas. Tente novamente em 1 minuto.', details: { retryAfterSeconds: 65 } }),
        ),
      )
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(<LoginForm onSubmit={onSubmit} />)
      await user.type(screen.getByLabelText(/E-mail/), 'ana@jb.com')
      await user.type(screen.getByLabelText(/Senha/), 'segredo123')
      await user.click(screen.getByRole('button', { name: 'Entrar' }))
      expect(await screen.findByText('Muitas tentativas. Tente novamente em 1 minuto.')).toBeInTheDocument()
      const button = screen.getByRole('button', { name: /Aguarde 1:05/ })
      expect(button).toBeDisabled()
      await act(() => vi.advanceTimersByTimeAsync(10_000))
      expect(screen.getByRole('button', { name: /Aguarde 0:55/ })).toBeDisabled()
      // O bloqueio é por e-mail: trocar o e-mail libera o botão; voltar ao e-mail bloqueado trava de novo.
      await user.type(screen.getByLabelText(/E-mail/), 'x')
      expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
      await user.type(screen.getByLabelText(/E-mail/), '{Backspace}')
      expect(screen.getByRole('button', { name: /Aguarde/ })).toBeDisabled()
      await act(() => vi.advanceTimersByTimeAsync(56_000))
      expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled()
    } finally {
      vi.useRealTimers()
    }
  })
})
