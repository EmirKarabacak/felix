import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { BildirimMetinVerisi } from '../../shared/bildirim'
import { musteriKodu } from '../../shared/rapor'
import { refreshDevice, sendWaiting, setBadge } from './bildirim'
import { friendly } from './errors'
import { locale, t } from './i18n'
import { canManage, fetchProfiles, isMissingColumn, seviyeLabel, supabase, type Bolum, type BolumKod, type DbStage, type Profile, type Seviye } from './supabase'

export type StepStatus = 'waiting' | 'active' | 'problem' | 'review' | 'done'

export type Project = {
  id: string
  code: string | null
  name: string
  due_date: string | null
  project_type_id: string | null
  company_id: string | null
  created_at: string
  /** When the product left the factory: "Projeyi teslim et" (0011). */
  teslim_at: string | null
}

export type Step = {
  id: string
  project_id: string
  step_type_id: string | null
  name: string
  position: number
  due_date: string | null
  status: StepStatus
  problem_reason: string | null
  problem_note: string | null
  started_at: string | null
  finished_at: string | null
  submitted_at: string | null
  /** Why a manager sent the step back, shown to the worker until it is handed in again. */
  review_note: string | null
  /** The photo taken at the latest finish (0009): a file of this step. */
  finish_photo_id: string | null
}

/** One line of a step's history: who did what and when. */
export type StepEvent = {
  id: string
  actor_id: string | null
  kind: string
  detail: string | null
  created_at: string
  /** The photo taken at this finish (0009). */
  dosya_id: string | null
}

export type NamedItem = { id: string; name: string }

/** A customer company. Everyone sees the name; only the CEO and managers get details. */
export type Company = NamedItem
export type CompanyDetails = {
  company_id: string
  contact_name: string | null
  email: string | null
  phone: string | null
  address: string | null
  notes: string | null
}
/** uzmanlik_id: the suggested uzmanlık, which also decides approval (0008). */
/** foto_gerekli (0012): a finish needs a photo; true before 0012 has run. */
export type StepType = NamedItem & { uzmanlik_id: string | null; foto_gerekli: boolean }
export type Uzmanlik = NamedItem
export type KisiUzmanlik = { user_id: string; uzmanlik_id: string; seviye: Seviye }

/** sarf (0012): a missing consumable; it does not stop the step. */
export type TalepKind = 'malzeme' | 'cizim' | 'sarf'
export type TalepStatus = 'acik' | 'siparis' | 'geldi' | 'cozuldu'
/** A request opened by "Sorun bildir": missing material or a wrong drawing. */
export type Talep = {
  id: string
  project_id: string
  step_id: string | null
  kind: TalepKind
  material: string | null
  quantity: string | null
  /** The quality picked with the material, e.g. "AISI 316L" (0012). */
  kalite: string | null
  /** The item picked from the material list; null when typed (0012). */
  malzeme_id: string | null
  note: string | null
  status: TalepStatus
  created_by: string | null
  created_at: string
  handler_id: string | null
  handled_at: string | null
  ordered_at: string | null
  closed_at: string | null
  closed_by: string | null
}

/** A file on a project (Ana doküman or another project file) or on a step. */
export type Dosya = {
  id: string
  project_id: string
  step_id: string | null
  ana: boolean
  name: string
  storage_path: string
  size: number | null
  mime: string | null
  uploaded_by: string | null
  created_at: string
  /** Set once the file is in Eski sürümler (replaced or deleted). */
  eski_at: string | null
  silindi: boolean
  /** Ticked for the customer's report (0011). */
  musteriye: boolean
}
/** One of my alerts (0010): the bell's list. */
export type Bildirim = BildirimMetinVerisi & { id: string; created_at: string; read_at: string | null }

export type ProjectTypeStep = { id: string; project_type_id: string; step_type_id: string; position: number }

