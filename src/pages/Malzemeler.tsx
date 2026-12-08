import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { BackToSettings } from '../components/Shell'
import { Dialog, ErrorNote, Field, Icon, Spinner } from '../components/ui'
import { friendly } from '../lib/errors'
import { t } from '../lib/i18n'
import { invalidateMalzemeler, loadMalzemeler, searchMalzeme, type Malzeme, type MalzemeListe } from '../lib/malzeme'
import { supabase } from '../lib/supabase'
import { useWorkshop } from '../lib/workshop'
import '../lansman-malzeme.css'

/**
 * The material and sarf lists that "Sorun bildir" offers (0012). Genel Müdür,
 * IT and Bölüm Sorumluları add, change and remove items here.
 */
export function Malzemeler() {
  const [liste, setListe] = useState<MalzemeListe>('malzeme')
  const [all, setAll] = useState<Malzeme[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Malzeme | 'new' | null>(null)

  const load = useCallback(() => {
    setError(null)
    loadMalzemeler().then(setAll, (e: unknown) => setError(friendly(e)))
  }, [])
  useEffect(load, [load])

  const items = useMemo(() => (all ?? []).filter((m) => m.liste === liste), [all, liste])
  const searching = query.trim() !== ''
  const shown = useMemo(() => (searching ? searchMalzeme(items, query, 200) : items.slice(0, 100)), [items, query, searching])

  return (
    <div className="page">
      <BackToSettings />
      <div className="page-head">
        <div>
          <h1>{t('Malzemeler')}</h1>
          <div className="sub">{t('"Sorun bildir" bu listelerden seçtirir.')}</div>
        </div>
        <button type="button" className="btn btn-primary press" onClick={() => setEditing('new')} disabled={!all}>
          <Icon name="plus" size={18} />
          {t('Yeni ekle')}
        </button>
      </div>

      <div className="segmented narrow" role="group" aria-label={t('Malzeme listesi')}>
        {(
          [
            ['malzeme', t('Malzemeler')],
            ['sarf', t('Sarf')],
          ] as const
        ).map(([v, text]) => (
          <button key={v} type="button" className="press" aria-pressed={liste === v} onClick={() => setListe(v)}>
            {text}
          </button>
        ))}
      </div>

      <input
        className="input search"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('Malzeme ara')}
        aria-label={t('Malzeme ara')}
      />

      <ErrorNote>{error}</ErrorNote>

      {!all ? (
        error ? null : <Spinner />
      ) : (
        <>
          {!searching ? <div className="sub">{t('{n} kalem; aramak için yazın.', { n: items.length })}</div> : null}
          {shown.length === 0 ? (
            <div className="card empty">{searching ? t('Aramanıza uyan malzeme yok.') : t('Bu listede henüz kalem yok.')}</div>
          ) : (
            <section className="card rows malzeme-list" aria-label={liste === 'sarf' ? t('Sarf') : t('Malzemeler')}>
              {shown.map((m) => (
                <button key={m.id} type="button" className="malzeme-row press" onClick={() => setEditing(m)}>
                  <span className="malzeme-row-text">
                    <strong>{m.ad}</strong>
                    {m.teknik ? <span className="sub">{m.teknik}</span> : null}
                    {m.kaliteler.length ? (
                      <span className="chips">
                        {m.kaliteler.map((k) => (
                          <span key={k} className="chip">
                            {k}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </span>
                  <span className="birim-text">{m.birim}</span>
                  <span className="go">
                    <Icon name="chevron" size={18} />
                  </span>
                </button>
              ))}
            </section>
          )}
        </>
      )}

      {editing ? (
        <MalzemeDialog
          item={editing === 'new' ? null : editing}
          liste={liste}
          onClose={() => setEditing(null)}
          onSaved={() => {
            invalidateMalzemeler()
            setEditing(null)
            load()
          }}
        />
      ) : null}
    </div>
  )
}

/** "AISI 304, AISI 316L" → ["AISI 304", "AISI 316L"], without blanks or repeats. */
const splitKaliteler = (text: string) => [...new Set(text.split(',').map((k) => k.trim().slice(0, 100)).filter(Boolean))]

function MalzemeDialog({
  item,
  liste,
  onClose,
  onSaved,
}: {
  item: Malzeme | null
  liste: MalzemeListe
  onClose: () => void
  onSaved: () => void
}) {
  const { change } = useWorkshop()
  const [ad, setAd] = useState(item?.ad ?? '')
  const [birim, setBirim] = useState(item?.birim ?? 'adet')
  const [kaliteler, setKaliteler] = useState(item?.kaliteler.join(', ') ?? '')
  const [teknik, setTeknik] = useState(item?.teknik ?? '')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function run(work: () => PromiseLike<{ error: unknown }>) {
    if (busy) return
    setBusy(true)
    setError(null)
    const failed = await change(work)
    if (failed) {
      setError(failed)
      setBusy(false)
    } else onSaved()
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (!ad.trim()) return
    const row = {
      ad: ad.trim(),
      birim: birim.trim() || 'adet',
      kaliteler: splitKaliteler(kaliteler),
      teknik: teknik.trim() || null,
    }
    void run(() =>
      item
        ? supabase.from('malzemeler').update(row).eq('id', item.id)
        : supabase.from('malzemeler').insert({ ...row, liste }),
    )
  }

  const title = item ? item.ad : liste === 'sarf' ? t('Yeni sarf malzeme') : t('Yeni malzeme')

  return (
    <Dialog title={title} onClose={onClose} focusFirst={!item}>
      <form onSubmit={save} className="dialog-body">
        <Field label={t('Ad')}>
          {(id) => (
            <input
              id={id}
              className="input"
              value={ad}
              onChange={(e) => setAd(e.target.value)}
              maxLength={200}
              autoComplete="off"
              required
            />
          )}
        </Field>
        <Field label={t('Birim')} hint={t('Örnek: adet, m, kg, takım')}>
          {(id) => (
            <input
              id={id}
              className="input"
              value={birim}
              onChange={(e) => setBirim(e.target.value)}
              maxLength={20}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label={t('Kaliteler')} hint={t('Virgülle ayırın: AISI 304, AISI 316L')}>
          {(id) => (
            <input
              id={id}
              className="input"
              value={kaliteler}
              onChange={(e) => setKaliteler(e.target.value)}
              maxLength={400}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label={t('Teknik özellik (isteğe bağlı)')}>
          {(id) => (
            <textarea
              id={id}
              className="input textarea"
              rows={2}
              value={teknik}
              onChange={(e) => setTeknik(e.target.value)}
              maxLength={400}
            />
          )}
        </Field>
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" className="btn btn-primary btn-big press" disabled={busy || !ad.trim()}>
          {busy ? t('Kaydediliyor…') : item ? t('Kaydet') : t('Ekle')}
        </button>
      </form>

      {item ? (
        confirmDelete ? (
          <div className="dialog-foot">
            <div className="note note-error">
              {t('"{name}" listeden silinecek. Daha önce açılan talepler yerinde kalır.', { name: item.ad })}
            </div>
            <button
              type="button"
              className="btn btn-danger btn-big press"
              disabled={busy}
              onClick={() => void run(() => supabase.from('malzemeler').delete().eq('id', item.id))}
            >
              {t('Evet, sil')}
            </button>
            <button type="button" className="btn btn-quiet btn-big press" onClick={() => setConfirmDelete(false)}>
              {t('Vazgeç')}
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-danger btn-big press" onClick={() => setConfirmDelete(true)}>
            {t('Sil')}
          </button>
        )
      ) : null}
    </Dialog>
  )
}
