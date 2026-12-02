import { useState } from 'react'
import { useTranslation } from '../lib/i18n'

const goal = ['☀', '🌿', '🌷', '🐾']

export default function ParkPuzzle({ onFinish }: { onFinish: () => void }) {
  const tr = useTranslation()
  const [tiles, setTiles] = useState([goal[2], goal[0], goal[3], goal[1]])
  const [selected, setSelected] = useState<number | null>(null)
  const solved = tiles.every((tile, index) => tile === goal[index])
  return (
    <div className="space-y-2">
      <p className="text-xs">Swap two tiles to help your friend match {goal.join(' ')}.</p>
      <div className="grid grid-cols-4 gap-1">
        {tiles.map((tile, index) => <button key={tile} aria-label={`Tile ${index + 1}: ${tile}`} aria-pressed={selected === index}
          disabled={solved} className={`btn-ghost px-2 ${selected === index ? 'ring-2 ring-primary' : ''}`} onClick={() => {
            if (selected === null) { setSelected(index); return }
            setTiles(current => current.map((value, i) => i === index ? current[selected] : i === selected ? current[index] : value))
            setSelected(null)
          }}>{tile}</button>)}
      </div>
      <button className="btn-ink w-full" disabled={!solved} onClick={onFinish}>{tr("Finish puzzle")}</button>
    </div>
  )
}
