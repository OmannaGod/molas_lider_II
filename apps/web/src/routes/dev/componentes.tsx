import { zodResolver } from '@hookform/resolvers/zod'
import { createFileRoute, notFound } from '@tanstack/react-router'
import { Lock, Mail, Search, User } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import {
  CurrencyInput,
  DateInput,
  FileInput,
  Form,
  MultiSelect,
  type Option,
  PasswordInput,
  Select,
  TextArea,
  TextInput,
  TimeInput,
  TreeSelect,
  type UploadFn,
  zDate,
} from '@/components/form'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

// Página de vitrine dos componentes de formulário — disponível só em desenvolvimento.
export const Route = createFileRoute('/dev/componentes')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound()
  },
  component: ComponentesPage,
})

const peixes: Option[] = [
  { value: 'tilapia', label: 'Tilápia' },
  { value: 'salmao', label: 'Salmão' },
  { value: 'pescada', label: 'Pescada amarela' },
  { value: 'camarao', label: 'Camarão' },
  { value: 'lula', label: 'Lula' },
  { value: 'polvo', label: 'Polvo (em falta)', disabled: true },
]

/** Exemplo de árvore de 2 níveis (categoria > subcategoria). */
const categoriasExemplo = [
  { id: 'insumos', label: 'Insumos', children: [{ id: 'proteina', label: 'Proteína' }, { id: 'hortifruti', label: 'Hortifruti' }, { id: 'bebidas', label: 'Bebidas' }] },
  { id: 'fixas', label: 'Despesas fixas', children: [{ id: 'aluguel', label: 'Aluguel' }, { id: 'energia', label: 'Energia' }] },
]

const hoje = new Date()
const limite = new Date(hoje.getFullYear(), hoje.getMonth() + 3, hoje.getDate())

const schema = z.object({
  nome: z.string().trim().min(3, 'Informe ao menos 3 caracteres'),
  email: z.email('E-mail inválido'),
  senha: z.string().min(8, 'A senha deve ter ao menos 8 caracteres'),
  busca: z.string().optional(),
  observacoes: z.string().max(200, 'Máximo de 200 caracteres').optional(),
  peixe: z.string().min(1, 'Escolha um peixe'),
  acompanhamentos: z.array(z.string()).min(1, 'Escolha ao menos um').max(3, 'No máximo 3'),
  data: zDate({ min: hoje, max: limite }),
  hora: z.string().regex(/^\d{2}:\d{2}$/, 'Informe a hora'),
  anexos: z.array(z.any()).min(1, 'Envie ao menos um arquivo'),
  foto: z.array(z.any()),
  valor: z.string().min(1, 'Informe o valor'),
  categoria: z.string().min(1, 'Selecione uma categoria'),
})

type FormValues = z.input<typeof schema>
type FormOutput = z.output<typeof schema>

/** MOCK de upload: simula progresso; arquivos com "erro" no nome falham. */
const mockUpload: UploadFn = (file, onProgress, signal) =>
  new Promise((resolve, reject) => {
    let pct = 0
    const timer = setInterval(() => {
      pct += 20
      onProgress(pct)
      if (pct < 100) return
      clearInterval(timer)
      if (file.name.toLowerCase().includes('erro')) reject(new Error('Falha simulada no envio'))
      else resolve({ id: crypto.randomUUID(), name: file.name, size: file.size, type: file.type })
    }, 300)
    signal.addEventListener('abort', () => clearInterval(timer))
  })

