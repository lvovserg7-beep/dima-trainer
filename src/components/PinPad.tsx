import { useState } from 'react'

/** Four-digit code entered with the mouse. `onSubmit` returns false for a wrong code. */
export function PinPad({ title, onSubmit }: { title: string; onSubmit: (pin: string) => Promise<boolean> | boolean }) {
  const [pin, setPin] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const press = async (digit: string) => {
    if (busy) return
    const next = pin + digit
    setPin(next)
    setMessage('')
    if (next.length < 4) return
    setBusy(true)
    const ok = await onSubmit(next)
    setBusy(false)
    setPin('')
    if (!ok) setMessage('Неверный код')
  }

  return (
    <div className="flex flex-col items-center gap-4">
      <h2 className="text-2xl font-bold">{title}</h2>
      <div className="h-8 text-4xl tracking-[0.5em]">{'●'.repeat(pin.length) + '○'.repeat(4 - pin.length)}</div>
      <div className="grid grid-cols-3 gap-3">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0'].map((key) => (
          <button
            key={key}
            className="h-16 w-20 rounded-2xl bg-slate-200 text-2xl font-bold text-slate-800 hover:bg-slate-300"
            onClick={() => (key === '⌫' ? setPin(pin.slice(0, -1)) : void press(key))}
          >
            {key}
          </button>
        ))}
      </div>
      <p className="h-6 text-slate-500">{busy ? 'Проверяю…' : message}</p>
    </div>
  )
}