type Raw = {
  projects: Project[]
  steps: Step[]
  assignees: { step_id: string; user_id: string }[]
  people: Profile[]
  bolumler: Bolum[]
  uzmanliklar: Uzmanlik[]
  /** Empty for Personel: the database shows levels only to Genel Müdür, IT and Bölüm Sorumluları. */
  kisiUzmanliklari: KisiUzmanlik[]
  talepler: Talep[]
  dosyalar: Dosya[]
  /** False until 0007 has been run: bölümler are then hidden. */
  bolumReady: boolean
  /** False until 0008 has been run: Uzmanlık, Talepler and Dosyalar are then hidden. */
  ready: boolean
  /** False until 0009 has been run: finishing then needs no photo. */
  photoReady: boolean
  /** My alerts, newest first. */
  bildirimler: Bildirim[]
  /** False until 0010 has been run: the bell and phone alerts are then hidden. */
  bildirimReady: boolean
  /** Customer keys, one per project. Empty for Personel. */
  anahtarlar: { project_id: string; anahtar: string }[]
  /** False until 0011 has been run: codes are then typed, and there is no report or delivery. */
  reportReady: boolean
  /** False until 0012 has been run: no material lists, sarf, feedback, Kopyala or photo switch. */
  launchReady: boolean
  stepTypes: StepType[]
  projectTypes: NamedItem[]
  projectTypeSteps: ProjectTypeStep[]
  companies: Company[]
  /** Empty for workers: the database does not give them contact details. */
  companyDetails: CompanyDetails[]
}

export type Workshop = Raw & {
  /** Steps of a project, in order. */
  stepsOf: (projectId: string) => Step[]
  /** People assigned to a step, by name. */
  assigneesOf: (stepId: string) => Profile[]
  person: (id: string) => Profile | undefined
  /** A person's uzmanlıklar with their level in each (Personel in İmalat only). */
  uzmanliklarOf: (personId: string) => (KisiUzmanlik & { name: string })[]
  /** "Kaynakçı · Usta, Elektrikçi · Kalfa" */
  uzmanlikText: (personId: string) => string
  uzmanlikName: (id: string | null) => string | undefined
  stepType: (id: string | null) => StepType | undefined
  bolumName: (id: string | null) => string | undefined
  bolumKod: (id: string | null) => BolumKod | undefined
  /** Requests of a step, or of a project, newest first. */
  taleplerOfStep: (stepId: string) => Talep[]
  taleplerOfProject: (projectId: string) => Talep[]
  /** Files of a step, or of a project itself (step_id null), current and old. */
  dosyalarOfStep: (stepId: string) => Dosya[]
  dosyalarOfProject: (projectId: string) => Dosya[]
  project: (id: string) => Project | undefined
  company: (id: string | null) => Company | undefined
  detailsOf: (companyId: string) => CompanyDetails | undefined
  projectsOf: (companyId: string) => Project[]
  /** Steps of a project type, in order, with the step type's name. */
  typeStepsOf: (projectTypeId: string) => (ProjectTypeStep & { name: string })[]
  /** How many of my alerts are unread. */
  unread: number
  /** The code a customer types to see the report (AF-26-014-K7PX); undefined for Personel. */
  musteriKodu: (projectId: string) => string | undefined
}

type WorkshopContextValue = {
  data: Workshop | null
  error: string | null
  reload: () => Promise<void>
  /** Runs a change, then reloads. Returns an error message, or null on success. */
  change: (work: () => PromiseLike<{ error: unknown }>) => Promise<string | null>
}

const WorkshopContext = createContext<WorkshopContextValue | null>(null)

const REFRESH_MS = 30_000

/** Which database updates have run, as found by the last load. It only ever goes up. */
let knownStage: DbStage | null = null

