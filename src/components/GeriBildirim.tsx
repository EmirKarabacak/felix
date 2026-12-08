import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useProfile } from '../lib/auth'
import { friendly } from '../lib/errors'
import { t } from '../lib/i18n'
import { geriBildirimCozuldu, geriBildirimGonder, loadGeriBildirimler, type GeriBildirim as Row } from '../lib/malzeme'
import { formatMoment, useWorkshop } from '../lib/workshop'
import { ErrorNote, Field, Switch } from './ui'
import '../lansman-ayarlar.css'

const MAX = 2000

/**
 * "Öneri / sorun yaz": everyone writes; Genel Müdür and IT also see every
 * message (name, date, message), open ones first, with a Çözüldü switch.
 */
export function GeriBildirim() {
  const me = useProfile()
  const boss = me.panel === 'ceo'
  const [mesaj, setMesaj] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [rows, setRows] = useState<Row[] | null>(null)

  const reload = useCallback(async () => {
    if (!boss) return
    const { rows, error } = await loadGeriBildirimler()
    if (error) setError(friendly(error))
    else setRows(rows)
  }, [boss])

  useEffect(() => {
    void reload()
  }, [reload])

  async function send(e: FormEvent) {
    e.preventDefault()
    if (busy || !mesaj.trim()) return
    setBusy(true)
    setError(null)
    setSent(false)
    const { error } = await geriBildirimGonder(mesaj)
    setBusy(false)
    if (error) {
      setError(friendly(error))
      return
    }
    setMesaj('')
    setSent(true)
    void reload()
  }

  return (
    <section className="stack" aria-label={t('Öneri / sorun yaz')}>
      <h3>{t('Öneri / sorun yaz')}</h3>
      <form onSubmit={send} className="card password-form">
        <Field label={t('Mesajınız')} hint={t('Felix ile ilgili bir sorun ya da fikir. Genel Müdür ve IT okur.')}>
          {(id) => (
            <textarea
              id={id}
              className="input textarea"
              rows={4}
              maxLength={MAX}
              value={mesaj}
              onChange={(e) => {
                setMesaj(e.target.value)
                setSent(false)
              }}
              required
            />
          )}
        </Field>
        {sent ? (
          <div className="note note-info" role="status">
            {t('Teşekkürler, mesajınız gönderildi.')}
          </div>
        ) : null}
        <button type="submit" className="btn btn-tint btn-big press" disabled={busy || !mesaj.trim()}>
          {busy ? t('Gönderiliyor…') : t('Gönder')}
        </button>
      </form>
      <ErrorNote>{error}</ErrorNote>
      {boss && rows ? <Gelenler rows={rows} onChanged={reload} onError={setError} /> : null}
    </section>
  )
}

function Gelenler({ rows, onChanged, onError }: { rows: Row[]; onChanged: () => Promise<void>; onError: (e: string) => void }) {
  const { data } = useWorkshop()
  const name = (id: string) => data?.people.find((p) => p.id === id)?.full_name ?? '—'
  // Open ones first, each group newest first (the list already comes newest first).
  const sorted = [...rows.filter((r) => !r.cozuldu_at), ...rows.filter((r) => r.cozuldu_at)]
  return (
    <>
      <h3>{t('Gelen geri bildirimler ({n} açık)', { n: rows.filter((r) => !r.cozuldu_at).length })}</h3>
      {sorted.length ? (
        <div className="card rows feedback-list">
          {sorted.map((r) => (
            <div key={r.id} className={r.cozuldu_at ? 'feedback is-done' : 'feedback'}>
              <div className="feedback-top">
                <span>
                  <strong>{name(r.user_id)}</strong>
                  <span className="sub block">{formatMoment(r.created_at)}</span>
                </span>
                <label className="feedback-top">
                  <span className="sub">{t('Çözüldü')}</span>
                  <Switch
                    checked={!!r.cozuldu_at}
                    label={t('Çözüldü')}
                    onChange={async (next) => {
                      const { error } = await geriBildirimCozuldu(r.id, next)
                      if (error) onError(friendly(error))
                      await onChanged()
                    }}
                  />
                </label>
              </div>
              <div className="feedback-msg">{r.mesaj}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card empty">{t('Henüz geri bildirim yok.')}</div>
      )}
    </>
  )
}
