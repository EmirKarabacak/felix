import type { Malzeme } from './malzemeAra'
import { supabase } from './supabase'

export { fold, searchMalzeme, type Malzeme, type MalzemeListe } from './malzemeAra'

/**
 * The launch update's calls (0012): material lists, Kopyala and Geri bildirim.
 * The material list is big (about 1,500 items) and rarely changes, so it is
 * read once when first needed, not with every 30-second refresh.
 */

let cache: Promise<Malzeme[]> | null = null

/** Every item of both lists, sorted by name. Read once per page load. */
export function loadMalzemeler(): Promise<Malzeme[]> {
  if (!cache) {
    cache = (async () => {
      const rows: Malzeme[] = []
      // PostgREST hands out at most 1,000 rows at a time.
      for (let from = 0; from < 50_000; from += 1000) {
        const { data, error } = await supabase
          .from('malzemeler')
          .select('id, liste, kod, ad, kategori, alt_grup, teknik, kaliteler, birim')
          .order('ad')
          .order('id')
          .range(from, from + 999)
        if (error) throw error
        rows.push(...((data ?? []) as Malzeme[]))
        if (!data || data.length < 1000) break
      }
      return rows.sort((a, b) => a.ad.localeCompare(b.ad, 'tr'))
    })()
    cache.catch(() => {
      cache = null
    })
  }
  return cache
}

/** After an item is added, changed or removed. */
export function invalidateMalzemeler() {
  cache = null
}

/** "4 adet" from an amount and a unit. */
export const miktarText = (amount: string, birim: string) => [amount.trim(), birim.trim()].filter(Boolean).join(' ')

// ---- Kopyala ----

/** A new project with the same steps and people; returns its id. */
export function projeKopyala(projectId: string) {
  return supabase.rpc('proje_kopyala', { p_project_id: projectId })
}

// ---- Geri bildirim ----

export type GeriBildirim = {
  id: string
  user_id: string
  mesaj: string
  created_at: string
  cozuldu_at: string | null
  cozuldu_by: string | null
}

export function geriBildirimGonder(mesaj: string) {
  return supabase.from('geri_bildirimler').insert({ mesaj: mesaj.trim() })
}

/** Mine, or for Genel Müdür and IT everyone's, newest first. */
export async function loadGeriBildirimler(): Promise<{ rows: GeriBildirim[]; error: unknown }> {
  const { data, error } = await supabase
    .from('geri_bildirimler')
    .select('id, user_id, mesaj, created_at, cozuldu_at, cozuldu_by')
    .order('created_at', { ascending: false })
  return { rows: (data ?? []) as GeriBildirim[], error }
}

export function geriBildirimCozuldu(id: string, cozuldu = true) {
  return supabase.rpc('geri_bildirim_cozuldu', { p_id: id, p_cozuldu: cozuldu })
}