async function load(): Promise<Raw> {
  // Which columns people have tells which database updates have run. The
  // first load waits for that; later ones already know and ask for everything at once.
  const peopleLoad = fetchProfiles()
  const stage: DbStage = knownStage ?? (await peopleLoad).stage
  const ready = stage >= 8
  const none = Promise.resolve({ data: [], error: null })
  const STEP_COLUMNS =
    'id, project_id, step_type_id, name, position, due_date, status, problem_reason, problem_note, started_at, finished_at, submitted_at, review_note'
  const stepsQuery = (columns: string) => supabase.from('project_steps').select(columns).order('position')
  // The photo column comes with 0009; before it, read the steps without it.
  const loadSteps = async () => {
    if (!ready) return { result: await stepsQuery(STEP_COLUMNS), photoReady: false }
    const full = await stepsQuery(`${STEP_COLUMNS}, finish_photo_id`)
    if (!isMissingColumn(full.error)) return { result: full, photoReady: true }
    return { result: await stepsQuery(STEP_COLUMNS), photoReady: false }
  }
  const [projectsLoad, stepsLoad, assignees, stepTypesLoad, projectTypes, projectTypeSteps, companies, companyDetails, bolumler, uzmanliklar, kisiUzmanliklari, talepler, dosyalar, bildirimLoad, anahtarlar] = await Promise.all([
    loadProjects(),
    loadSteps(),
    supabase.from('step_assignees').select('step_id, user_id'),
    loadStepTypes(ready),
    supabase.from('project_types').select('id, name').order('name'),
    supabase.from('project_type_steps').select('id, project_type_id, step_type_id, position').order('position'),
    supabase.from('companies').select('id, name').order('name'),
    supabase.from('company_details').select('company_id, contact_name, email, phone, address, notes'),
    stage >= 7 ? supabase.from('bolumler').select(ready ? 'id, name, kod' : 'id, name').order('name') : none,
    ready ? supabase.from('uzmanliklar').select('id, name').order('name') : none,
    ready ? supabase.from('kisi_uzmanliklari').select('user_id, uzmanlik_id, seviye') : none,
    ready ? loadTalepler() : none,
    ready ? loadDosyalar() : none,
    // Alongside the rest, not after it: one more wait would slow every screen.
    loadBildirimler(ready),
    ready ? loadAnahtarlar() : Promise.resolve([]),
  ])
  const people = await peopleLoad
  if (people.error) throw people.error
  knownStage = people.stage
  const steps = stepsLoad.result
  const projects = projectsLoad.result
  const stepTypes = stepTypesLoad.result
  const failed = [projects, steps, assignees, stepTypes, projectTypes, projectTypeSteps, companies, companyDetails, bolumler, uzmanliklar, kisiUzmanliklari, talepler, dosyalar].find((r) => r.error)
  if (failed?.error) throw failed.error
  return {
    projects: (projects.data as unknown as Project[]).map((p) => ({ ...p, teslim_at: p.teslim_at ?? null })),
    steps: (steps.data as unknown as Step[]).map((s) => ({ ...s, finish_photo_id: s.finish_photo_id ?? null })),
    assignees: assignees.data as Raw['assignees'],
    people: people.data as Profile[],
    bolumler: (bolumler.data as unknown as Bolum[]).map((b) => ({ ...b, kod: b.kod ?? null })),
    uzmanliklar: uzmanliklar.data as Uzmanlik[],
    kisiUzmanliklari: kisiUzmanliklari.data as KisiUzmanlik[],
    talepler: (talepler.data as unknown as Talep[]).map((t) => ({ ...t, kalite: t.kalite ?? null, malzeme_id: t.malzeme_id ?? null })),
    dosyalar: (dosyalar.data as unknown as Dosya[]).map((d) => ({ ...d, musteriye: d.musteriye ?? false })),
    bolumReady: stage >= 7,
    ready,
    photoReady: stepsLoad.photoReady,
    bildirimler: bildirimLoad.rows,
    bildirimReady: bildirimLoad.ready,
    anahtarlar,
    reportReady: projectsLoad.reportReady,
    launchReady: stepTypesLoad.launchReady,
    stepTypes: (stepTypes.data as unknown as StepType[]).map((t) => ({
      ...t,
      uzmanlik_id: t.uzmanlik_id ?? null,
      foto_gerekli: t.foto_gerekli ?? true,
    })),
    projectTypes: projectTypes.data as NamedItem[],
    projectTypeSteps: projectTypeSteps.data as ProjectTypeStep[],
    companies: companies.data as Company[],
    companyDetails: companyDetails.data as CompanyDetails[],
  }
}

