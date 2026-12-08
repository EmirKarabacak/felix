// Toplu talepler: open material and sarf requests grouped across projects, so
// Satın alma sees one line per item ("2" küresel vana · AISI 316L: 12 adet,
// 3 proje"). No runtime imports from the app, so scripts/unit-malzeme.ts can test it.
import type { Talep } from './workshop'
import { fold } from './malzemeAra'

export type TalepGrubu = {
  /** malzeme_id (or the folded typed text) plus the folded kalite. */
  key: string
  /** The material's name, as the first request wrote it. */
  ad: string
  kalite: string | null
  /** The group's requests, oldest first. */
  talepler: Talep[]
  /** How many different projects ask for it. */
  projeSayisi: number
  /** "8 adet" when every quantity is a number with the same unit; otherwise null. */
  toplam: string | null
}

const isGroupable = (tl: Talep) => (tl.kind === 'malzeme' || tl.kind === 'sarf') && (tl.status === 'acik' || tl.status === 'siparis')

/** Open malzeme and sarf requests in the list; the rest (çizim, closed) stay as they are. */
export function groupableTalepler(talepler: Talep[]): Talep[] {
  return talepler.filter(isGroupable)
}

/** "4 adet" → 4, "adet"; "2,5 m" → 2.5, "m"; anything else → null. */
function parseMiktar(text: string | null): { amount: number; unit: string } | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(.*?)\s*$/.exec(text ?? '')
  if (!m) return null
  return { amount: Number(m[1].replace(',', '.')), unit: m[2] }
}

/** 8 → "8", 2.5 → "2,5": the Turkish decimal comma. */
function amountText(n: number): string {
  return String(Math.round(n * 1000) / 1000).replace('.', ',')
}

function total(talepler: Talep[]): string | null {
  const parsed = talepler.map((tl) => parseMiktar(tl.quantity))
  if (parsed.some((p) => !p)) return null
  const unit = parsed[0]!.unit
  if (parsed.some((p) => fold(p!.unit) !== fold(unit))) return null
  const sum = parsed.reduce((s, p) => s + p!.amount, 0)
  return [amountText(sum), unit].filter(Boolean).join(' ')
}

/** Open malzeme and sarf requests grouped by item and kalite, by name. */
export function groupTalepler(talepler: Talep[]): TalepGrubu[] {
  const groups = new Map<string, Talep[]>()
  for (const tl of talepler) {
    if (!isGroupable(tl)) continue
    const item = tl.malzeme_id ?? `yazilan:${fold(tl.material ?? '')}`
    const key = `${item}|${fold(tl.kalite ?? '')}`
    const list = groups.get(key)
    if (list) list.push(tl)
    else groups.set(key, [tl])
  }
  return [...groups.entries()]
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => a.created_at.localeCompare(b.created_at))
      return {
        key,
        ad: sorted[0].material ?? '',
        kalite: sorted[0].kalite ?? null,
        talepler: sorted,
        projeSayisi: new Set(sorted.map((tl) => tl.project_id)).size,
        toplam: total(sorted),
      }
    })
    .sort((a, b) => a.ad.localeCompare(b.ad, 'tr') || (a.kalite ?? '').localeCompare(b.kalite ?? '', 'tr'))
}
