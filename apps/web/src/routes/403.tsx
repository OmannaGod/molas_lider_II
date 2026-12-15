import { Link, createFileRoute } from '@tanstack/react-router'
import { ShieldX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { headTitle } from '@/lib/title'

export const Route = createFileRoute('/403')({
  head: headTitle('Acesso negado'),
  component: ForbiddenPage,
})

function ForbiddenPage() {
  return (
    <main className="bg-muted/40 grid min-h-svh place-items-center p-6 text-center">
      <div className="grid max-w-md justify-items-center gap-4">
        <div className="bg-danger/10 text-danger grid size-16 place-items-center rounded-full">
          <ShieldX className="size-8" aria-hidden="true" />
        </div>
        <h1 className="text-neutral-800 text-2xl font-bold">Acesso negado</h1>
        <p className="text-muted-foreground">Você não tem permissão para acessar esta página. Fale com o administrador se precisar de acesso.</p>
        <Button asChild>
          <Link to="/">Voltar ao início</Link>
        </Button>
      </div>
    </main>
  )
}