const isMissingTable = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === '42P01' || error.code === 'PGRST205' || /could not find the table|relation .* does not exist/i.test(error.message ?? ''))

// The delivery column (0011) tells whether codes, the report and delivery exist yet.
async function loadProjects() {
  const COLUMNS = 'id, code, name, due_date, project_type_id, company_id, created_at'
  const query = (columns: string) => supabase.from('projects').select(columns).order('created_at')
  const full = await query(`${COLUMNS}, teslim_at`)
  if (!isMissingColumn(full.error)) return { result: full, reportReady: true }
  return { result: await query(COLUMNS), reportReady: false }
}

// The photo switch (0012) tells whether the launch update's database part has run.
async function loadStepTypes(after0008: boolean) {
  const query = (columns: string) => supabase.from('step_types').select(columns).order('name')
  if (!after0008) return { result: await query('id, name'), launchReady: false }
  const full = await query('id, name, uzmanlik_id, foto_gerekli')
  if (!isMissingColumn(full.error)) return { result: full, launchReady: true }
  return { result: await query('id, name, uzmanlik_id'), launchReady: false }
}

async function loadTalepler() {
  const COLUMNS =
    'id, project_id, step_id, kind, material, quantity, note, status, created_by, created_at, handler_id, handled_at, ordered_at, closed_at, closed_by'
  const query = (columns: string) => supabase.from('talepler').select(columns).order('created_at')
  const full = await query(`${COLUMNS}, kalite, malzeme_id`)
  return isMissingColumn(full.error) ? query(COLUMNS) : full
}

async function loadDosyalar() {
  const COLUMNS = 'id, project_id, step_id, ana, name, storage_path, size, mime, uploaded_by, created_at, eski_at, silindi'
  const query = (columns: string) => supabase.from('dosyalar').select(columns).order('created_at')
  const full = await query(`${COLUMNS}, musteriye`)
  return isMissingColumn(full.error) ? query(COLUMNS) : full
}

/** Customer keys (0011). The database gives them only to Genel Müdür, IT and Bölüm Sorumluları. */
async function loadAnahtarlar(): Promise<Raw['anahtarlar']> {
  const { data, error } = await supabase.from('proje_anahtarlari').select('project_id, anahtar')
  if (isMissingTable(error)) return []
  if (error) throw error
  return data as Raw['anahtarlar']
}

/** My alerts. The table comes with 0010; before it, there is no bell. */
async function loadBildirimler(after0008: boolean): Promise<{ rows: Bildirim[]; ready: boolean }> {
  if (!after0008) return { rows: [], ready: false }
  const { data, error } = await supabase
    .from('bildirimler')
    .select('id, kind, project_id, step_id, adim, proje, kim, sebep, detay, created_at, read_at')
    .order('created_at', { ascending: false })
    .limit(100)
  if (isMissingTable(error)) return { rows: [], ready: false }
  if (error) throw error
  return { rows: data as Bildirim[], ready: true }
}

/** Marks one alert as read, or all of them. */
export function markRead(id?: string) {
  return supabase.rpc('bildirim_okundu', id ? { p_id: id } : {})
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'tr')

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key)
  if (list) list.push(value)
  else map.set(key, [value])
}

// İmalat first: it is where most people are.
const BOLUM_RANK: Record<BolumKod, number> = { imalat: 0, satinalma: 1, tasarim: 2, muhasebe: 3 }
const BOLUM_ORDER = (b: Bolum) => (b.kod ? BOLUM_RANK[b.kod] : 9)

