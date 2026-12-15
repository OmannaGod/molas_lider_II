export const APP_NAME = 'Molas Líder'

/** Título da aba: "Página | Molas Líder". */
export const pageTitle = (page?: string) => (page ? `${page} | ${APP_NAME}` : APP_NAME)

/** Atalho para `head` das rotas do TanStack Router. */
export const headTitle = (page?: string) => () => ({ meta: [{ title: pageTitle(page) }] })
