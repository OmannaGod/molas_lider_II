import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AttachmentsDialog, type AttachmentItem } from '@/features/attachments/attachments-dialog'
import { renderWithClient } from '@/test/render-with-client'

const files: AttachmentItem[] = [
  { id: 'a1', fileName: 'boleto-nov.pdf', mimeType: 'application/pdf', size: 2048, createdAt: '2026-12-01T13:00:00.000Z', createdBy: { id: 'u', name: 'Ana' } },
  { id: 'a2', fileName: 'planilha.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', size: 10, createdAt: '', createdBy: null },
]

function setup(over: Partial<Parameters<typeof AttachmentsDialog>[0]> = {}) {
  const onUpload = vi.fn<(f: File, p: (n: number) => void) => Promise<void>>(() => Promise.resolve())
  const onRemove = vi.fn<(a: AttachmentItem) => Promise<void>>(() => Promise.resolve())
  renderWithClient(
    <AttachmentsDialog
      open
      onOpenChange={() => {}}
      title="Boleto · Parcela 2/3"
      attachments={files}
      max={5}
      urlFor={(a, inline) => `/f/${a.id}${inline ? '?inline=true' : ''}`}
      onUpload={onUpload}
      onRemove={onRemove}
      {...over}
    />,
  )
  return { onUpload, onRemove, user: userEvent.setup() }
}

describe('AttachmentsDialog', () => {
  it('lista com tamanho, quem enviou, visualizar (só pdf/imagem) e baixar', () => {
    setup()
    expect(screen.getByRole('dialog', { name: 'Boleto · Parcela 2/3' })).toBeInTheDocument()
    const list = screen.getByRole('list', { name: 'Arquivos' })
    const pdf = within(list).getByText('boleto-nov.pdf').closest('li')!
    expect(within(pdf).getByText(/2 KB · 01\/12\/2026 · Ana/)).toBeInTheDocument()
    expect(within(pdf).getByRole('link', { name: 'Visualizar boleto-nov.pdf' })).toHaveAttribute('href', '/f/a1?inline=true')
    expect(within(pdf).getByRole('link', { name: 'Visualizar boleto-nov.pdf' })).toHaveAttribute('target', '_blank')
    expect(within(pdf).getByRole('link', { name: 'Baixar boleto-nov.pdf' })).toHaveAttribute('href', '/f/a1')
    const xlsx = within(list).getByText('planilha.xlsx').closest('li')!
    expect(within(xlsx).queryByRole('link', { name: /Visualizar/ })).not.toBeInTheDocument()
    expect(screen.getByText('2/5')).toBeInTheDocument()
  })

  it('remover pede confirmação', async () => {
    const { user, onRemove } = setup()
    await user.click(screen.getByRole('button', { name: 'Remover boleto-nov.pdf' }))
    expect(onRemove).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Confirmar remoção' }))
    await waitFor(() => expect(onRemove).toHaveBeenCalledWith(files[0]))
  })

  it('envia arquivos válidos e mostra erro dos recusados', async () => {
    const { onUpload } = setup({ attachments: [] })
    const user = userEvent.setup({ applyAccept: false })
    expect(screen.getByText('Nenhum arquivo anexado ainda.')).toBeInTheDocument()
    await user.upload(screen.getByLabelText('Adicionar arquivos'), [new File(['x'], 'ok.png', { type: 'image/png' }), new File(['x'], 'virus.exe', { type: 'application/x-msdownload' })])
    await waitFor(() => expect(onUpload).toHaveBeenCalledTimes(1))
    expect(onUpload.mock.calls[0]?.[0].name).toBe('ok.png')
    expect(screen.getByText(/virus\.exe/).closest('li')).toHaveTextContent('Tipo não permitido')
  })

  it('erro no envio fica na linha do arquivo', async () => {
    const { user } = setup({ attachments: [], onUpload: () => Promise.reject(new Error('Falhou')) })
    await user.upload(screen.getByLabelText('Adicionar arquivos'), new File(['x'], 'a.pdf', { type: 'application/pdf' }))
    expect(await screen.findByText('Falhou')).toBeInTheDocument()
  })

  it('somente leitura: sem dropzone nem remover', () => {
    setup({ readOnly: true })
    expect(screen.queryByLabelText('Adicionar arquivos')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remover/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Baixar planilha.xlsx' })).toBeInTheDocument()
  })
})