function index(input: Raw): Workshop {
  // The database sorts by raw character codes, which puts Ş, Ç, Ö and İ last.
  const raw: Raw = {
    ...input,
    people: [...input.people].sort((a, b) => a.full_name.localeCompare(b.full_name, 'tr')),
    bolumler: [...input.bolumler].sort((a, b) => BOLUM_ORDER(a) - BOLUM_ORDER(b) || byName(a, b)),
    uzmanliklar: [...input.uzmanliklar].sort(byName),
    stepTypes: [...input.stepTypes].sort(byName),
    projectTypes: [...input.projectTypes].sort(byName),
    companies: [...input.companies].sort(byName),
  }
  const people = new Map(raw.people.map((p) => [p.id, p]))
  const projects = new Map(raw.projects.map((p) => [p.id, p]))
  const companies = new Map(raw.companies.map((c) => [c.id, c]))
  const details = new Map(raw.companyDetails.map((d) => [d.company_id, d]))
  const stepTypeName = new Map(raw.stepTypes.map((s) => [s.id, s.name]))
  const bolumById = new Map(raw.bolumler.map((b) => [b.id, b]))
  const stepTypes = new Map(raw.stepTypes.map((t) => [t.id, t]))
  const uzmanlikName = new Map(raw.uzmanliklar.map((u) => [u.id, u.name]))
  const uzmanliklarOf = new Map<string, (KisiUzmanlik & { name: string })[]>()
  for (const k of raw.kisiUzmanliklari) {
    const name = uzmanlikName.get(k.uzmanlik_id)
    if (!name) continue
    push(uzmanliklarOf, k.user_id, { ...k, name })
  }
  for (const list of uzmanliklarOf.values()) list.sort(byName)
  const newestFirst = (a: { created_at: string }, b: { created_at: string }) => b.created_at.localeCompare(a.created_at)
  const taleplerOfStep = new Map<string, Talep[]>()
  const taleplerOfProject = new Map<string, Talep[]>()
  for (const t of [...raw.talepler].sort(newestFirst)) {
    if (t.step_id) push(taleplerOfStep, t.step_id, t)
    push(taleplerOfProject, t.project_id, t)
  }
  const dosyalarOfStep = new Map<string, Dosya[]>()
  const dosyalarOfProject = new Map<string, Dosya[]>()
  for (const d of [...raw.dosyalar].sort(newestFirst)) {
    if (d.step_id) push(dosyalarOfStep, d.step_id, d)
    else push(dosyalarOfProject, d.project_id, d)
  }
  const anahtar = new Map(raw.anahtarlar.map((a) => [a.project_id, a.anahtar]))
  const steps = new Map<string, Step[]>()
  for (const s of raw.steps) {
    const list = steps.get(s.project_id)
    if (list) list.push(s)
    else steps.set(s.project_id, [s])
  }
  const assigned = new Map<string, Profile[]>()
  for (const a of raw.assignees) {
    const who = people.get(a.user_id)
    if (!who) continue
    const list = assigned.get(a.step_id)
    if (list) list.push(who)
    else assigned.set(a.step_id, [who])
  }
  const typeSteps = new Map<string, (ProjectTypeStep & { name: string })[]>()
  for (const t of raw.projectTypeSteps) {
    const row = { ...t, name: stepTypeName.get(t.step_type_id) ?? '' }
    const list = typeSteps.get(t.project_type_id)
    if (list) list.push(row)
    else typeSteps.set(t.project_type_id, [row])
  }
  return {
    ...raw,
    stepsOf: (id) => steps.get(id) ?? [],
    assigneesOf: (id) => assigned.get(id) ?? [],
    person: (id) => people.get(id),
    uzmanliklarOf: (id) => uzmanliklarOf.get(id) ?? [],
    uzmanlikText: (id) =>
      (uzmanliklarOf.get(id) ?? []).map((u) => `${u.name} · ${seviyeLabel(u.seviye)}`).join(', '),
    uzmanlikName: (id) => (id ? uzmanlikName.get(id) : undefined),
    stepType: (id) => (id ? stepTypes.get(id) : undefined),
    bolumName: (id) => (id ? bolumById.get(id)?.name : undefined),
    bolumKod: (id) => (id ? (bolumById.get(id)?.kod ?? undefined) : undefined),
    taleplerOfStep: (id) => taleplerOfStep.get(id) ?? [],
    taleplerOfProject: (id) => taleplerOfProject.get(id) ?? [],
    dosyalarOfStep: (id) => dosyalarOfStep.get(id) ?? [],
    dosyalarOfProject: (id) => dosyalarOfProject.get(id) ?? [],
    project: (id) => projects.get(id),
    company: (id) => (id ? companies.get(id) : undefined),
    detailsOf: (id) => details.get(id),
    projectsOf: (id) => raw.projects.filter((p) => p.company_id === id),
    typeStepsOf: (id) => typeSteps.get(id) ?? [],
    unread: raw.bildirimler.filter((b) => !b.read_at).length,
    musteriKodu: (id) => {
      const key = anahtar.get(id)
      const code = projects.get(id)?.code
      return key && code ? musteriKodu(code, key) : undefined
    },
  }
}

