// Checks of Toplu talepler grouping: npx tsx scripts/unit-malzeme.ts
import { groupTalepler } from '../src/lib/talepGrupla'
import type { Talep } from '../src/lib/workshop'

let n = 0
function expect(ok: boolean, label: string) {
  if (!ok) throw new Error(`FAILED: ${label}`)
  console.log(`ok ${++n}: ${label}`)
}
let id = 0
const talep = (over: Partial<Talep>): Talep => ({
  id: `t${++id}`,
  project_id: 'p1',
  step_id: 's1',
  kind: 'malzeme',
  material: 'Küresel vana 2"',
  quantity: '4 adet',
  kalite: null,
  malzeme_id: 'm1',
  note: null,
  status: 'acik',
  created_by: null,
  created_at: `2026-12-0${id}T10:00:00Z`,
  handler_id: null,
  handled_at: null,
  ordered_at: null,
  closed_at: null,
  closed_by: null,
  ...over,
})

{
  const g = groupTalepler([talep({ project_id: 'p1' }), talep({ project_id: 'p2', status: 'siparis' })])
  expect(g.length === 1, 'two requests for the same item make one group')
  expect(g[0].toplam === '8 adet', 'two "4 adet" add up to "8 adet"')
  expect(g[0].projeSayisi === 2, 'the group counts 2 projects')
}
{
  const g = groupTalepler([talep({ quantity: '4 adet' }), talep({ quantity: '2 m' })])
  expect(g.length === 1 && g[0].toplam === null && g[0].talepler.length === 2, 'mixed units give no total ("2 talep")')
  expect(g[0].projeSayisi === 1, 'the same project counts once')
}
{
  const g = groupTalepler([
    talep({ malzeme_id: null, material: 'Özel CONTA ', quantity: '1,5 m' }),
    talep({ malzeme_id: null, material: 'ozel conta', quantity: '2 m', project_id: 'p3' }),
  ])
  expect(g.length === 1, 'typed materials are grouped by folded text')
  expect(g[0].toplam === '3,5 m', 'decimal comma is accepted and shown with a comma')
}
{
  const g = groupTalepler([talep({ kalite: 'AISI 304' }), talep({ kalite: 'AISI 316L' })])
  expect(g.length === 2, 'a different kalite makes a separate group')
}
{
  const g = groupTalepler([
    talep({ kind: 'cizim', material: null, quantity: null, malzeme_id: null }),
    talep({ status: 'geldi' }),
    talep({ kind: 'sarf', malzeme_id: 's9', material: 'Kaynak teli' }),
  ])
  expect(g.length === 1 && g[0].ad === 'Kaynak teli', 'çizim and closed requests are left out; sarf is grouped')
}
{
  const g = groupTalepler([talep({ quantity: null }), talep({})])
  expect(g[0].toplam === null, 'a request without quantity gives no total')
}
console.log('ALL MALZEME UNIT CHECKS PASSED')
