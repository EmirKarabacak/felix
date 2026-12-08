// Searching the material list. No imports, so scripts/unit-launch.ts can test it.

export type MalzemeListe = 'malzeme' | 'sarf'

export type Malzeme = {
  id: string
  liste: MalzemeListe
  kod: string | null
  ad: string
  kategori: string | null
  alt_grup: string | null
  teknik: string | null
  /** Qualities the worker picks from, e.g. ["AISI 304", "AISI 316L"]; empty when none. */
  kaliteler: string[]
  birim: string
}

/** Lower case, Turkish letters folded, inch marks and extra spaces dropped. */
export function fold(text: string): string {
  return text
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşü]/g, (c) => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' })[c] ?? c)
    .replace(/["'”″]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Items where every typed word appears in the name, code or technical text.
 * Items whose name has the words at the start of its words come first.
 */
export function searchMalzeme(list: Malzeme[], query: string, limit = 30): Malzeme[] {
  const words = fold(query).split(' ').filter(Boolean)
  if (words.length === 0) return []
  const scored: { m: Malzeme; score: number }[] = []
  for (const m of list) {
    const name = fold(m.ad)
    const all = `${name} ${fold(m.kod ?? '')} ${fold(m.teknik ?? '')}`
    if (!words.every((w) => all.includes(w))) continue
    const nameWords = name.split(' ')
    let score = 0
    for (const w of words) {
      if (nameWords.some((n) => n === w)) score += 3
      else if (nameWords.some((n) => n.startsWith(w))) score += 2
      else if (name.includes(w)) score += 1
    }
    if (name.startsWith(words[0])) score += 2
    scored.push({ m, score })
  }
  return scored
    .sort((a, b) => b.score - a.score || a.m.ad.length - b.m.ad.length || a.m.ad.localeCompare(b.m.ad, 'tr'))
    .slice(0, limit)
    .map((s) => s.m)
}