/** Loads the whole workshop once and keeps it fresh for every signed-in screen. */
export function WorkshopProvider({ children }: { children: ReactNode }) {
  const [raw, setRaw] = useState<Raw | null>(null)
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(0)
  const alerts = useRef(false)

  const reload = useCallback(async () => {
    const ticket = ++latest.current
    try {
      const next = await load()
      // A slower, older request must not overwrite a newer result.
      if (ticket !== latest.current) return
      setRaw(next)
      setError(null)
      if (next.bildirimReady && !alerts.current) {
        // Once per start: keep this phone registered, and send anything left waiting.
        alerts.current = true
        void refreshDevice()
        sendWaiting()
      }
    } catch (e) {
      if (ticket === latest.current) setError(friendly(e))
    }
  }, [])

  useEffect(() => {
    void reload()
    // Other people change things too: refresh quietly while the app is in view.
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reload()
    }, REFRESH_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    // A phone alert just arrived while Felix is open: show it in the bell now.
    const onWorker = (e: MessageEvent) => {
      if (e.data?.type === 'felix-bildirim') void reload()
    }
    navigator.serviceWorker?.addEventListener('message', onWorker)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      navigator.serviceWorker?.removeEventListener('message', onWorker)
    }
  }, [reload])

  const change = useCallback(
    async (work: () => PromiseLike<{ error: unknown }>) => {
      try {
        const { error } = await work()
        if (error) return friendly(error)
      } catch (e) {
        return friendly(e)
      }
      // The change may have made alerts for others: send them to their phones.
      if (alerts.current) sendWaiting()
      await reload()
      return null
    },
    [reload],
  )

  const data = useMemo(() => (raw ? index(raw) : null), [raw])
  const unread = data?.unread
  useEffect(() => {
    if (unread !== undefined && raw?.bildirimReady) setBadge(unread)
  }, [unread, raw?.bildirimReady])
  const value = useMemo(() => ({ data, error, reload, change }), [data, error, reload, change])
  return <WorkshopContext.Provider value={value}>{children}</WorkshopContext.Provider>
}

export function useWorkshop(): WorkshopContextValue {
  const value = useContext(WorkshopContext)
  if (!value) throw new Error('useWorkshop must be used inside WorkshopProvider')
  return value
}

/**
 * People split by bölüm, for pickers, with Genel Müdür and IT first and people
 * without a bölüm last. Before 0007 has run, or when nobody has a bölüm yet,
 * one untitled group.
 */
