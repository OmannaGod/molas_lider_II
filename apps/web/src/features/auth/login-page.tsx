import type { LoginInput } from '@molas/shared'
import { OmannaLogo } from '@/components/brand/omanna-logo'
import { LoginForm } from './login-form'
import { ManaRain } from './mana-rain'

const ANO_ATUAL = new Date().getFullYear()

interface LoginPageProps {
  onSubmit: (values: LoginInput) => Promise<void>
}

/** Tela de login (visual do postomolas): painel com gradiente à esquerda (lg+) e formulário à direita. */
export function LoginPage({ onSubmit }: LoginPageProps) {
  return (
    <div className="flex min-h-dvh md:min-h-screen">
      {/* Painel esquerdo */}
      <div className="from-brand-900 via-brand-800 to-brand-700 relative hidden flex-col overflow-hidden bg-linear-145 p-10 lg:flex lg:w-1/2">
        <ManaRain />
        <div
          aria-hidden="true"
          className="from-brand-500/18 pointer-events-none absolute -top-20 -right-20 size-96 rounded-full bg-radial to-transparent to-70%"
        />
        <div
          aria-hidden="true"
          className="from-brand-400/14 pointer-events-none absolute -bottom-28 -left-12 size-80 rounded-full bg-radial to-transparent to-70%"
        />

        <div className="relative z-10">
          <OmannaLogo white />
        </div>

        <div className="relative z-10 flex flex-1 flex-col justify-center">
          <h1 className="font-display max-w-xs text-4xl leading-tight font-bold text-white">Gestão completa para sua oficina.</h1>
          <p className="text-brand-200 mt-4 max-w-xs text-sm leading-relaxed">
            Controle ordens de serviço, clientes e financeiro em um único lugar.
          </p>
        </div>

        <p className="text-brand-600 relative z-10 text-xs">
          © {ANO_ATUAL} Omanna
        </p>
      </div>

      {/* Painel direito */}
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center bg-white p-8 max-md:justify-start max-md:p-6 max-md:pt-12 max-md:pb-16">
        <div className="mb-10 flex max-md:mb-8 lg:hidden">
          <OmannaLogo />
        </div>

        <div className="w-full max-w-[400px]">
          <div className="mb-8">
            <h2 className="font-display m-0 text-2xl font-semibold tracking-tight text-neutral-800">Entrar na sua conta</h2>
            <p className="m-0 mt-1.5 text-sm text-neutral-500">Acesse o painel de gestão da sua oficina.</p>
          </div>

          <LoginForm onSubmit={onSubmit} />

          <div className="mt-6 border-t border-neutral-100 pt-5 text-center text-xs leading-relaxed text-neutral-400">
            Ao entrar, você concorda com nossos{' '}
            <a href="#" className="text-brand-500 hover:text-brand-600 no-underline hover:underline">
              Termos de Uso
            </a>{' '}
            e{' '}
            <a href="#" className="text-brand-500 hover:text-brand-600 no-underline hover:underline">
              Privacidade
            </a>
            .
          </div>
        </div>
      </div>

      <div className="fixed right-3 bottom-3 text-[11px] tracking-wider text-neutral-400">v{__APP_VERSION__}</div>
    </div>
  )
}
