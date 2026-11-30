import { ArrowLeft, ArrowUpRight, Box, Info } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { useState } from 'react'
import { sceneById, sceneUrl } from '../world/pitturaScenes'

export default function SceneViewer() {
  const navigate = useNavigate()
  const { sceneId } = useParams()
  const scene = sceneById(sceneId)
  const [frameLoaded, setFrameLoaded] = useState(false)

  if (!scene) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#f3eee5] p-6 text-center">
        <div className="card-soft max-w-md p-8">
          <Box className="mx-auto text-muted-foreground" size={28} />
          <h1 className="font-display mt-4 text-[30px] italic">Scene not found.</h1>
          <Link to="/scene-lab" className="btn-ink mt-6">Back to Scene Lab</Link>
        </div>
      </main>
    )
  }

  const url = sceneUrl(scene)

  return (
    <main className="fixed inset-0 flex flex-col bg-[#132a24] text-white" data-testid="scene-viewer">
      <header className="flex min-h-14 items-center justify-between gap-3 border-b border-white/12 bg-[#17352e] px-3 py-2 md:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/20 bg-white/10 hover:bg-white/18"
            onClick={() => navigate('/scene-lab')}
            aria-label="Back to Scene Lab"
          >
            <ArrowLeft size={16} />
          </button>
          <div className="min-w-0">
            <p className="text-[8px] font-semibold uppercase tracking-[0.2em] text-white/45">Standalone visual prototype</p>
            <h1 className="font-display truncate text-[19px] italic leading-tight">{scene.title}</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full bg-white/8 px-2.5 py-1.5 text-[9px] text-white/58 sm:flex">
            <Info size={11} /> Click inside to interact
          </span>
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="flex h-9 items-center gap-1.5 rounded-full bg-[#f0cb83] px-3 text-[10px] font-semibold text-[#3d321d] hover:bg-[#f5d899]"
          >
            Standalone <ArrowUpRight size={13} />
          </a>
        </div>
      </header>
      <div className="relative min-h-0 flex-1">
        <iframe
          src={url}
          title={`${scene.title} visual prototype`}
          className="h-full min-h-0 w-full border-0 bg-black"
          data-testid="scene-frame"
          aria-busy={!frameLoaded}
          onLoad={() => setFrameLoaded(true)}
          allow="fullscreen; autoplay; gamepad; accelerometer; gyroscope; xr-spatial-tracking"
        />
        {!frameLoaded && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-[#132a24]" role="status">
            <div className="text-center">
              <span className="mx-auto block h-2.5 w-2.5 animate-pulse rounded-full bg-[#f0cb83]" />
              <p className="font-display mt-4 text-[24px] italic text-[#f4dfb5]">Opening {scene.title}…</p>
              <p className="mt-2 text-[9px] uppercase tracking-[0.18em] text-white/40">Preparing the local Three.js runtime</p>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