export function groupPeople(data: Workshop, people: Profile[]): { title: string | null; people: Profile[] }[] {
  if (!data.bolumReady || people.every((p) => !p.bolum_id)) return [{ title: null, people }]
  const known = new Set(data.bolumler.map((b) => b.id))
  const top = data.ready ? people.filter((p) => p.panel === 'ceo') : []
  const rest = people.filter((p) => !top.includes(p))
  return [
    { title: t('Genel Müdür ve IT'), people: top },
    ...data.bolumler.map((b) => ({ title: t(b.name), people: rest.filter((p) => p.bolum_id === b.id) })),
    { title: t('Bölüm seçilmedi'), people: rest.filter((p) => !p.bolum_id || !known.has(p.bolum_id)) },
  ].filter((g) => g.people.length > 0)
}

/** Genel Müdür, IT, Bölüm Sorumluları and Tasarım: they manage project files and open old versions. */
export function canManageFiles(data: Workshop, me: Profile): boolean {
  return canManage(me.panel) || data.bolumKod(me.bolum_id) === 'tasarim'
}

/** Who may move a request along: the managers, Satın alma for material and sarf, Tasarım for drawings. */
export function canHandleTalep(data: Workshop, me: Profile, talep: Pick<Talep, 'kind'>): boolean {
  if (canManage(me.panel)) return true
  const kod = data.bolumKod(me.bolum_id)
  return talep.kind === 'cizim' ? kod === 'tasarim' : kod === 'satinalma'
}

export const isOpen = (t: Pick<Talep, 'status'>) => t.status === 'acik' || t.status === 'siparis'

/** Turkish; shown through t(). */
export const TALEP_STATUS_LABEL: Record<TalepStatus, string> = {
  acik: 'Açık', // i18n-ok
  siparis: 'Sipariş verildi', // i18n-ok
  geldi: 'Geldi',
  cozuldu: 'Düzeltildi', // i18n-ok
}

export type TalepActionName = 'ilgilen' | 'siparis' | 'geldi' | 'cozuldu'

export function talepAction(id: string, action: TalepActionName) {
  return supabase.rpc('talep_action', { p_id: id, p_action: action })
}

/**
 * Reports a problem on a step. After 0008, "Malzeme eksik" and "Çizim hatalı"
 * also open a request; before it, only the step changes.
 */
export function reportProblem(
  data: Workshop,
  stepId: string,
  reason: string,
  note: string,
  material?: string,
  quantity?: string,
  kalite?: string,
  malzemeId?: string,
) {
  if (!data.ready) return stepAction(stepId, 'problem', reason, note)
  return supabase.rpc('sorun_bildir', {
    p_step_id: stepId,
    p_reason: reason,
    p_note: note || null,
    p_material: material || null,
    p_quantity: quantity || null,
    // Only after 0012, which added these arguments.
    ...(data.launchReady ? { p_kalite: kalite || null, p_malzeme_id: malzemeId || null } : {}),
  })
}

// ---- Dates and status, shared by every screen ----

// Made per language: the language is read when a date is shown.
const formats = new Map<string, { day: Intl.DateTimeFormat; dayYear: Intl.DateTimeFormat; moment: Intl.DateTimeFormat }>()
function format() {
  const loc = locale()
  let f = formats.get(loc)
  if (!f) {
    f = {
      day: new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short' }),
      dayYear: new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', year: 'numeric' }),
      moment: new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    }
    formats.set(loc, f)
  }
  return f
}