function ComponentesPage() {
  const [enviado, setEnviado] = useState<FormOutput | null>(null)
  const form = useForm<FormValues, unknown, FormOutput>({
    resolver: zodResolver(schema),
    defaultValues: {
      nome: '',
      email: '',
      senha: '',
      busca: '',
      observacoes: '',
      peixe: '',
      acompanhamentos: [],
      data: null,
      hora: '',
      anexos: [],
      foto: [],
      valor: '',
      categoria: '',
    },
  })

  return (
    <div className="bg-muted/40 min-h-svh px-4 py-8">
      <div className="mx-auto grid max-w-3xl gap-6">
        <header>
          <p className="text-primary text-sm font-semibold tracking-wide uppercase">Dev</p>
          <h1 className="text-neutral-800 text-3xl font-bold">Componentes de formulário</h1>
          <p className="text-muted-foreground">
            Biblioteca em <code>src/components/form</code> — react-hook-form + zod. Envie vazio para ver as validações.
          </p>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Formulário de exemplo</CardTitle>
            <CardDescription>Todos os campos, validados por zod.</CardDescription>
          </CardHeader>
          <CardContent>
            <Form form={form} onSubmit={setEnviado} className="grid gap-5 sm:grid-cols-2">
              <TextInput<FormValues> name="nome" label="Nome" required leftIcon={<User />} placeholder="Seu nome" />
              <TextInput<FormValues>
                name="email"
                label="E-mail"
                type="email"
                required
                leftIcon={<Mail />}
                placeholder="voce@exemplo.com"
                autoComplete="email"
              />
              <PasswordInput<FormValues>
                name="senha"
                label="Senha"
                required
                leftIcon={<Lock />}
                description="Mínimo de 8 caracteres."
                autoComplete="new-password"
              />
              <TextInput<FormValues> name="busca" label="Busca (carregando)" leftIcon={<Search />} loading placeholder="Buscando..." />
              <TextArea<FormValues>
                name="observacoes"
                label="Observações"
                maxLength={200}
                showCount
                placeholder="Cresce conforme você digita"
                className="sm:col-span-2"
              />
              <Select<FormValues> name="peixe" label="Peixe" required options={peixes} searchable clearable />
              <MultiSelect<FormValues>
                name="acompanhamentos"
                label="Acompanhamentos"
                required
                options={[
                  { value: 'arroz', label: 'Arroz' },
                  { value: 'feijao', label: 'Feijão' },
                  { value: 'farofa', label: 'Farofa' },
                  { value: 'salada', label: 'Salada' },
                  { value: 'pirao', label: 'Pirão' },
                ]}
                max={3}
                selectAll
                description="Até 3 itens."
              />
              <DateInput<FormValues>
                name="data"
                label="Data da reserva"
                required
                min={hoje}
                max={limite}
                description="Entre hoje e os próximos 3 meses."
              />
              <TimeInput<FormValues> name="hora" label="Hora" required step={15} min="11:00" max="23:00" />
              <CurrencyInput<FormValues> name="valor" label="Valor" required description='Envia string decimal (ex.: "1234.56").' />
              <TreeSelect<FormValues>
                name="categoria"
                label="Categoria (2 níveis)"
                required
                nodes={categoriasExemplo}
                clearable
                description="Só subcategorias podem ser escolhidas."
              />
              <FileInput<FormValues>
                name="anexos"
                label="Anexos (upload simulado)"
                required
                multiple
                maxFiles={5}
                maxSize={5 * 1024 * 1024}
                accept={['image/*', '.pdf', '.xlsx', '.docx']}
                onUpload={mockUpload}
                description='Arquivos com "erro" no nome simulam falha no envio.'
                className="sm:col-span-2"
              />
              <FileInput<FormValues>
                name="foto"
                label="Foto (único, sem upload)"
                accept={['image/*']}
                maxSize={2 * 1024 * 1024}
              />
              <TextInput<FormValues> name="busca" label="Desabilitado" disabled placeholder="Campo desabilitado" />
              <div className="flex gap-3 sm:col-span-2">
                <Button type="submit">Enviar</Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    form.reset()
                    setEnviado(null)
                  }}
                >
                  Limpar
                </Button>
              </div>
            </Form>
          </CardContent>
        </Card>

        {enviado && (
          <Card>
            <CardHeader>
              <CardTitle>Valores enviados</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="bg-muted overflow-auto rounded-md p-4 text-xs">{JSON.stringify(enviado, null, 2)}</pre>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
