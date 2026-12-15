import type { PermissionCatalogResponse } from '@molas/shared'
import type { CheckboxGroupSection } from '@/components/form'

/** Catálogo de GET /api/permissions → seções de checkboxes por módulo. */
export function catalogSections(catalog: PermissionCatalogResponse): CheckboxGroupSection[] {
  return catalog.modules.map((m) => ({
    label: m.label,
    options: m.permissions.map((p) => ({ value: p.key, label: p.label })),
  }))
}
