import type { QueryClient } from '@tanstack/react-query'
import { HeadContent, Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { getErrorMessage } from '@/lib/api'
import { headTitle } from '@/lib/title'

export interface RouterContext {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: headTitle(),
  component: RootLayout,
  notFoundComponent: NotFound,
  errorComponent: ({ error, reset }) => <RootError message={getErrorMessage(error)} onRetry={reset} />,
})

function RootLayout() {
  return (
    <TooltipProvider>
      <HeadContent />
      <Outlet />
      <Toaster richColors position="top-right" />
    </TooltipProvider>
  )
}

function CenterMessage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="bg-muted/40 grid min-h-svh place-items-center p-6 text-center">
      <div className="grid max-w-md gap-3">
        <h1 className="text-neutral-800 text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  )
}

function NotFound() {
  return (
    <CenterMessage title="Página não encontrada">
      <p className="text-muted-foreground">O endereço acessado não existe.</p>
      <Button asChild>
        <Link to="/">Voltar ao início</Link>
      </Button>
    </CenterMessage>
  )
}

function RootError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <CenterMessage title="Não foi possível carregar">
      <p className="text-muted-foreground">{message}</p>
      <Button onClick={() => (onRetry(), window.location.reload())}>Tentar de novo</Button>
    </CenterMessage>
  )
}
