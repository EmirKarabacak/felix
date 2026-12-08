// End-to-end check of the launch update (0012 and 0013): finish photo per step
// type, the material and sarf lists in "Sorun bildir", Talepler Toplu, Kopyala,
// Öneri / sorun yaz, Nasıl kullanılır, Özet periods and password length.
// Starts on a database without 0012 (as live is now), checks Felix works as
// before there, then runs 0012 and 0013 mid-test.
//   FELIX_MIGRATIONS_UNTIL=0011 scripts/local-up.sh && node scripts/e2e-launch.mjs [screenshot-folder]
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { photoFile } from './e2e-photo.mjs'
const require = createRequire(import.meta.url)
let chromium
try {
  ;({ chromium } = require('playwright'))
} catch {
  ;({ chromium } = require('/opt/npm-tools/node_modules/playwright'))
}

const BASE = process.env.FELIX_URL ?? 'http://127.0.0.1:5173'
const SHOTS = process.argv[2] ?? '/tmp'
const PGPORT = process.env.PGPORT_LOCAL ?? '54329'
const PHOTO = photoFile()
let step = 0
const ok = (label) => console.log(`ok ${++step}: ${label}`)
function expect(cond, label) {
  if (!cond) throw new Error(`FAILED: ${label}`)
  ok(label)
}
const psql = (args) =>
  execFileSync('psql', ['-h', '127.0.0.1', '-p', PGPORT, '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', ...args], {
    env: { ...process.env, PGOPTIONS: '-c client_min_messages=warning' },
  })
const sql = (text) => psql(['-At', '-c', text]).toString().trim()
/** Runs a statement as one person, through the same access rules as the app. */
const as = (username, text) =>
  sql(
    `begin; select set_config('request.jwt.claims', json_build_object('sub', (select id from public.profiles where username = '${username}'))::text, true); set local role authenticated; ${text}; commit;`,
  )

const browser = await chromium.launch()
const problems = []
let cameraOpened = 0
function watch(p, name) {
  p.on('pageerror', (e) => problems.push(`${name} pageerror: ${e.message}`))
  p.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(`${name} console: ${m.text()}`)
  })
  p.on('filechooser', (chooser) => {
    cameraOpened++
    void chooser.setFiles(PHOTO)
  })
}
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
const DESKTOP = { viewport: { width: 1280, height: 900 } }
async function open(name, context, username, password) {
  const p = await (await browser.newContext(context)).newPage()
  watch(p, name)
  if (username) await signIn(p, username, password)
  return p
}
async function signIn(p, username, password) {
  await p.goto(BASE)
  await p.getByLabel('Kullanıcı adı').fill(username)
  await p.getByLabel('Şifre').fill(password)
  await p.getByRole('button', { name: 'Giriş yap' }).click()
  await p.locator('.topbar').waitFor()
}
const nav = (p, label) => p.locator('.topnav a, .tabbar a').filter({ hasText: label }).locator('visible=true').first().click()
const dialog = (p) => p.getByRole('dialog')
const stepRow = (p, name) => p.locator('button.step', { has: p.locator('.step-name', { hasText: name }) })
const closeDialog = async (p) => {
  await dialog(p).getByRole('button', { name: /^(Kapat|Close)$/ }).click()
  await dialog(p).waitFor({ state: 'detached' })
}
const reasonButton = (p, name) => dialog(p).getByRole('button', { name, exact: true })

// ---- setup: Genel Müdür, a Bölüm Sorumlusu and a Personel in İmalat ----
const page = await open('emir', DESKTOP)
await page.goto(BASE)
await page.getByLabel('Kurulum kodu').fill('kurulum')
await page.getByLabel('Ad soyad').fill('Emir Karabacak')
await page.getByLabel('Kullanıcı adı').fill('emir')
await page.getByLabel('Şifre').fill('emir1234')
await page.getByRole('button', { name: 'Genel Müdür hesabını oluştur' }).click()
await page.getByRole('heading', { name: 'Projeler' }).waitFor()
const addPeople = () =>
  page.evaluate(async () => {
    const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))
    const token = JSON.parse(localStorage.getItem(key)).access_token
    const auth = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
    const add = (body) => fetch('/api/users', { method: 'POST', headers: auth, body: JSON.stringify(body) })
    const rest = (path) => fetch(`http://127.0.0.1:54321/rest/v1/${path}`, { headers: auth }).then((r) => r.json())
    const [imalat] = await rest('bolumler?select=id&kod=eq.imalat')
    const [kaynak] = await rest('uzmanliklar?select=id&name=eq.Kaynakçı')
    const short = await add({ full_name: 'Kısa Şifre', username: 'kisa', password: 'abc1234', panel: 'worker', bolum_id: imalat.id })
    const shortText = await short.text()
    await add({ full_name: 'Selim Ateş', username: 'selim', password: 'selim123', panel: 'manager', bolum_id: imalat.id })
    await add({
      full_name: 'Ahmet Yılmaz',
      username: 'ahmet',
      password: 'ahmet123',
      panel: 'worker',
      bolum_id: imalat.id,
      uzmanliklar: [{ uzmanlik_id: kaynak.id, seviye: 'kalfa' }],
    })
    return { shortStatus: short.status, shortText }
  })
