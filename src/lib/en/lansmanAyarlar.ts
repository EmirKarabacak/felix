import type { Dictionary } from '../en'

/** Nasıl kullanılır, Geri bildirim, photo switch, Kopyala (launch update). */
export const lansmanAyarlar: Dictionary = {
  // Nasıl kullanılır
  'Nasıl kullanılır': 'How to use',
  'İşlerim sekmesinde size verilen işler görünür. Bir işe dokunun, işin penceresi açılır. Tüm projeleri Projeler sekmesinde görebilirsiniz.':
    'My jobs shows the jobs given to you. Tap a job to open it. You can see every project under Projects.',
  'Bildirimlere izin verin': 'Allow notifications',
  "Felix bir kez bildirim izni ister: İzin ver'e dokunun. Yeni iş verildiğinde telefonunuza haber gelir. iPhone'da önce Felix'i ana ekrana ekleyin. Bildirimleri Ayarlar > Bildirimler'den açıp kapatabilirsiniz.":
    'Felix asks once for permission to send notifications: tap Allow. When you get a new job, your phone tells you. On an iPhone, first add Felix to the home screen. You can turn notifications on and off in Settings > Notifications.',
  "İşe başladığınızda İşe başla'ya dokunun. Felix başlama saatini kaydeder.":
    'When you start a job, tap Start work. Felix saves the start time.',
  'İşi bitir': 'Finish work',
  'İş bitince İşi bitir\'e dokunun. Kamera açılır: bitmiş işin fotoğrafını çekin. Bazı işlerde fotoğraf istenmez. İş onaya gidebilir; o zaman "Onay bekleniyor" yazar ve bir sorumlu onaylar ya da notla geri gönderir.':
    'When the job is done, tap Finish work. The camera opens: take a photo of the finished work. Some jobs need no photo. The job may go for approval; then it says "Waiting for approval" and a department head approves it or sends it back with a note.',
  'Bir şey işi durdurursa Sorun bildir\'e dokunun ve nedeni seçin. İş "Sorun bildirildi" olur. Sorun çözülünce bir sorumlu "Sorun çözüldü, devam et" der.':
    'If something stops the job, tap Report a problem and pick the reason. The job becomes "Problem reported". When it is solved, a department head taps "Problem solved, continue".',
  'Nedeni Malzeme eksik seçin, malzemenin adından birkaç harf yazın ve listeden seçin. Gerekirse kaliteyi (ör. AISI 304) ve miktarı girin; not eklemek isteğe bağlıdır. Listede yoksa "Listede yok, kendim yazayım" deyin. Satın alma talebi görür, malzeme gelince size haber gelir.':
    'Pick Missing material as the reason, type a few letters of the material and pick it from the list. If asked, choose the grade (e.g. AISI 304) and enter the quantity; a note is optional. If it is not in the list, tap "Not in the list, I\'ll type it". Purchasing sees the request, and you are told when the material arrives.',
  'Matkap ucu, kaynak teli, boya gibi sarf malzeme bitince Sorun bildir > Sarf malzeme eksik seçin. İşiniz durmaz, devam edebilirsiniz; Satın alma ve bölüm sorumluları talebi görür.':
    'When a consumable such as drill bits, welding wire or paint runs out, choose Report a problem > Consumable missing. Your job does not stop, you can carry on; Purchasing and department heads see the request.',
  'Felix ile ilgili bir sorun görürseniz ya da bir fikriniz varsa Ayarlar > Öneri / sorun yaz kutusuna yazın.':
    'If you see a problem with Felix or have an idea, write it in Settings > Suggestion / problem.',

  // Öneri / sorun yaz
  'Öneri / sorun yaz': 'Suggestion / problem',
  Mesajınız: 'Your message',
  'Felix ile ilgili bir sorun ya da fikir. Genel Müdür ve IT okur.':
    'A problem or an idea about Felix. The General Manager and IT read it.',
  'Teşekkürler, mesajınız gönderildi.': 'Thank you, your message was sent.',
  Gönder: 'Send',
  'Gelen geri bildirimler ({n} açık)': 'Messages received ({n} open)',
  'Henüz geri bildirim yok.': 'No messages yet.',

  // Malzemeler link, Türler photo switch, Kopyala
  'Malzeme eksik ve Sarf malzeme eksik listeleri': 'The lists for Missing material and Consumable missing',
  Fotoğraf: 'Photo',
  '{name}: bitiş fotoğrafı gerekli': '{name}: finish photo needed',
  'Fotoğraf: bitiş fotoğrafı gerekli. Kapalıysa iş fotoğrafsız biter (ör. sipariş, çizim).':
    'Photo: a finish photo is needed. When it is off, the job finishes without a photo (e.g. ordering, drawing).',
  'Projeyi kopyala': 'Copy project',
  'Aynı firma, adımlar ve kişilerle "{name} (kopya)" açılır. Tarihler, dosyalar ve geçmiş kopyalanmaz.':
    '"{name} (kopya)" opens with the same company, steps and people. Dates, files and history are not copied.',
  'Evet, kopyasını oluştur': 'Yes, make a copy',
}
