/** Nó genérico de árvore (ex.: categorias > subcategorias). */
export interface TreeNode {
  id: string
  label: string
  inactive?: boolean
  children?: TreeNode[]
}

export interface FlatTreeRow {
  node: TreeNode
  depth: number
  isLeaf: boolean
  /** Rótulos do topo até o nó. */
  path: string[]
}

/** Achata a árvore em ordem de exibição (pré-ordem). */
export function flattenTree(nodes: TreeNode[], depth = 0, parentPath: string[] = []): FlatTreeRow[] {
  return nodes.flatMap((node) => {
    const path = [...parentPath, node.label]
    const children = node.children ?? []
    return [{ node, depth, isLeaf: children.length === 0, path }, ...flattenTree(children, depth + 1, path)]
  })
}

/** Caminho de rótulos até o nó, ou null. */
export function findPath(nodes: TreeNode[], id: string): string[] | null {
  return flattenTree(nodes).find((r) => r.node.id === id)?.path ?? null
}

/**
 * Mantém só os nós aceitos. Um nó recusado leva os filhos junto, e um pai que fica
 * sem filhos some (não vira folha selecionável por engano).
 */
export function filterTree(nodes: TreeNode[], keep: (node: TreeNode) => boolean): TreeNode[] {
  return nodes.filter(keep).flatMap((node) => {
    if (!node.children?.length) return [node]
    const children = filterTree(node.children, keep)
    return children.length ? [{ ...node, children }] : []
  })
}

export const PATH_SEPARATOR = ' › '