const short = await addPeople()
expect(short.shortStatus >= 400 && /8/.test(short.shortText), 'a password shorter than 8 characters is refused')

await page.getByRole('button', { name: 'Yeni proje' }).click()
await dialog(page).getByLabel('Proje adı').fill('Kumlu filtre')
await dialog(page).getByLabel('Firma').selectOption({ label: '+ Yeni firma ekle…' })
await dialog(page).getByLabel('Yeni firma adı').fill('Deniz Su A.Ş.')
await dialog(page).getByLabel('Teslim tarihi').fill('2027-02-01')
await dialog(page).getByRole('button', { name: 'Projeyi oluştur' }).click()
await page.getByRole('heading', { name: 'Kumlu filtre' }).waitFor()
const projectId = page.url().split('/').pop()
await page.getByRole('button', { name: 'Adım ekle' }).click()
for (const name of ['Şase imalatı', 'Paketleme ve sevkiyat']) {
  await dialog(page).locator('.name-row', { has: page.locator('.label-text', { hasText: name }) }).getByRole('button', { name: 'Ekle' }).click()
  await stepRow(page, name).waitFor()
}
await closeDialog(page)
const sase = sql(`select id from public.project_steps where project_id = '${projectId}' and name = 'Şase imalatı'`)
const paket = sql(`select id from public.project_steps where project_id = '${projectId}' and name = 'Paketleme ve sevkiyat'`)
for (const s of [sase, paket])
  as('emir', `insert into public.step_assignees (step_id, user_id) select '${s}', id from public.profiles where username = 'ahmet'`)

// ---- before 0012: Felix works as before, the new parts are hidden ----
await page.getByRole('button', { name: 'Düzenle' }).click()
expect((await dialog(page).getByRole('button', { name: 'Projeyi kopyala' }).count()) === 0, 'before 0012 there is no Projeyi kopyala')
await closeDialog(page)
await nav(page, 'Ayarlar')
await page.getByRole('heading', { name: 'Nasıl kullanılır' }).waitFor()
expect(
  (await page.getByRole('heading', { name: 'Öneri / sorun yaz' }).count()) === 0 &&
    (await page.getByRole('link', { name: /Malzemeler/ }).count()) === 0,
  'before 0012 Ayarlar has the guide but no Öneri / sorun yaz and no Malzemeler',
)
await page.getByRole('link', { name: /Türler/ }).click()
await page.getByRole('heading', { name: 'Adım türleri' }).waitFor()
expect((await page.locator('.foto-switch').count()) === 0, 'before 0012 Türler has no photo switch')

const ahmet = await open('ahmet', PHONE, 'ahmet', 'ahmet123')
await ahmet.goto(`${BASE}/projeler/${projectId}`)
await stepRow(ahmet, 'Şase imalatı').click()
await dialog(ahmet).getByRole('button', { name: 'Sorun bildir' }).click()
await reasonButton(ahmet, 'Malzeme eksik').waitFor()
expect(
  (await reasonButton(ahmet, 'Sarf malzeme eksik').count()) === 0,
  'before 0012 Sorun bildir has no Sarf malzeme eksik',
)
await ahmet.reload()

// ---- 0012 and 0013 run ----
for (const file of ['0012_lansman.sql', '0013_malzeme_listesi.sql']) {
  const path = fileURLToPath(new URL(`../supabase/migrations/${file}`, import.meta.url))
  psql(['-f', path])
  psql(['-f', path])
  ok(`${file} runs on a database in use, and a second time`)
}
expect(Number(sql(`select count(*) from public.malzemeler`)) > 1400, 'the material list is in the database')

// ---- Türler: finish photo off for Paketleme ve sevkiyat ----
await page.reload()
const paketRow = page.locator('.name-row', { has: page.locator('.label', { hasText: 'Paketleme ve sevkiyat' }) })
await paketRow.locator('.foto-switch').waitFor()
await paketRow.getByRole('switch').or(paketRow.locator('input[type=checkbox]')).first().click()
await page.waitForFunction(() => true)
for (let i = 0; i < 50 && sql(`select foto_gerekli from public.step_types where name = 'Paketleme ve sevkiyat'`) !== 'f'; i++)
  await page.waitForTimeout(100)
