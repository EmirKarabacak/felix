import { fold } from './malzemeAra'
import type { Project } from './workshop'

/** How Projeler is sorted (launch update). */
export type Sirala = 'teslim' | 'yeni' | 'ad'
export const SIRALAR: Sirala[] = ['teslim', 'yeni', 'ad']

const byName = (a: Project, b: Project) => a.name.localeCompare(b.name, 'tr')

/**
 * teslim: nearest delivery date first, projects without one last.
 * yeni: newest first; for finished projects, the latest finished.
 * ad: A to Z.
 */
export function sortProjects(
  list: Project[],
  mode: Sirala,
  lastFinished: (projectId: string) => string | null,
  finished: boolean,
): Project[] {
  const out = [...list]
  if (mode === 'ad') return out.sort(byName)
  if (mode === 'teslim')
    return out.sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || byName(a, b))
  const when = (p: Project) => (finished ? (lastFinished(p.id) ?? p.created_at) : p.created_at)
  return out.sort((a, b) => when(b).localeCompare(when(a)) || byName(a, b))
}

/** One company (or all, with null), and a search over name, code and company. */
export function filterProjects(
  list: Project[],
  firmaId: string | null,
  query: string,
  companyName: (id: string | null) => string | undefined,
): Project[] {
  const words = fold(query).split(' ').filter(Boolean)
  return list.filter((p) => {
    if (firmaId && p.company_id !== firmaId) return false
    if (words.length === 0) return true
    const text = fold(`${p.name} ${p.code ?? ''} ${companyName(p.company_id) ?? ''}`)
    return words.every((w) => text.includes(w))
  })
}

/** A choice kept on this device; the fallback when nothing (valid) is stored. */
export function readChoice<T extends string>(key: string, allowed: readonly T[] | null, fallback: T): T {
  try {
    const value = localStorage.getItem(key)
    if (value === null) return fallback
    return allowed === null || allowed.includes(value as T) ? (value as T) : fallback
  } catch {
    return fallback
  }
}

export function saveChoice(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not being able to remember the choice is harmless.
  }
}
