import { render, screen } from '@testing-library/react'
import { LoginPage } from '@/features/auth/login-page'

describe('LoginPage', () => {
  it('mostra a marca do software (omanna) e os textos do login', () => {
    render(<LoginPage onSubmit={vi.fn<() => Promise<void>>()} />)
    expect(screen.getAllByText('omanna').length).toBeGreaterThan(0)
    expect(screen.getAllByText('provisão de software').length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Entrar na sua conta' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Gestão completa para sua oficina.' })).toBeInTheDocument()
    expect(screen.getByText(new RegExp(`© ${new Date().getFullYear()} Omanna`))).toBeInTheDocument()
    expect(screen.queryByText(/Molas Silva/i)).not.toBeInTheDocument()
  })

  it('alterna mostrar/ocultar senha', async () => {
    const { default: userEvent } = await import('@testing-library/user-event')
    const ue = userEvent.setup()
    render(<LoginPage onSubmit={vi.fn<() => Promise<void>>()} />)
    const senha = screen.getByLabelText('Senha')
    expect(senha).toHaveAttribute('type', 'password')
    await ue.click(screen.getByRole('button', { name: 'Mostrar senha' }))
    expect(senha).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Ocultar senha' })).toHaveAttribute('aria-pressed', 'true')
  })
})