expect(sql(`select foto_gerekli from public.step_types where name = 'Paketleme ve sevkiyat'`) === 'f', 'Türler turns the finish photo off for one step type')
expect(sql(`select count(*) from public.step_types where foto_gerekli`) !== '0', 'the other step types still need a photo')
await page.screenshot({ path: `${SHOTS}/110-turler-foto.png` })

// ---- a job with no photo finishes without the camera ----
await ahmet.reload()
await stepRow(ahmet, 'Paketleme ve sevkiyat').click()
await dialog(ahmet).getByRole('button', { name: 'İşe başla' }).click()
const before = cameraOpened
await dialog(ahmet).getByRole('button', { name: 'İşi bitir', exact: true }).click()
await dialog(ahmet).locator('.facts .status-review').waitFor()
expect(cameraOpened === before, 'İşi bitir on a step type without photo finishes without opening the camera')
await closeDialog(ahmet)

// ---- Sarf malzeme eksik: picked from the sarf list, the job goes on ----
await stepRow(ahmet, 'Şase imalatı').click()
await dialog(ahmet).getByRole('button', { name: 'İşe başla' }).click()
await dialog(ahmet).getByRole('button', { name: 'Sorun bildir' }).click()
await reasonButton(ahmet, 'Sarf malzeme eksik').click()
await dialog(ahmet).getByLabel('Malzeme ara').fill('matkap ucu hss')
await dialog(ahmet).locator('.malzeme-match', { hasText: 'Ø2 mm' }).click()
await dialog(ahmet).getByLabel('Miktar').fill('5')
await ahmet.screenshot({ path: `${SHOTS}/111-sarf-telefon.png` })
await dialog(ahmet).getByRole('button', { name: 'Sorunu bildir' }).click()
for (let i = 0; i < 50 && sql(`select count(*) from public.talepler where kind = 'sarf'`) === '0'; i++) await ahmet.waitForTimeout(100)
expect(
  sql(`select material || '|' || quantity || '|' || (malzeme_id is not null) from public.talepler where kind = 'sarf'`) ===
    'Matkap ucu HSS-Co Ø2 mm|5 adet|true',
  'the sarf request keeps the picked item and "5 adet"',
)
expect(sql(`select status from public.project_steps where id = '${sase}'`) === 'active', 'and the job is still going (not "Sorun bildirildi")')

// ---- Malzeme eksik: item, kalite and quantity ----
await dialog(ahmet).getByRole('button', { name: 'Sorun bildir' }).click()
await reasonButton(ahmet, 'Malzeme eksik').click()
await dialog(ahmet).getByLabel('Malzeme ara').fill('paslanmaz küresel vana 1/2')
await dialog(ahmet).locator('.malzeme-match', { hasText: 'Paslanmaz küresel vana 1/2" (DN15)' }).first().click()
expect(
  await dialog(ahmet).getByRole('button', { name: 'Sorunu bildir' }).isDisabled(),
  'an item with kaliteler cannot be sent before a kalite is picked',
)
await dialog(ahmet).getByRole('button', { name: 'AISI 316L' }).click()
await dialog(ahmet).getByLabel('Miktar').fill('4')
await ahmet.screenshot({ path: `${SHOTS}/112-malzeme-telefon.png` })
await dialog(ahmet).getByRole('button', { name: 'Sorunu bildir' }).click()
await dialog(ahmet).locator('.facts .status-problem').waitFor()
expect(
  sql(`select material || '|' || kalite || '|' || quantity from public.talepler where kind = 'malzeme'`) ===
    'Paslanmaz küresel vana 1/2" (DN15)|AISI 316L|4 adet',
  'the material request keeps the item, AISI 316L and "4 adet", and the job stops',
)
await closeDialog(ahmet)

// ---- Kopyala ----
await page.goto(`${BASE}/projeler/${projectId}`)
await page.getByRole('button', { name: 'Düzenle' }).click()
await dialog(page).getByRole('button', { name: 'Projeyi kopyala' }).click()
await dialog(page).getByRole('button', { name: 'Evet, kopyasını oluştur' }).click()
await page.getByRole('heading', { name: 'Kumlu filtre (kopya)' }).waitFor()
const copyId = page.url().split('/').pop()
expect(copyId !== projectId, 'Kopyala opens the new project')
expect(
  sql(`select string_agg(name || ':' || status, ',' order by position) from public.project_steps where project_id = '${copyId}'`) ===
    'Şase imalatı:waiting,Paketleme ve sevkiyat:waiting',
  'with the same steps, not started',
)
expect(
  sql(
    `select count(*) from public.step_assignees a join public.project_steps s on s.id = a.step_id where s.project_id = '${copyId}'`,
  ) === '2' &&
    sql(`select (company_id is not null) || '|' || (due_date is null) from public.projects where id = '${copyId}'`) === 'true|true',
  'the same people and firma, and no delivery date',
)
await page.screenshot({ path: `${SHOTS}/113-kopya.png` })

