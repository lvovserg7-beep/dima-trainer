import type { ReactNode } from 'react'
import type { ThemeId } from '../shared'

/** Still, pale scenery of a theme. Nothing moves: it must not distract from the task. */

const gear = (x: number, y: number, r: number) => (
  <g transform={`translate(${x} ${y})`}>
    {Array.from({ length: 8 }, (_, i) => (
      <rect key={i} x={-r * 0.16} y={-r * 1.22} width={r * 0.32} height={r * 0.4} rx={r * 0.06} transform={`rotate(${i * 45})`} />
    ))}
    <path fillRule="evenodd" d={`M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0zM${-r * 0.4} 0a${r * 0.4} ${r * 0.4} 0 1 0 ${r * 0.8} 0a${r * 0.4} ${r * 0.4} 0 1 0 ${-r * 0.8} 0z`} />
  </g>
)

const tree = (x: number, y: number, s: number) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-9" y="-10" width="18" height="50" fill="#d8cfae" />
    <path d="M0-170l62 90H34l48 74H-82l48-74h-28z" fill="#cfdcae" />
  </g>
)

// Fixed positions, so that the sky is the same every time.
const stars = Array.from({ length: 46 }, (_, i) => ({ x: (i * 397) % 1600, y: (i * 211) % 700, r: 1.5 + (i % 3) }))

const scenes: Record<ThemeId, ReactNode> = {
  space: (
    <>
      {stars.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#8ea0d4" opacity="0.55" />
      ))}
      <circle cx="1390" cy="230" r="92" fill="#2b3b66" />
      <ellipse cx="1390" cy="230" rx="158" ry="30" fill="none" stroke="#35477a" strokeWidth="12" transform="rotate(-18 1390 230)" />
      <circle cx="800" cy="1650" r="920" fill="#263660" />
      <ellipse cx="420" cy="840" rx="70" ry="16" fill="#1f2d52" />
      <ellipse cx="1130" cy="810" rx="96" ry="20" fill="#1f2d52" />
    </>
  ),
  cars: (
    <>
      <circle cx="1370" cy="150" r="64" fill="#fbe3b4" />
      <path d="M0 640q260-150 540-40t560-30 500 20v310H0z" fill="#f6e5c6" />
      <path d="M0 740q400-70 800-10t800-20v190H0z" fill="#efdcb8" />
      <path d="M0 800h1600v100H0z" fill="#ddd3c3" />
      <path d="M20 850h1600" stroke="#fdf3e3" strokeWidth="9" strokeDasharray="70 55" />
    </>
  ),
  robots: (
    <>
      <g fill="#d6e9dd">
        {gear(150, 190, 90)}
        {gear(305, 300, 58)}
        {gear(1450, 700, 120)}
        {gear(1275, 800, 70)}
      </g>
      <path d="M0 830h1600v70H0z" fill="#d3e6da" />
      <path d="M1130 120h330v16h-330zM1130 250h330v16h-330z" fill="#d3e6da" />
      <g fill="#dcede3">
        <rect x="1160" y="66" width="46" height="54" rx="8" />
        <rect x="1230" y="46" width="34" height="74" rx="8" />
        <rect x="1370" y="196" width="60" height="54" rx="8" />
      </g>
    </>
  ),
  animals: (
    <>
      <circle cx="220" cy="150" r="60" fill="#f7eebd" />
      <path d="M0 660q340-170 720-50t880-60v350H0z" fill="#e6edca" />
      {tree(130, 720, 1)}
      {tree(260, 760, 0.75)}
      {tree(1370, 700, 0.9)}
      {tree(1500, 750, 1.15)}
      <path d="M0 780q420-80 820-20t780-20v160H0z" fill="#dbe5b8" />
    </>
  ),
  sea: (
    <>
      <circle cx="1280" cy="140" r="58" fill="#f7e7b8" />
      <path d="M0 520q280-40 560 10t560-20 480 30v360H0z" fill="#c5e4f2" />
      <path d="M0 640q320 50 640 0t640 30 320-10v240H0z" fill="#a9d4e8" />
      <path d="M0 760q400-30 800 10t800-20v150H0z" fill="#8ec4dc" />
      <ellipse cx="220" cy="790" rx="90" ry="14" fill="#d8eef6" />
      <ellipse cx="980" cy="820" rx="120" ry="16" fill="#d8eef6" />
      <path d="M0 850h1600v50H0z" fill="#e8d7b0" />
    </>
  ),
  farm: (
    <>
      <circle cx="240" cy="140" r="56" fill="#f6e3a8" />
      <path d="M0 620q300-120 640-30t960-50v360H0z" fill="#e8d9b0" />
      <path d="M1180 560h220v180h-220z" fill="#d9c49a" />
      <path d="M1160 560l130-80 130 80z" fill="#c9a878" />
      <rect x="1260" y="640" width="50" height="100" fill="#b8956a" />
      <path d="M0 780q420-60 840-10t760-20v150H0z" fill="#d7c48a" />
    </>
  ),
}

export function Scene({ theme }: { theme: ThemeId }) {
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMax slice"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden
    >
      {scenes[theme]}
    </svg>
  )
}
