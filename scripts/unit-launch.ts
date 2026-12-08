// Small checks of the launch update's pure helpers: npx tsx scripts/unit-launch.ts
import { fold, searchMalzeme, type Malzeme } from '../src/lib/malzemeAra'

let n = 0
function expect(ok: boolean, label: string) {
  if (!ok) throw new Error(`FAILED: ${label}`)
  console.log(`ok ${++n}: ${label}`)
}
const item = (ad: string, teknik = ''): Malzeme => ({ id: ad, liste: 'malzeme', kod: null, ad, kategori: null, alt_grup: null, teknik, kaliteler: [], birim: 'adet' })
const list = [
  item('PVC küresel vana d63 (2")', 'PVC-U, iki rakorlu'),
  item('Paslanmaz küresel vana 2" (DN50)', '3 parçalı'),
  item('PVC küresel vana d20 (1/2")'),
  item('Kelebek vana DN50 (2") kollu'),
  item('Kaynak teli SG2 1,0 mm'),
]
expect(fold('Küresel ŞİŞ "2"') === 'kuresel sis 2', 'fold drops Turkish letters, case and inch marks')
expect(searchMalzeme(list, '').length === 0, 'an empty search finds nothing')
expect(searchMalzeme(list, 'kuresel').length === 3, 'kuresel finds every küresel vana')
const r = searchMalzeme(list, 'küresel vana 2"')
expect(r.length === 3 && r.slice(0, 2).every((m) => m.ad.includes('2"')), 'the 2" ones come before the 1/2" one')
expect(searchMalzeme(list, 'rakorlu')[0]?.ad.startsWith('PVC küresel vana d63'), 'the technical text is searched too')
expect(searchMalzeme(list, 'kaynak teli')[0]?.ad === 'Kaynak teli SG2 1,0 mm', 'sarf items are found by name')
console.log('ALL LAUNCH UNIT CHECKS PASSED')
