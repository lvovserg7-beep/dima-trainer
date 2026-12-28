import type { ReactNode } from 'react'
import { clip, say, type Clip, type PhraseKey } from '../audio'
import phrases from '../data/phrases.json'
import type { Star } from '../session'

/** Elements that a child who cannot read yet understands: a picture, and a voice for every label. */

export function SpeakerIcon({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
    </svg>
  )
}

const strokes = {
  check: 'M4 13l5.5 5.5L20 6.5',
  cross: 'M6 6l12 12M18 6L6 18',
  next: 'M5 12h14M13 5.5l6.5 6.5-6.5 6.5',
  back: 'M19 12H5M11 5.5L4.5 12l6.5 6.5',
}

export function Icon({ name, className = 'h-12 w-12' }: { name: keyof typeof strokes; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d={strokes[name]} />
    </svg>
  )
}

/** Gold: by himself. Silver: with help. */
export function StarIcon({ kind, className = 'h-9 w-9' }: { kind: Star; className?: string }) {
  const [fill, stroke] = kind === 'gold' ? ['#ffc94d', '#c98f12'] : ['#d5dbe6', '#8590a6']
  return (
    <svg viewBox="0 0 24 24" className={className} data-star={kind}>
      <path
        d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.500 9.400l6.600-.8z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** The button acts at once, the small speaker next to it reads the label aloud. */
export function SpokenButton({
  phrase,
  onClick,
  className = 'h-36 w-64 bg-white text-[#2b3553]',
  disabled,
  children,
  ...rest
}: {
  phrase: PhraseKey
  onClick: () => void
  className?: string
  disabled?: boolean
  children?: ReactNode
  'data-demo'?: boolean
}) {
  return (
    <div className="relative">
      <button
        {...rest}
        disabled={disabled}
        onClick={onClick}
        className={`flex flex-col items-center justify-center gap-1 rounded-3xl p-3 text-3xl font-extrabold shadow-md transition-all duration-300 hover:-translate-y-1 disabled:opacity-60 ${className}`}
      >
        {children}
        <span>{phrases[phrase].replace(/[.!]$/, '')}</span>
      </button>
      <button
        aria-label={`Прочитать вслух: ${phrases[phrase]}`}
        onClick={() => void say(clip.phrase(phrase))}
        className="absolute -top-3 -right-3 flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#4a5a86] shadow-md hover:bg-[#e8edf9]"
      >
        <SpeakerIcon />
      </button>
    </div>
  )
}

/** Repeats what the task said. Listening again is not a hint. */
export function ReplayButton({ clips }: { clips: Clip | Clip[] }) {
  return (
    <button
      aria-label="Послушать ещё раз"
      onClick={() => void say(clips)}
      className="flex h-30 w-30 shrink-0 items-center justify-center rounded-full bg-white text-[#4a5a86] shadow-md transition-all duration-300 hover:-translate-y-1"
    >
      <SpeakerIcon className="h-16 w-16" />
    </button>
  )
}

export function HelpButton({ available, glow, onClick }: { available: boolean; glow?: boolean; onClick: () => void }) {
  if (!available) return <div className="h-24" />
  return (
    <SpokenButton
      phrase="help"
      onClick={onClick}
      className={`h-24 w-64 ${glow ? 'bg-[#ffd98a] text-[#4a3710]' : 'bg-white/80 text-[#2b3553]'}`}
    >
      <img src="images/ui-ear.svg" alt="" className="h-11 w-11" draggable={false} />
    </SpokenButton>
  )
}

export interface CardLook {
  solved?: boolean
  reveal?: boolean
  faded?: boolean
  shaking?: boolean
}

/** Common look of an answer card: a calm frame, a gentle sway on a mistake. */
export function cardClass({ solved, reveal, faded, shaking }: CardLook): string {
  return `flex items-center justify-center rounded-3xl border-6 bg-white font-extrabold text-[#2b3553] shadow-md transition-all duration-300 hover:-translate-y-1 ${
    solved ? 'border-[#6fbf8b]' : reveal ? 'border-[#ffc94d]' : 'border-transparent'
  } ${faded ? 'opacity-35' : ''} ${shaking ? 'sway' : ''}`
}
