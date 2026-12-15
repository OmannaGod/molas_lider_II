import { fireEvent, screen, waitFor } from '@testing-library/react'
import { z } from 'zod'
import { FileInput, type UploadFn, type UploadedFile } from '@/components/form'
import { renderForm } from '@/test/render-form'

const schema = z.object({ anexos: z.array(z.any()) })
const file = (name: string, size: number, type: string) =>
  new File([new Uint8Array(size)], name, { type })

function drop(files: File[]) {
  fireEvent.drop(screen.getByTestId('file-dropzone'), { dataTransfer: { files, types: ['Files'] } })
}

describe('FileInput', () => {
  it('seleção por clique: sem onUpload, o valor é File[]', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { anexos: [] },
      children: <FileInput name="anexos" label="Anexos" multiple />,
    })
    const f = file('nota.pdf', 1000, 'application/pdf')
    await user.upload(screen.getByLabelText('Anexos'), f)
    expect(screen.getByText('nota.pdf')).toBeInTheDocument()
    expect(screen.getByText('1.000 B')).toBeInTheDocument()
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0].anexos).toEqual([f]))
  })

  it('arquivo maior que o limite mostra erro e não entra no valor', async () => {
    const { submit, onSubmit } = renderForm({
      schema,
      defaultValues: { anexos: [] },
      children: <FileInput name="anexos" label="Anexos" maxSize={1024} />,
    })
    drop([file('grande.png', 4096, 'image/png')])
    expect(await screen.findByText('Arquivo maior que 1 KB')).toBeInTheDocument()
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0].anexos).toEqual([]))
  })

  it('tipo não aceito mostra erro', async () => {
    renderForm({
      schema,
      defaultValues: { anexos: [] },
      children: <FileInput name="anexos" label="Anexos" accept={['image/*', '.pdf']} />,
    })
    drop([file('planilha.xlsx', 10, 'application/vnd.ms-excel')])
    expect(await screen.findByText('Tipo de arquivo não permitido')).toBeInTheDocument()
  })

  it('com onUpload: mostra progresso e guarda UploadedFile', async () => {
    let finish!: (f: UploadedFile) => void
    const onUpload = vi.fn<UploadFn>((_f, onProgress) => {
      onProgress(40)
      return new Promise<UploadedFile>((res) => (finish = res))
    })
    const { submit, onSubmit } = renderForm({
      schema,
      defaultValues: { anexos: [] },
      children: <FileInput name="anexos" label="Anexos" onUpload={onUpload} />,
    })
    drop([file('foto.jpg', 10, 'image/jpeg')])
    const bar = await screen.findByRole('progressbar', { name: 'Enviando foto.jpg' })
    expect(bar).toHaveAttribute('aria-valuenow', '40')
    finish({ id: 'a1', name: 'foto.jpg', size: 10, type: 'image/jpeg' })
    await waitFor(() => expect(screen.queryByRole('progressbar')).not.toBeInTheDocument())
    await submit()
    await waitFor(() =>
      expect(onSubmit.mock.calls[0][0].anexos).toEqual([{ id: 'a1', name: 'foto.jpg', size: 10, type: 'image/jpeg' }]),
    )
  })

  it('erro no upload aparece no item e pode remover', async () => {
    const onUpload = vi.fn<UploadFn>(() => Promise.reject(new Error('Falha no servidor')))
    const { user } = renderForm({
      schema,
      defaultValues: { anexos: [] },
      children: <FileInput name="anexos" label="Anexos" onUpload={onUpload} />,
    })
    drop([file('doc.pdf', 10, 'application/pdf')])
    expect(await screen.findByText('Falha no servidor')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remover doc.pdf' }))
    expect(screen.queryByText('doc.pdf')).not.toBeInTheDocument()
  })

  it('modo único substitui o arquivo anterior', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { anexos: [] },
      children: <FileInput name="anexos" label="Anexos" />,
    })
    const a = file('a.pdf', 1, 'application/pdf')
    const b = file('b.pdf', 1, 'application/pdf')
    await user.upload(screen.getByLabelText('Anexos'), a)
    await user.upload(screen.getByLabelText('Anexos'), b)
    expect(screen.queryByText('a.pdf')).not.toBeInTheDocument()
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0].anexos).toEqual([b]))
  })

  it('remover tira do valor', async () => {
    const { user, submit, onSubmit } = renderForm({
      schema,
      defaultValues: { anexos: [] },
      children: <FileInput name="anexos" label="Anexos" multiple />,
    })
    await user.upload(screen.getByLabelText('Anexos'), [file('a.pdf', 1, 'application/pdf'), file('b.pdf', 1, 'application/pdf')])
    await user.click(screen.getByRole('button', { name: 'Remover a.pdf' }))
    await submit()
    await waitFor(() => expect(onSubmit.mock.calls[0][0].anexos.map((f: File) => f.name)).toEqual(['b.pdf']))
  })

  it('limite de quantidade de arquivos', async () => {
    renderForm({
      schema,
      defaultValues: { anexos: [] },
      children: <FileInput name="anexos" label="Anexos" multiple maxFiles={1} />,
    })
    drop([file('a.pdf', 1, 'application/pdf'), file('b.pdf', 1, 'application/pdf')])
    expect(await screen.findByText('Limite de 1 arquivo atingido')).toBeInTheDocument()
  })
})