// A second request for the same valve, from the copy: Toplu adds them up.
const copySase = sql(`select id from public.project_steps where project_id = '${copyId}' and name = 'Şase imalatı'`)
as('ahmet', `select public.step_action('${copySase}', 'start')`)
as(
  'ahmet',
  `select public.sorun_bildir('${copySase}', 'Malzeme eksik', null, 'Paslanmaz küresel vana 1/2" (DN15)', '4 adet', 'AISI 316L', (select malzeme_id from public.talepler where kind = 'malzeme' limit 1))`,
)

const selim = await open('selim', DESKTOP, 'selim', 'selim123')
await nav(selim, 'İşlerim')
await selim.getByRole('group', { name: 'Talep görünümü' }).getByRole('button', { name: 'Toplu' }).click()
const grup = selim.locator('.talep-grup', { hasText: 'Paslanmaz küresel vana 1/2" (DN15)' })
await grup.waitFor()
expect((await grup.innerText()).includes('8 adet') && (await grup.innerText()).includes('2 proje'), 'Toplu shows the valve once: 8 adet, 2 proje')
await grup.click()
expect((await selim.locator('.talep-grup-icinde [role=listitem]').count()) === 2, 'tapping it shows the two requests separately')
await selim.screenshot({ path: `${SHOTS}/114-toplu.png` })
await selim.getByRole('group', { name: 'Talep görünümü' }).getByRole('button', { name: 'Tek tek' }).click()
expect((await selim.locator('.talep-grup').count()) === 0, 'Tek tek shows each request on its own')

// ---- Öneri / sorun yaz ----
await ahmet.goto(`${BASE}/ayarlar`)
await ahmet.getByRole('heading', { name: 'Öneri / sorun yaz' }).waitFor()
await ahmet.getByLabel('Mesajınız').fill('Kaynak makinesi listesi de olsun.')
await ahmet.getByRole('button', { name: 'Gönder', exact: true }).click()
await ahmet.getByText('Teşekkürler, mesajınız gönderildi.').waitFor()
expect((await ahmet.getByText(/Gelen geri bildirimler/).count()) === 0, 'a Personel sends a message and does not see the list')
await ahmet.locator('.guide-item summary', { hasText: 'Sarf malzeme eksik' }).click()
await ahmet.getByText(/Matkap ucu, kaynak teli, boya/).waitFor()
ok('Nasıl kullanılır opens a section when tapped')
await ahmet.screenshot({ path: `${SHOTS}/115-ayarlar-telefon.png`, fullPage: true })

await page.goto(`${BASE}/ayarlar`)
const feedback = page.locator('.feedback', { hasText: 'Kaynak makinesi listesi de olsun.' })
await feedback.waitFor()
expect((await feedback.innerText()).includes('Ahmet Yılmaz'), 'the Genel Müdür sees the message with the name and date')
await feedback.getByRole('switch').or(feedback.locator('input[type=checkbox]')).first().click()
await page.locator('.feedback.is-done').waitFor()
expect(sql(`select cozuldu_at is not null from public.geri_bildirimler`) === 't', 'and marks it Çözüldü')
await page.screenshot({ path: `${SHOTS}/116-geri-bildirim.png`, fullPage: true })
await page.getByRole('link', { name: /Malzemeler/ }).click()
await page.getByRole('heading', { name: 'Malzemeler' }).waitFor()
ok('Ayarlar links to Malzemeler')

// ---- Özet periods ----
as('selim', `select public.step_action('${paket}', 'approve')`)
await nav(page, 'Özet')
await page.reload()
await page.getByRole('heading', { name: 'Bu hafta biten işler' }).waitFor()
await page.getByRole('group', { name: 'Dönem' }).getByRole('button', { name: 'Bu ay' }).click()
await page.getByRole('heading', { name: 'Bu ay biten işler' }).waitFor()
expect((await page.getByRole('region', { name: 'Bu ay biten işler' }).locator('.job').count()) === 1, 'Özet Bu ay lists the job finished this month')
await page.getByRole('group', { name: 'Dönem' }).getByRole('button', { name: 'Tümü' }).click()
await page.getByRole('heading', { name: 'Biten işler' }).waitFor()
await page.reload()
await page.getByRole('heading', { name: 'Biten işler' }).waitFor()
ok('Özet remembers Tümü after a reload')

// ---- security tidy-up ----
let refused = false
try {
  sql(`begin; set local role anon; select public.step_action('${sase}', 'start'); commit;`)
} catch {
  refused = true
}
expect(refused, 'someone not signed in cannot call the database functions')

await browser.close()
if (problems.length) {
  console.log('Browser problems:\n' + problems.join('\n'))
  process.exit(1)
}
console.log(`ALL ${step} LAUNCH CHECKS PASSED`)