/** A stored date ("2026-10-24") as a local calendar day, never shifted by time zone. */
export function parseDay(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function today(): string {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

export function formatDay(value: string | null): string {
  if (!value) return ''
  const date = parseDay(value)
  const f = format()
  return (date.getFullYear() === new Date().getFullYear() ? f.day : f.dayYear).format(date)
}

export function formatMoment(value: string | null): string {
  return value ? format().moment.format(new Date(value)) : ''
}

/** Late means the due day has passed and the step is not finished. */
export function isLate(step: Pick<Step, 'due_date' | 'status'>): boolean {
  return step.status !== 'done' && !!step.due_date && step.due_date.slice(0, 10) < today()
}

export type Shown = 'done' | 'problem' | 'review' | 'late' | 'active' | 'waiting'

/** What a step is shown as. A problem outranks lateness; lateness outranks the rest. */
export function shownStatus(step: Pick<Step, 'due_date' | 'status'>): Shown {
  if (step.status === 'done') return 'done'
  if (step.status === 'problem') return 'problem'
  if (step.status === 'review') return 'review'
  if (isLate(step)) return 'late'
  return step.status
}

/** Turkish; shown through t(). */
export const SHOWN_LABEL: Record<Shown, string> = {
  done: 'Bitti',
  problem: 'Sorun bildirildi', // i18n-ok
  review: 'Onay bekliyor',
  late: 'Gecikti',
  active: 'Devam ediyor',
  waiting: 'Bekliyor',
}

/** Stored as written (in Turkish); shown through t(). "Sarf malzeme eksik" (0012) does not stop the step. */
export const PROBLEM_REASONS = ['Malzeme eksik', 'Sarf malzeme eksik', 'Çizim hatalı', 'Makine arızası', 'Başka bir sorun'] // i18n-ok
export const SARF_REASON = 'Sarf malzeme eksik' // i18n-ok

/** The reasons to offer: "Sarf malzeme eksik" only once 0012 has run. */
export const problemReasons = (data: Pick<Workshop, 'launchReady'>) =>
  data.launchReady ? PROBLEM_REASONS : PROBLEM_REASONS.filter((r) => r !== SARF_REASON)

/** A project is finished when it has steps and all of them are done. */
export function isFinished(steps: Step[]): boolean {
  return steps.length > 0 && steps.every((s) => s.status === 'done')
}

/** Calls the one function that changes a step's status (see the stage 2 migration). */
export type StepActionName = 'start' | 'finish' | 'problem' | 'approve' | 'reject' | 'reopen' | 'reset'

export function stepAction(stepId: string, action: StepActionName, reason?: string, note?: string, photoPath?: string) {
  return supabase.rpc('step_action', {
    p_step_id: stepId,
    p_action: action,
    p_reason: reason ?? null,
    p_note: note ?? null,
    // Only after 0009, which added this argument; before it the call would fail.
    ...(photoPath ? { p_photo_path: photoPath } : {}),
  })
}

/** A step's history, oldest first. Read when the step window opens. */
export async function fetchStepEvents(stepId: string, photoReady: boolean) {
  const columns = `id, actor_id, kind, detail, created_at${photoReady ? ', dosya_id' : ''}`
  const { data, error } = await supabase.from('step_events').select(columns).eq('step_id', stepId).order('created_at')
  const events = ((data ?? []) as unknown as StepEvent[]).map((e) => ({ ...e, dosya_id: e.dosya_id ?? null }))
  return { events, error }
}

/** Every step's history in a project, oldest first: for the report. */
export async function fetchProjectEvents(projectId: string, photoReady: boolean) {
  const columns = `id, step_id, actor_id, kind, detail, created_at${photoReady ? ', dosya_id' : ''}`
  const { data, error } = await supabase.from('step_events').select(columns).eq('project_id', projectId).order('created_at')
  const events = ((data ?? []) as unknown as (StepEvent & { step_id: string })[]).map((e) => ({ ...e, dosya_id: e.dosya_id ?? null }))
  return { events, error }
}

/** "Projeyi teslim et", or with false "Teslimi geri al" (0011). */
export function projeTeslim(projectId: string, teslim = true) {
  return supabase.rpc('proje_teslim', { p_project_id: projectId, p_teslim: teslim })
}

/** "Yeni kod": the customer code changes and the old one stops working. */
export function musteriKoduYenile(projectId: string) {
  return supabase.rpc('musteri_kodu_yenile', { p_project_id: projectId })
}

/** Ticks a photo or project file for the customer's report, or unticks it. */
export function dosyaMusteriye(id: string, on: boolean) {
  return supabase.rpc('dosya_musteriye', { p_id: id, p_musteriye: on })
}

/** Monday 00:00 of this week, local time. */
export function startOfWeek(now = new Date()): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return start
}
