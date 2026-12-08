import { useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { friendly } from '../lib/errors'
import { t } from '../lib/i18n'
import { loadMalzemeler, searchMalzeme, type Malzeme, type MalzemeListe } from '../lib/malzeme'
import { ErrorNote } from './ui'
import '../lansman-malzeme.css'

/** What the worker picked (or typed) in "Malzeme eksik" / "Sarf malzeme eksik". */
export type Secim = {
  /** The item picked from the list; null while searching or when typed. */
  malzeme: Malzeme | null
  /** The search text, or in free text mode the material itself. */
  yazilan: string
  kalite: string
  miktar: string
  birim: string
  /** "Listede yok, kendim yazayım": the material is typed, not picked. */
  serbest: boolean
}

export const BOS_SECIM: Secim = { malzeme: null, yazilan: '', kalite: '', miktar: '', birim: 'adet', serbest: false }

/** Units offered when the material is typed. Stored as written (Turkish), like the list's own units. */
const SERBEST_BIRIMLER = ['adet', 'm', 'kg', 'L', 'takım', 'paket'] // i18n-ok

/** A material is set, and a kalite when the item has a list of them. */
export function secimTamam(v: Secim): boolean {
  if (v.serbest) return Boolean(v.yazilan.trim())
  if (!v.malzeme) return false
  return v.malzeme.kaliteler.length === 0 || Boolean(v.kalite)
}

/** What reportProblem gets: material, quantity ("4 adet"), kalite, malzemeId. */
export function secimDegerleri(v: Secim) {
  const miktar = v.miktar.trim()
  const birim = v.serbest ? v.birim : (v.malzeme?.birim ?? '')
  return {
    material: v.serbest ? v.yazilan.trim() : (v.malzeme?.ad ?? ''),
    quantity: miktar ? [miktar, birim.trim()].filter(Boolean).join(' ') : '',
    kalite: v.serbest ? '' : v.kalite,
    malzemeId: v.serbest ? undefined : v.malzeme?.id,
  }
}

/** Digits and one decimal mark only: phones in Turkish type a comma. */
const cleanAmount = (text: string) => text.replace(/[^\d.,]/g, '').slice(0, 12)

/**
 * Picks a missing material from the list: type a few letters, tap the item,
 * pick its kalite if it has several, then the amount in the item's own unit.
 * "Listede yok, kendim yazayım" lets the worker type it instead.
 */
export function MalzemeSec({ liste, value, onChange }: { liste: MalzemeListe; value: Secim; onChange: (v: Secim) => void }) {
  const [all, setAll] = useState<Malzeme[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const kaliteId = useId()
  const miktarId = useId()
  const serbestId = useId()

  useEffect(() => {
    let alive = true
    loadMalzemeler().then(
      (rows) => alive && setAll(rows),
      (e: unknown) => alive && setError(friendly(e)),
    )
    return () => {
      alive = false
    }
  }, [])

  const items = useMemo(() => (all ?? []).filter((m) => m.liste === liste), [all, liste])
  const matches = useMemo(() => searchMalzeme(items, value.yazilan, 30), [items, value.yazilan])
  const set = (patch: Partial<Secim>) => onChange({ ...value, ...patch })
  const chosen = value.serbest ? null : value.malzeme

  const miktar = (birim: ReactNode) => (
    <div className="field">
      <label htmlFor={miktarId}>{t('Miktar')}</label>
      <div className="miktar-row">
        <input
          id={miktarId}
          className="input"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={value.miktar}
          onChange={(e) => set({ miktar: cleanAmount(e.target.value) })}
          placeholder="4"
        />
        {birim}
      </div>
    </div>
  )

  if (value.serbest) {
    return (
      <div className="malzeme-sec">
        <ErrorNote>{error}</ErrorNote>
        <div className="field">
          <label htmlFor={serbestId}>{t('Eksik malzeme')}</label>
          <input
            id={serbestId}
            className="input"
            value={value.yazilan}
            onChange={(e) => set({ yazilan: e.target.value })}
            placeholder={t('Örnek: 2 inç küresel vana')}
            maxLength={200}
            autoComplete="off"
          />
          {error ? null : (
            <button type="button" className="btn btn-quiet press malzeme-back" onClick={() => set({ serbest: false })}>
              {t('Listeden seç')}
            </button>
          )}
        </div>
        {miktar(
          <select
            className="input birim-select"
            aria-label={t('Birim')}
            value={value.birim}
            onChange={(e) => set({ birim: e.target.value })}
          >
            {SERBEST_BIRIMLER.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>,
        )}
      </div>
    )
  }

  if (chosen) {
    return (
      <div className="malzeme-sec">
        <div className="card malzeme-secili">
          <div className="malzeme-secili-text">
            <strong>{chosen.ad}</strong>
            {chosen.teknik ? <span className="sub">{chosen.teknik}</span> : null}
          </div>
          <button type="button" className="btn btn-quiet press" onClick={() => set({ malzeme: null, kalite: '' })}>
            {t('Değiştir')}
          </button>
        </div>
        {chosen.kaliteler.length ? (
          <div className="field">
            <div className="field-label" id={kaliteId}>
              {t('Kalite')}
            </div>
            <div className="segmented kalite-seg" role="group" aria-labelledby={kaliteId}>
              {chosen.kaliteler.map((k) => (
                <button key={k} type="button" className="press" aria-pressed={value.kalite === k} onClick={() => set({ kalite: k })}>
                  {k}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {miktar(<span className="birim-text">{chosen.birim}</span>)}
      </div>
    )
  }

  const kendim = (
    <button
      type="button"
      className="malzeme-match malzeme-kendim press"
      onClick={() => set({ serbest: true, malzeme: null, kalite: '' })}
    >
      {t('Listede yok, kendim yazayım')}
    </button>
  )

  return (
    <div className="malzeme-sec">
      <input
        className="input"
        type="search"
        aria-label={t('Malzeme ara')}
        placeholder={t('Malzeme ara (ör. küresel vana 2)')}
        value={value.yazilan}
        onChange={(e) => set({ yazilan: e.target.value })}
        autoComplete="off"
        maxLength={200}
      />
      <ErrorNote>{error}</ErrorNote>
      {error ? (
        <div className="card rows malzeme-matches">{kendim}</div>
      ) : !all ? (
        <div className="sub malzeme-loading" role="status">
          {t('Liste yükleniyor…')}
        </div>
      ) : value.yazilan.trim() ? (
        <div className="card rows malzeme-matches" role="list" aria-label={t('Bulunan malzemeler')}>
          {matches.map((m) => (
            <div key={m.id} role="listitem">
              <button
                type="button"
                className="malzeme-match press"
                onClick={() => set({ malzeme: m, kalite: m.kaliteler.length === 1 ? m.kaliteler[0] : '' })}
              >
                <strong>{m.ad}</strong>
                {m.teknik ? <span className="sub">{m.teknik}</span> : null}
              </button>
            </div>
          ))}
          {matches.length === 0 ? <div className="malzeme-none sub">{t('Listede bulunamadı.')}</div> : null}
          <div role="listitem">{kendim}</div>
        </div>
      ) : (
        <div className="card rows malzeme-matches">{kendim}</div>
      )}
    </div>
  )
}
