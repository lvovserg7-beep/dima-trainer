import type { Star } from '../session'
import type { ThemeId } from '../shared'
import { StarIcon } from './ui'

const planets = ['#e59a6b', '#7fb3d9', '#c9a6dd', '#8fc9a4', '#e3c26a']

/** A stop that has not been reached yet. */
function Stop({ theme, index }: { theme: ThemeId; index: number }) {
  if (theme === 'space') return <div className="h-7 w-7 rounded-full" style={{ backgroundColor: planets[index % planets.length] }} />
  if (theme === 'animals') return <img src="images/paw.svg" alt="" className="h-10 w-10 opacity-45" />
  if (theme === 'robots') return <img src="images/shesternya.svg" alt="" className="h-7 w-7 opacity-60" />
  if (theme === 'sea') return <img src="images/yakor.svg" alt="" className="h-8 w-8 opacity-50" />
  if (theme === 'farm') return <img src="images/yaytso.svg" alt="" className="h-8 w-8 opacity-55" />
  return <div className="h-7 w-7 rounded-full border-4 border-[#b9a988] bg-white" />
}

const track: Record<ThemeId, string> = {
  space: 'h-1 border-t-4 border-dotted border-[#6f82bb]',
  cars: 'h-5 rounded-full bg-[#b8ad9b]',
  robots: 'h-2 rounded-full bg-[#b5d3c1]',
  animals: 'h-1 border-t-4 border-dashed border-[#bccb8e]',
  sea: 'h-2 rounded-full bg-[#8ebfd4]',
  farm: 'h-4 rounded-full bg-[#cbb892]',
}

/** The robot gets a new part at every stop and is complete at the end. */
function RobotParts({ share }: { share: number }) {
  const parts = [
    <g key="legs" fill="#7d93a8"><rect x="34" y="92" width="12" height="20" rx="4" /><rect x="54" y="92" width="12" height="20" rx="4" /></g>,
    <rect key="body" x="26" y="52" width="48" height="42" rx="10" fill="#8fb7d6" />,
    <g key="arms" fill="#7d93a8"><rect x="12" y="56" width="11" height="32" rx="5" /><rect x="77" y="56" width="11" height="32" rx="5" /></g>,
    <rect key="head" x="30" y="20" width="40" height="29" rx="9" fill="#a9cbe4" />,
    <g key="face"><circle cx="42" cy="34" r="4.500" fill="#2b3553" /><circle cx="58" cy="34" r="4.500" fill="#2b3553" /><rect x="47" y="6" width="6" height="13" fill="#7d93a8" /><circle cx="50" cy="6" r="6" fill="#ffc94d" /></g>,
  ]
  const ready = Math.floor(share * parts.length + 0.001)
  return (
    <svg viewBox="0 0 100 114" className="h-24 w-22 shrink-0">
      {parts.map((part, i) => (
        <g key={i} className="transition-opacity duration-1000" opacity={i < ready ? 1 : 0.15}>
          {part}
        </g>
      ))}
    </svg>
  )
}

const vehicles: Partial<Record<ThemeId, { image: string; className: string }>> = {
  // Emoji look to the left or up, the way goes to the right.
  space: { image: 'images/raketa.svg', className: 'rotate-45' },
  cars: { image: 'images/mashina.svg', className: '-scale-x-100' },
  animals: { image: 'images/lisa.svg', className: '' },
  sea: { image: 'images/parusnik.svg', className: '' },
  farm: { image: 'images/loshad.svg', className: '-scale-x-100' },
}

/** The way through the mission: one stop per task, a star lights up at each of them. */
export function MissionMap({ theme, stars, total }: { theme: ThemeId; stars: Star[]; total: number }) {
  const vehicle = vehicles[theme]
  const position = Math.min(stars.length, total - 1)
  return (
    <div className="flex w-full max-w-4xl items-end gap-4" data-progress={`${stars.length}/${total}`}>
      <div className="relative h-24 flex-1">
        <div className={`absolute inset-x-6 bottom-5 translate-y-1/2 ${track[theme]}`} />
        {Array.from({ length: total }, (_, i) => (
          <div
            key={i}
            className="absolute bottom-5 flex h-10 w-10 -translate-x-1/2 translate-y-1/2 items-center justify-center"
            style={{ left: `${((i + 0.5) / total) * 100}%` }}
          >
            {stars[i] ? <StarIcon kind={stars[i]} className="h-11 w-11 shrink-0" /> : <Stop theme={theme} index={i} />}
          </div>
        ))}
        {vehicle && (
          <img
            src={vehicle.image}
            alt=""
            className={`absolute top-0 h-13 w-13 transition-[left] duration-1000 ease-in-out ${vehicle.className}`}
            style={{ left: `calc(${((position + 0.5) / total) * 100}% - 1.625rem)` }}
          />
        )}
      </div>
      {theme === 'robots' && <RobotParts share={stars.length / total} />}
    </div>
  )
}
