import { type TreeNode, filterTree, findPath, flattenTree } from '@/lib/tree'

const tree: TreeNode[] = [
  {
    id: 'insumos',
    label: 'Insumos',
    children: [
      { id: 'cozinha', label: 'Cozinha', children: [{ id: 'proteina', label: 'Proteína' }, { id: 'hortifruti', label: 'Hortifruti' }] },
      { id: 'bebidas', label: 'Bebidas' },
    ],
  },
  { id: 'aluguel', label: 'Aluguel' },
  { id: 'velha', label: 'Antiga', inactive: true },
]

describe('flattenTree', () => {
  it('achata com profundidade, folha e caminho', () => {
    const rows = flattenTree(tree)
    expect(rows.map((r) => `${r.depth}:${r.node.id}:${r.isLeaf ? 'F' : 'P'}`)).toEqual([
      '0:insumos:P',
      '1:cozinha:P',
      '2:proteina:F',
      '2:hortifruti:F',
      '1:bebidas:F',
      '0:aluguel:F',
      '0:velha:F',
    ])
    expect(rows[2].path).toEqual(['Insumos', 'Cozinha', 'Proteína'])
  })
})

describe('findPath', () => {
  it('caminho até o nó', () => expect(findPath(tree, 'proteina')).toEqual(['Insumos', 'Cozinha', 'Proteína']))
  it('inexistente', () => expect(findPath(tree, 'x')).toBeNull())
})

describe('filterTree', () => {
  it('remove inativos e ramos vazios', () => {
    const t = filterTree(tree, (n) => !n.inactive)
    expect(flattenTree(t).map((r) => r.node.id)).not.toContain('velha')
  })
  it('pai inativo leva os filhos junto', () => {
    const t = filterTree([{ id: 'p', label: 'P', inactive: true, children: [{ id: 'f', label: 'F' }] }], (n) => !n.inactive)
    expect(t).toEqual([])
  })
  it('pai que fica sem filhos ativos some', () => {
    const t = filterTree([{ id: 'p', label: 'P', children: [{ id: 'f', label: 'F', inactive: true }] }], (n) => !n.inactive)
    expect(t).toEqual([])
  })
})
