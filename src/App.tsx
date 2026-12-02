import { lazy, Suspense, useEffect } from 'react'
import { useCarePreferences } from './lib/care-preferences'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { BookOpen, CircleHelp, Globe2, Home, Monitor, Palette, PawPrint, Settings, Volume2, VolumeX } from 'lucide-react'
import { Toaster } from 'sonner'
import { PetProvider, usePet } from './lib/store'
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

const World = lazy(() => import('./pages/World'))
const SceneLab = lazy(() => import('./pages/SceneLab'))
const SceneViewer = lazy(() => import('./pages/SceneViewer'))
const ModelLab = lazy(() => import('./pages/ModelLab'))
const Moderation = lazy(() => import('./pages/Moderation'))
const DoodlePark = lazy(() => import('./pages/DoodlePark'))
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
  const { state, update, setDesktop } = usePet()
  const { user } = useAuth()
  return (
    <div className="flex min-h-dvh bg-background" data-color-safe={state.colorSafe ? 'true' : undefined}>
      <a href="#main-content" className="sr-only z-[100] rounded-full bg-primary px-4 py-3 text-[12px] font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to main content
      </a>
      {/* ——— slim monochrome rail ——— */}
      <aside className="fixed bottom-0 z-20 flex h-16 w-full flex-row items-center justify-around border-t border-border/70 bg-card/90 px-2 backdrop-blur md:sticky md:top-0 md:h-dvh md:w-[104px] md:flex-col md:justify-start md:border-r md:border-t-0 md:px-3 md:py-8">
        <NavLink to="/" className="group mb-0 hidden flex-col items-center gap-1.5 md:flex" aria-label="Virtual Pet home">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-primary text-primary-foreground transition-transform duration-200 group-hover:scale-105">
            <PawPrint size={19} strokeWidth={1.8} />
          </span>
          <span className="font-display whitespace-nowrap text-[13px] italic tracking-tight">virtual pet.</span>
        </NavLink>
        <nav className="flex w-full flex-row items-center justify-around gap-1 md:mt-14 md:flex-col md:gap-2" aria-label={tr("Main navigation")}>
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to} end={to === '/'} aria-label={label}
              className={({ isActive }) =>
                `flex min-h-14 min-w-[52px] flex-col items-center justify-center gap-1 rounded-2xl px-2.5 py-1.5 text-[10px] tracking-wide transition-all duration-200 ${
                  isActive ? 'bg-primary text-primary-foreground shadow-[0_6px_16px_-6px_rgba(0,0,0,0.45)]' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`
              }>
              <Icon size={19} strokeWidth={1.7} />
              <span className="block max-w-[72px] text-center text-[10px] leading-[1.05] md:max-w-none">{tr(label)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto hidden flex-col gap-2 md:flex">
          <NavLink to="/help" className={({ isActive }) => `icon-btn ${isActive ? 'border-primary text-foreground' : ''}`} aria-label={tr("Guide")}>
            <CircleHelp size={17} strokeWidth={1.7} />
          </NavLink>
          <NavLink to="/settings" className={({ isActive }) => `icon-btn ${isActive ? 'border-primary text-foreground' : ''}`} aria-label={tr("Preferences")}>
            <Settings size={17} strokeWidth={1.7} />
          </NavLink>
        </div>
      </aside>

      <div className="min-w-0 flex-1 pb-16 md:pb-0">
        <header className="sticky top-0 z-10 flex h-[72px] items-center justify-between border-b border-border/60 bg-background/85 px-5 backdrop-blur-md md:px-10">
          <p className="min-w-0 truncate text-[12px] text-muted-foreground">
            {trialMode && <span className="mr-2 text-clay">{tr('Guest trial')} /</span>}
            <span className="hidden sm:inline">{tr('Your quiet corner')} <span className="mx-2 text-border">/</span></span>
            <span className="font-display text-[14px] italic text-foreground sm:hidden">{state.custom.name}{state.custom.name.endsWith('s') ? '’' : '’s'} corner</span>
            <span className="hidden font-display text-[15px] italic text-foreground sm:inline">{state.custom.name}</span>
          </p>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 text-[11px] tracking-wide text-muted-foreground sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-neutral-800" /> A little company, out in the world
            </span>
            <button className={`icon-btn hidden sm:inline-grid ${state.desktop ? 'border-clay text-clay' : ''}`} aria-pressed={state.desktop}
              aria-label={state.desktop ? 'Hide desktop companion' : 'Keep on desktop'} title="Keep on desktop"
              onClick={() => setDesktop(!state.desktop)}>
              <Monitor size={16} strokeWidth={1.7} />
            </button>
            <FloatingCompanion />
            {trialMode && <button className="btn-ghost" onClick={endTrial}>{tr('End trial')}</button>}
            <button className="icon-btn" aria-pressed={state.quiet} aria-label={state.quiet ? 'Turn off quiet mode' : 'Turn on quiet mode'}
              onClick={() => update(s => { s.quiet = !s.quiet; return s })}>
              {state.quiet ? <VolumeX size={16} strokeWidth={1.7} /> : <Volume2 size={16} strokeWidth={1.7} />}
            </button>
            <NavLink to="/help" aria-label="Help and guide" className="icon-btn md:hidden">
              <CircleHelp size={16} strokeWidth={1.7} />
            </NavLink>
            <NavLink to="/settings" aria-label="Account and preferences" className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-neutral-200 font-display text-[16px] italic text-neutral-600 transition hover:ring-2 hover:ring-neutral-300">
              {user?.avatarUrl ? <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" /> : user ? user.displayName.slice(0, 1).toUpperCase() : 'v'}
            </NavLink>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1280px] px-5 pb-10 pt-8 outline-none md:px-10">
          <Routes>
            <Route path="/" element={<Care />} />
            <Route path="/doodle-park" element={<Suspense fallback={<p role="status">Loading Doodle Park…</p>}><DoodlePark /></Suspense>} />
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
        <Toaster position="bottom-center" toastOptions={{ style: { background: '#171717', color: '#f5f5f4', border: '1px solid #333', borderRadius: '14px' } }} />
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
    <div className="grid min-h-dvh place-items-center bg-[#173d34] text-[#f8f2e6]">
      <div className="text-center">
        <span className="mx-auto block h-2 w-2 animate-pulse rounded-full bg-[#f0cb83]" />
        <p className="font-display mt-4 text-[24px] italic text-[#f0c57d]">Opening the scene prototype…</p>
      </div>
    </div>
  )
}

function WorldLoading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-[#173d34] text-[#f8f2e6]">
      <div className="text-center">
        <span className="mx-auto grid h-14 w-14 animate-pulse place-items-center rounded-2xl border border-white/20 bg-white/10">
          <PawPrint size={24} strokeWidth={1.6} />
        </span>
        <p className="font-display mt-5 text-[24px] italic text-[#f0c57d]">Opening the meadow…</p>
        <p className="mt-2 text-[10px] uppercase tracking-[0.2em] text-white/45">Preparing the shared world</p>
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
import { useTranslation } from './lib/i18n'
