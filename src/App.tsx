import { lazy, Suspense, useEffect } from 'react'
import { useCarePreferences } from './lib/care-preferences'
import { useTranslation } from './lib/i18n'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { BookOpen, CircleHelp, Globe2, Home, Palette, PawPrint, Settings, Volume2, VolumeX } from 'lucide-react'
import { toast, Toaster } from 'sonner'
import { PetProvider, usePet } from './lib/store'
import { UI_THEMES } from './types/pet'
import { AuthProvider, useAuth } from './lib/auth'
import DesktopPet from './components/DesktopPet'
import Care from './pages/Care'
import Customize from './pages/Customize'
import Memories from './pages/Memories'
import SettingsPage from './pages/Settings'
import Help from './pages/Help'
import FocusClock from './components/FocusClock'
import FloatingCompanion from './components/FloatingCompanion'
import { endTrial, trialMode } from './lib/profile-storage'
import { doodleScenes } from './lib/doodle-scenes'

const World = lazy(() => import('./pages/World'))
const SceneLab = lazy(() => import('./pages/SceneLab'))
const SceneViewer = lazy(() => import('./pages/SceneViewer'))
const ModelLab = lazy(() => import('./pages/ModelLab'))
const Moderation = lazy(() => import('./pages/Moderation'))
const DoodlePark = lazy(() => import('./pages/DoodlePark'))
const MeadowModel = lazy(() => import('./pages/MeadowModel'))
const ParkDate = lazy(() => import('./pages/ParkDate'))

const NAV = [
  { to: '/', icon: Home, label: 'My room' },
  { to: '/customize', icon: Palette, label: 'Customize' },
  { to: '/world', icon: Globe2, label: 'Shared meadow' },
  { to: '/memories', icon: BookOpen, label: 'Memories' },
]

const ROUTE_META: Array<[string, string]> = [
  ['/customize', 'Customize'],
  ['/world', 'Sunny Meadow'],
  ['/memories', 'Memories'],
  ['/settings', 'Settings'],
  ['/help', 'Help and guide'],
  ['/scene-lab', 'Scene Lab'],
  ['/model-lab', 'Model Lab'],
  ['/moderation', 'Moderation'],
  ['/park', 'Sunny Meadow'],
  ['/doodle-park', 'Doodle Park'],
  ['/park-date', 'Park activities'],
]

function routeMeta(pathname: string) {
  if (pathname.startsWith('/scene-lab/')) return { label: 'Scene prototype', title: 'Scene prototype · Virtual Pet' }
  const match = ROUTE_META.find(([path]) => pathname === path || pathname.startsWith(`${path}/`))
  if (!match) return { label: 'My room', title: 'My room · Virtual Pet' }
  return { label: match[1], title: `${match[1]} · Virtual Pet` }
}

function RouteAnnouncer() {
  const location = useLocation()
  const meta = routeMeta(location.pathname)

  useEffect(() => {
    document.title = meta.title
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  }, [location.pathname, meta.title])

  return <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="route-announcer">{meta.label} page loaded</div>
}

