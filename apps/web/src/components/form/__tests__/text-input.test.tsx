import { screen, waitFor } from '@testing-library/react'
import { Mail } from 'lucide-react'
import { z } from 'zod'
import { PasswordInput, TextInput } from '@/components/form'
import { renderForm } from '@/test/render-form'

const schema = z.object({ email: z.email('E-mail inválido') })

describe('TextInput', () => {
  it('aplica a máscara de format enquanto digita', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema: z.object({ cep: z.string() }),
      children: <TextInput name="cep" label="CEP" format={(v) => v.replace(/\D/g, '').replace(/^(\d{5})(\d)/, '$1-$2').slice(0, 9)} />,
    })
    await user.type(screen.getByLabelText('CEP'), '01310a100')
    expect(screen.getByLabelText('CEP')).toHaveValue('01310-100')
    await submit()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toEqual({ cep: '01310-100' })
  })

  it('liga a label ao input e envia o valor digitado', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      children: <TextInput name="email" label="E-mail" />,
    })
    await user.type(screen.getByLabelText('E-mail'), 'a@b.com')
    await submit()
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toEqual({ email: 'a@b.com' })
  })

  it('mostra erro do zod e marca aria-invalid', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      children: <TextInput name="email" label="E-mail" />,
    })
    await user.type(screen.getByLabelText('E-mail'), 'xx')
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail inválido')
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-invalid', 'true')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('mostra asterisco quando obrigatório e descrição ligada por aria-describedby', () => {
    renderForm({
      schema,
      children: <TextInput name="email" label="E-mail" required description="Seu e-mail de acesso" />,
    })
    expect(screen.getByText('*')).toBeInTheDocument()
    const input = screen.getByLabelText(/E-mail/)
    const descId = input.getAttribute('aria-describedby')!
    expect(document.getElementById(descId.split(' ')[0])).toHaveTextContent('Seu e-mail de acesso')
    expect(input).toBeRequired()
  })

  it('desabilitado e carregando', () => {
    renderForm({
      schema,
      children: <TextInput name="email" label="E-mail" disabled loading leftIcon={<Mail data-testid="icon" />} />,
    })
    expect(screen.getByLabelText('E-mail')).toBeDisabled()
    expect(screen.getByLabelText('E-mail')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByTestId('icon')).toBeInTheDocument()
  })
})

describe('hideLabel', () => {
  it('mantém o nome acessível com o rótulo só para leitor de tela', () => {
    renderForm({ schema, children: <TextInput name="email" label="E-mail" hideLabel /> })
    expect(screen.getByLabelText('E-mail')).toBeInTheDocument()
    expect(screen.getByText('E-mail')).toHaveClass('sr-only')
  })
})

describe('PasswordInput', () => {
  it('alterna mostrar/ocultar senha', async () => {
    const { user } = renderForm({
      schema: z.object({ password: z.string().min(1) }),
      children: <PasswordInput name="password" label="Senha" />,
    })
    const input = screen.getByLabelText('Senha')
    expect(input).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Mostrar senha' }))
    expect(input).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Ocultar senha' }))
    expect(input).toHaveAttribute('type', 'password')
  })
})
