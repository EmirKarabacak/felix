import { t } from '../lib/i18n'
import '../lansman-ayarlar.css'

/** Turkish; each title and text goes through t() where it is shown. */
const parts = (): { title: string; text: string }[] => [
  {
    title: t('İşlerim'),
    text: t('İşlerim sekmesinde size verilen işler görünür. Bir işe dokunun, işin penceresi açılır. Tüm projeleri Projeler sekmesinde görebilirsiniz.'),
  },
  {
    title: t('Bildirimlere izin verin'),
    text: t("Felix bir kez bildirim izni ister: İzin ver'e dokunun. Yeni iş verildiğinde telefonunuza haber gelir. iPhone'da önce Felix'i ana ekrana ekleyin. Bildirimleri Ayarlar > Bildirimler'den açıp kapatabilirsiniz."),
  },
  {
    title: t('İşe başla'),
    text: t("İşe başladığınızda İşe başla'ya dokunun. Felix başlama saatini kaydeder."),
  },
  {
    title: t('İşi bitir'),
    text: t("İş bitince İşi bitir'e dokunun. Kamera açılır: bitmiş işin fotoğrafını çekin. Bazı işlerde fotoğraf istenmez. İş onaya gidebilir; o zaman \"Onay bekleniyor\" yazar ve bir sorumlu onaylar ya da notla geri gönderir."),
  },
  {
    title: t('Sorun bildir'),
    text: t("Bir şey işi durdurursa Sorun bildir'e dokunun ve nedeni seçin. İş \"Sorun bildirildi\" olur. Sorun çözülünce bir sorumlu \"Sorun çözüldü, devam et\" der."),
  },
  {
    title: t('Malzeme eksik'),
    text: t('Nedeni Malzeme eksik seçin, malzemenin adından birkaç harf yazın ve listeden seçin. Gerekirse kaliteyi (ör. AISI 304) ve miktarı girin; not eklemek isteğe bağlıdır. Listede yoksa "Listede yok, kendim yazayım" deyin. Satın alma talebi görür, malzeme gelince size haber gelir.'),
  },
  {
    title: t('Sarf malzeme eksik'),
    text: t('Matkap ucu, kaynak teli, boya gibi sarf malzeme bitince Sorun bildir > Sarf malzeme eksik seçin. İşiniz durmaz, devam edebilirsiniz; Satın alma ve bölüm sorumluları talebi görür.'),
  },
  {
    title: t('Öneri / sorun yaz'),
    text: t('Felix ile ilgili bir sorun görürseniz ya da bir fikriniz varsa Ayarlar > Öneri / sorun yaz kutusuna yazın.'),
  },
]

/** A short guide for everyone, one closed section per subject. */
export function NasilKullanilir() {
  return (
    <section className="stack" aria-label={t('Nasıl kullanılır')}>
      <h3>{t('Nasıl kullanılır')}</h3>
      <div className="card rows guide-list">
        {parts().map((p) => (
          <details key={p.title} className="guide-item">
            <summary className="press">{p.title}</summary>
            <p>{p.text}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