function Shell() {
  const tr = useTranslation()
  const { language } = useCarePreferences()
  useEffect(() => { document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en' }, [language])
  const { state, update } = usePet()
  const { user } = useAuth()
  const activeUiTheme = UI_THEMES.find(theme => theme.id === (state.uiTheme || 'mochi-clay')) ?? UI_THEMES[1]
  const cycleUiTheme = () => {
    const idx = UI_THEMES.findIndex(theme => theme.id === activeUiTheme.id)
    const next = UI_THEMES[(idx + 1) % UI_THEMES.length]
    update(s => { s.uiTheme = next.id; return s })
    toast(`Switched UI skin to ${next.label}.`)
  }
  return (
    <div className="flex min-h-dvh" data-color-safe={state.colorSafe ? 'true' : undefined}>
      <a href="#main-content" className="ui-gradient-cta sr-only z-[100] rounded-full px-4 py-3 text-[12px] font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to main content
      </a>
      {/* ——— floating themed rail ——— */}
      <aside className="ui-shell-rail fixed bottom-2 left-2 right-2 z-20 flex h-16 flex-row items-center justify-around rounded-[24px] border border-white/85 px-2 md:sticky md:top-4 md:my-4 md:ml-4 md:h-[calc(100dvh-2rem)] md:w-[116px] md:flex-col md:justify-start md:rounded-[28px] md:px-3 md:py-6">
        <NavLink to="/" className="group mb-0 hidden flex-col items-center gap-2 md:flex" aria-label="Virtual Pet home">
          <span className="ui-gradient-sec grid h-12 w-12 place-items-center rounded-2xl transition-transform duration-200 group-hover:scale-105">
            <PawPrint size={20} strokeWidth={1.9} />
          </span>
          <span className="font-display whitespace-nowrap text-[13px] tracking-tight text-foreground">virtual pet.</span>
        </NavLink>
        <nav className="flex w-full flex-row items-center justify-around gap-1 md:mt-10 md:flex-col md:gap-2.5" aria-label={tr("Main navigation")}>
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to} end={to === '/'} aria-label={label}
              className={({ isActive }) =>
                `flex min-h-12 min-w-[56px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-2 text-[10px] font-semibold tracking-wide transition-all duration-200 md:w-full ${
                  isActive
                    ? 'ui-gradient-cta'
                    : 'text-muted-foreground hover:bg-white/65 hover:text-foreground'
                }`
              }>
              <Icon size={18} strokeWidth={1.8} />
              <span className="block max-w-[72px] text-center text-[10px] leading-[1.05] md:max-w-none">{tr(label)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden w-full flex-col items-center gap-2.5 md:flex">
          <NavLink to="/help" className={({ isActive }) => `icon-btn ${isActive ? 'ui-accent-text ring-2 ring-primary/40' : ''}`} aria-label={tr("Guide")}>
            <CircleHelp size={17} strokeWidth={1.8} />
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => `icon-btn ${isActive ? 'ui-accent-text ring-2 ring-primary/40' : ''}`} aria-label={tr("Preferences")}>
            <Settings size={17} strokeWidth={1.8} />
          </NavLink>
          <NavLink to="/settings" className="neu-inset mt-2 flex w-full items-center gap-2 rounded-2xl p-2 text-left transition hover:ring-1 hover:ring-primary/35">
            <span className="ui-gradient-alt grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full text-[12px] font-bold">
              {user?.avatarUrl ? <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" /> : (state.custom.name || 'V').slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[10.5px] font-semibold text-foreground">{state.custom.name}</span>
              <span className="block truncate text-[9px] text-muted-foreground">{user ? 'Cloud' : 'Guest'}</span>
            </span>
          </NavLink>
        </div>
      </aside>

      <div className="min-w-0 flex-1 pb-20 md:pb-0">
        <header className="ui-shell-header sticky top-0 z-30 h-16 border-b border-white/75">
          <div className="mx-auto flex h-full max-w-[1280px] items-center justify-between gap-3 px-4 md:px-7">
            <div className="neu-inset flex min-w-0 items-center gap-2 rounded-full px-3.5 py-1.5">
              <span className="ui-gradient-sec h-2 w-2 shrink-0 rounded-full" />
              <p className="min-w-0 truncate text-[12px] text-muted-foreground">
                {trialMode && <span className="mr-2 text-clay">{tr('Guest trial')} /</span>}
                <span className="hidden sm:inline">{tr('Your quiet corner')} <span className="mx-1.5 text-border">/</span></span>
                <span className="font-semibold text-foreground sm:hidden">{state.custom.name}{state.custom.name.endsWith('s') ? '’' : '’s'} corner</span>
                <span className="hidden font-semibold text-foreground sm:inline">{state.custom.name}</span>
              </p>
            </div>
            <div className="neu-card flex items-center gap-1 rounded-full p-1">
              <span className="hidden items-center gap-1.5 rounded-full bg-white/60 px-3 py-1 text-[11px] font-medium text-muted-foreground lg:flex">
                <span className="ui-gradient-sec h-2 w-2 rounded-full" /> Companion ready
              </span>
              <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-foreground transition hover:bg-white/80" onClick={cycleUiTheme}
                aria-label={`UI skin: ${activeUiTheme.label}. Click to switch.`} title={`Switch UI skin (${activeUiTheme.label})`} data-testid="ui-theme-cycle">
                <Palette size={13} className="ui-accent-text" />
                <span className="hidden sm:inline">{activeUiTheme.label}</span>
              </button>
              <FloatingCompanion />
              {trialMode && <button className="btn-ghost" onClick={endTrial}>{tr('End trial')}</button>}
              <button className="inline-grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition hover:bg-white/80 hover:text-foreground" aria-pressed={state.quiet} aria-label={state.quiet ? 'Turn off quiet mode' : 'Turn on quiet mode'}
                onClick={() => update(s => { s.quiet = !s.quiet; return s })}>
                {state.quiet ? <VolumeX size={14} strokeWidth={1.8} /> : <Volume2 size={14} strokeWidth={1.8} />}
              </button>
              <NavLink to="/help" aria-label="Help and guide" className="inline-grid h-8 w-8 place-items-center rounded-full text-muted-foreground transition hover:bg-white/80 hover:text-foreground md:hidden">
                <CircleHelp size={14} strokeWidth={1.8} />
              </NavLink>
              <NavLink to="/settings" aria-label="Account and preferences" className="ui-gradient-alt grid h-8 w-8 place-items-center overflow-hidden rounded-full border border-white/85 text-[12px] font-semibold transition hover:scale-105">
                {user?.avatarUrl ? <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" /> : user ? user.displayName.slice(0, 1).toUpperCase() : 'v'}
              </NavLink>
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1280px] px-4 pb-8 pt-4 outline-none md:px-7">
          <Routes>
            <Route path="/" element={<Care />} />
            <Route path="/doodle-park" element={<Suspense fallback={<p role="status">Loading Doodle Park…</p>}><DoodlePark /></Suspense>} />
            {doodleScenes.map(scene => <Route key={scene.id} path={`/doodle-park/${scene.id}`}
              element={<Suspense fallback={<SceneLoading />}><MeadowModel scene={scene} /></Suspense>} />)}
            <Route path="/park-date" element={<Suspense fallback={<p role="status">Loading park activities…</p>}><ParkDate /></Suspense>} />
            <Route path="/customize" element={<Customize />} />
            <Route path="/park" element={<Navigate to="/world" replace />} />
            <Route path="/memories" element={<Memories />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/help" element={<Help />} />
            <Route path="/scene-lab" element={<Suspense fallback={<SceneLoading />}><SceneLab /></Suspense>} />
            <Route path="/model-lab" element={<Suspense fallback={<LabLoading />}><ModelLab /></Suspense>} />
            <Route path="/moderation" element={<Suspense fallback={<LabLoading />}><Moderation /></Suspense>} />
          </Routes>
          <FocusClock />
          <footer className="mt-12 flex items-center justify-between text-[10px] uppercase tracking-[0.18em] text-muted-foreground/70">
            <span>{user ? 'Cloud account connected' : 'Guest save on this device · No account needed'}</span>
            <span>Virtual Pet — care, play and a shared meadow</span>
          </footer>
        </main>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <PetProvider>
        <RouteAnnouncer />
        <Routes>
          <Route path="/world" element={<Suspense fallback={<WorldLoading />}><World /></Suspense>} />
          <Route path="/scene-lab/:sceneId" element={<Suspense fallback={<SceneLoading />}><SceneViewer /></Suspense>} />
          <Route path="*" element={<ShellWithDesktop />} />
        </Routes>
        <Toaster position="bottom-center" toastOptions={{ style: { background: 'var(--ui-dialog-bg)', color: 'hsl(var(--foreground))', border: '1px solid rgba(255,255,255,0.9)', borderRadius: '18px', boxShadow: '8px 8px 18px var(--ui-shadow-dark), -6px -6px 14px var(--ui-shadow-light)' } }} />
      </PetProvider>
    </AuthProvider>
  )
}

function ShellWithDesktop() {
  const { state } = usePet()
  const location = useLocation()
  const pageHasPrimaryViewport = location.pathname === '/'
    || location.pathname === '/customize'
    || location.pathname.startsWith('/scene-lab')
    || location.pathname === '/model-lab'
  return (
    <>
      <Shell />
      {state.desktop && !pageHasPrimaryViewport && <DesktopPet />}
    </>
  )
}

function SceneLoading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-[#EEF2FA] text-foreground">
      <div className="neu-card px-8 py-6 text-center">
        <span className="mx-auto block h-2.5 w-2.5 animate-pulse rounded-full bg-[#5E8BFF]" />
        <p className="font-display mt-4 text-[22px]">Opening the scene prototype…</p>
      </div>
    </div>
  )
}

function WorldLoading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-[#EEF2FA] text-foreground">
      <div className="neu-card px-10 py-8 text-center">
        <span className="mx-auto grid h-14 w-14 animate-pulse place-items-center rounded-2xl bg-[linear-gradient(135deg,#5E8BFF_0%,#5EE6EB_100%)] text-white shadow-[0_8px_18px_-6px_rgba(94,139,255,0.65)]">
          <PawPrint size={24} strokeWidth={1.8} />
        </span>
        <p className="font-display mt-5 text-[24px]">Opening the meadow…</p>
        <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Preparing the shared world</p>
      </div>
    </div>
  )
}

function LabLoading() {
  return (
    <div className="grid min-h-[420px] place-items-center rounded-[28px] border border-border/70 bg-card text-center" role="status">
      <div>
        <span className="mx-auto block h-2 w-2 animate-pulse rounded-full bg-[#b87849]" />
        <p className="font-display mt-3 text-[22px] italic">Preparing the model lab…</p>
      </div>
    </div>
  )
}
