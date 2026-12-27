import { useRef, useState } from 'react'

export interface HintControl {
  /** null means unlimited. */
  remaining: number | null
  take: () => boolean
}

/** One hint unlocks all help within the current task. */
export function useTaskHint(hints: HintControl) {
  const [used, setUsed] = useState(false)
  const usedRef = useRef(false)
  const limited = hints.remaining !== null

  const request = () => {
    if (!limited || usedRef.current) return true
    if (!hints.take()) return false
    usedRef.current = true
    setUsed(true)
    return true
  }

  return {
    limited,
    used,
    request,
    available: !limited || used || (hints.remaining ?? 0) > 0,
  }
}
