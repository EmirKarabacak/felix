// Checks of Projeler's sort and filter: npx tsx scripts/unit-liste.ts
import { filterProjects, sortProjects } from '../src/lib/projeListe'
import type { Project } from '../src/lib/workshop'

let n = 0
function expect(ok: boolean, label: string) {
  if (!ok) throw new Error(`FAILED: ${label}`)
  console.log(`ok ${++n}: ${label}`)
}
const p = (name: string, due: string | null, created: string, company: string | null = null, code = ''): Project => ({
  id: name, name, due_date: due, created_at: created, company_id: company, code, project_type_id: null, teslim_at: null,
})
const list = [p('Şişe tesisi', '2026-12-20', '2026-11-01', 'c1', 'AF-26-003'), p('Arıtma', null, '2026-11-10', 'c2'), p('Çelik tank', '2026-12-15', '2026-10-01', 'c1')]
const names = (l: Project[]) => l.map((x) => x.name).join(',')
const none = () => null
expect(names(sortProjects(list, 'teslim', none, false)) === 'Çelik tank,Şişe tesisi,Arıtma', 'teslim: nearest date first, no date last')
expect(names(sortProjects(list, 'yeni', none, false)) === 'Arıtma,Şişe tesisi,Çelik tank', 'yeni: newest opened first')
expect(names(sortProjects(list, 'ad', none, false)) === 'Arıtma,Çelik tank,Şişe tesisi', 'ad: Turkish A to Z')
const done: Record<string, string> = { 'Çelik tank': '2026-12-05', 'Şişe tesisi': '2026-12-01' }
expect(names(sortProjects(list, 'yeni', (id) => done[id] ?? null, true).slice(0, 2)) === 'Çelik tank,Şişe tesisi', 'finished: latest finished first')
const firm = (id: string | null) => (id === 'c1' ? 'Ege Gıda' : id === 'c2' ? 'Marmara Otel' : undefined)
expect(names(filterProjects(list, 'c1', '', firm)) === 'Şişe tesisi,Çelik tank', 'firma shows only its projects')
expect(names(filterProjects(list, null, 'sise', firm)) === 'Şişe tesisi', 'search ignores Turkish letters')
expect(names(filterProjects(list, null, 'marmara', firm)) === 'Arıtma', 'search finds the company name')
expect(names(filterProjects(list, null, 'af-26-003', firm)) === 'Şişe tesisi', 'and the code')
console.log('ALL LISTE UNIT CHECKS PASSED')
