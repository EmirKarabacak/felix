import type { Dictionary } from '../en'

/** Material and sarf pickers, Malzemeler page, Toplu talepler (launch update). */
export const lansmanMalzeme: Dictionary = {
  'Sarf malzeme eksik': 'Consumable missing',

  // Sorun bildir: material picker (MalzemeSec)
  'Malzeme ara': 'Search materials',
  'Malzeme ara (ör. küresel vana 2)': 'Search materials (e.g. ball valve 2)',
  'Liste yükleniyor…': 'Loading the list…',
  'Bulunan malzemeler': 'Matching materials',
  'Listede bulunamadı.': 'Not found in the list.',
  'Listede yok, kendim yazayım': "Not in the list, I'll type it",
  'Listeden seç': 'Pick from the list',
  Değiştir: 'Change',
  Kalite: 'Grade',
  Birim: 'Unit',
  'Satın alma ve bölüm sorumluları görür. İş durmaz.': 'Purchasing and department heads see this. The job does not stop.',

  // Talepler
  'Sarf eksik: {material}': 'Consumable missing: {material}',
  'Sarf talebi': 'Consumable request',
  'Talep görünümü': 'Request view',
  'Tek tek': 'One by one',
  Toplu: 'Grouped',
  '{n} talep': { one: '1 request', other: '{n} requests' },

  // Malzemeler page
  Malzemeler: 'Materials',
  Sarf: 'Consumables',
  'Malzeme listesi': 'Material list',
  '"Sorun bildir" bu listelerden seçtirir.': '"Report a problem" offers these lists.',
  'Yeni ekle': 'Add new',
  '{n} kalem; aramak için yazın.': { one: '1 item; type to search.', other: '{n} items; type to search.' },
  'Aramanıza uyan malzeme yok.': 'No material matches your search.',
  'Bu listede henüz kalem yok.': 'This list has no items yet.',
  'Yeni malzeme': 'New material',
  'Yeni sarf malzeme': 'New consumable',
  Ad: 'Name',
  'Örnek: adet, m, kg, takım': 'For example: adet, m, kg, takım',
  Kaliteler: 'Grades',
  'Virgülle ayırın: AISI 304, AISI 316L': 'Separate with commas: AISI 304, AISI 316L',
  'Teknik özellik (isteğe bağlı)': 'Technical details (optional)',
  '"{name}" listeden silinecek. Daha önce açılan talepler yerinde kalır.':
    '"{name}" will be removed from the list. Requests opened earlier stay as they are.',
  'Evet, sil': 'Yes, delete',
}
