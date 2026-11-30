import { ArrowUpRight, Boxes, Cuboid, PawPrint, Sparkles } from 'lucide-react'
import { Link } from 'react-router'
import { PITTURA_SCENES, sceneUrl } from '../world/pitturaScenes'

export default function SceneLab() {
  return (
    <div className="space-y-8" data-testid="scene-lab">
      <header className="max-w-[760px]">
        <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
          <Boxes size={14} /> Visual scene lab
        </div>
        <h1 className="font-display mt-4 text-[42px] leading-[0.98] md:text-[58px]">
          A cabinet of<br /><em>higher-detail places.</em>
        </h1>
        <p className="mt-4 max-w-[640px] text-[13px] leading-relaxed text-muted-foreground">
          These are standalone visual prototypes, kept separate from the live multiplayer scene while their geometry,
          collisions and pet integration are evaluated. Open one here before promoting it into Home or the world.
        </p>
        <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#d8c9b7] bg-[#f4ecdf] px-3 py-2 text-[10px] text-[#725b45]">
          <Sparkles size={13} /> Preview only · not yet part of shared-world state
        </div>
      </header>

      <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-label="Pittura scenes">
        {PITTURA_SCENES.map((scene, index) => (
          <Link
            key={scene.id}
            to={`/scene-lab/${scene.id}`}
            data-testid="scene-card"
            data-scene-url={sceneUrl(scene)}
            className="group overflow-hidden rounded-[26px] border border-border/75 bg-card shadow-[0_22px_60px_-34px_rgba(33,50,42,.55)] transition hover:-translate-y-1 hover:border-neutral-400"
          >
            <div
              className="relative aspect-[16/10] overflow-hidden p-5"
              style={{ background: `radial-gradient(circle at 68% 28%, ${scene.soft}, transparent 49%), linear-gradient(145deg, ${scene.accent}, ${scene.soft})` }}
            >
              <span className="absolute left-5 top-5 rounded-full border border-white/45 bg-black/10 px-2.5 py-1 text-[8px] font-semibold uppercase tracking-[0.18em] text-white/90 backdrop-blur">
                {scene.kind === 'interior' ? 'Interior prototype' : 'World prototype'}
              </span>
              <span className="font-display absolute bottom-4 right-5 text-[62px] italic leading-none text-white/20">0{index + 1}</span>
              <span className="absolute bottom-5 left-5 grid h-12 w-12 place-items-center rounded-2xl border border-white/40 bg-white/20 text-white shadow-lg backdrop-blur">
                <Cuboid size={22} strokeWidth={1.5} />
              </span>
            </div>
            <div className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.18em] text-muted-foreground">{scene.subtitle}</p>
                  <h2 className="font-display mt-1 text-[24px] italic leading-tight text-foreground">{scene.title}</h2>
                </div>
                <ArrowUpRight size={17} className="mt-1 shrink-0 text-muted-foreground transition group-hover:text-foreground" />
              </div>
              <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">{scene.description}</p>
              <span className="mt-4 inline-flex text-[10px] font-semibold uppercase tracking-[0.16em] text-[#496457]">Open scene →</span>
            </div>
          </Link>
        ))}
      </section>

      <section className="card-soft flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between" data-testid="model-lab-entry">
        <div className="flex items-start gap-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#f0e1c5] text-[#8c6132]"><PawPrint size={20} /></span>
          <div>
            <p className="kicker">Companion asset lab</p>
            <h2 className="font-display mt-1 text-[24px] italic">Inspect the mouth meshes and asset pipeline.</h2>
            <p className="mt-1 max-w-[650px] text-[11.5px] leading-relaxed text-muted-foreground">
              Preview all ten lightweight runtime mouth assets in one WebGL viewport and see how Blender sources, world models,
              scene archives and visual-regression evidence connect to the shipped product.
            </p>
          </div>
        </div>
        <Link to="/model-lab" className="btn-ink shrink-0">Open Model Lab <ArrowUpRight size={14} /></Link>
      </section>

      <section className="card-soft flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="font-display text-[22px] italic">Promotion rule</h2>
          <p className="mt-1 max-w-[720px] text-[11.5px] leading-relaxed text-muted-foreground">
            A scene moves into Home or the shared world only after it uses local dependencies, fits the frame-time budget,
            supplies collision and loading behavior, and preserves the current pet, save and multiplayer contracts.
          </p>
        </div>
        <Link to="/help" className="btn-ghost shrink-0">Integration notes</Link>
      </section>
    </div>
  )
}
