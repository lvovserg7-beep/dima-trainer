import { useEffect, useState } from 'react'
import { settled } from '../audio'

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Plays a new game by itself: a hand shows and clicks every right answer. The child only watches. */
export function DemoHand() {
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null)
  const [pressed, setPressed] = useState(false)

  useEffect(() => {
    let stopped = false
    void (async () => {
      while (!stopped) {
        await pause(700)
        // First everything that is being said is heard.
        await settled()
        const target = document.querySelector<HTMLElement>('[data-demo]')
        if (stopped) return
        if (!target) continue
        const box = target.getBoundingClientRect()
        setPoint({ x: box.left + box.width / 2, y: box.top + box.height / 2 })
        await pause(1300)
        if (stopped) return
        setPressed(true)
        await pause(250)
        setPressed(false)
        if (stopped) return
        target.click()
      }
    })()
    return () => {
      stopped = true
    }
  }, [])

  return (
    <div className="fixed inset-0 z-40 cursor-default" data-demo-running>
      {point && (
        <img
          src="images/ui-hand.svg"
          alt=""
          className={`absolute h-24 w-24 drop-shadow-lg transition-all duration-1000 ease-in-out ${pressed ? 'scale-90' : ''}`}
          style={{ left: point.x - 40, top: point.y }}
        />
      )}
    </div>
  )
}
