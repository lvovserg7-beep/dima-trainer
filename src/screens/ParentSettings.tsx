import { useEffect, useState } from 'react'
import { PinPad } from '../components/PinPad'
import type { Settings, TrainerState, UpdateStatus } from '../shared'

export function ParentSettings({ state }: { state: TrainerState }) {
  const [hasPin, setHasPin] = useState(state.hasPin)
  const [open, setOpen] = useState(state.authorized)
  const [firstPin, setFirstPin] = useState('')
  const [settings, setSettings] = useState<Settings>(state.settings)
  const [saved, setSaved] = useState(false)
  const [enabled, setEnabled] = useState(state.enabled)
  const [update, setUpdate] = useState<UpdateStatus>({ state: 'idle', current: state.version })

  useEffect(() => window.trainer?.onUpdateStatus(setUpdate), [])

  if (!hasPin) {
    return (
      <Page>
        <p className="text-center text-lg">
          Придумайте код из 4 цифр. Он закрывает задание досрочно и открывает настройки. Ребёнок не должен его знать.
        </p>
        <PinPad
          key={firstPin ? 'repeat' : 'first'}
          title={firstPin ? 'Повторите код' : 'Новый код родителя'}
          onSubmit={async (pin) => {
            if (!firstPin) {
              setFirstPin(pin)
              return true
            }
            if (pin !== firstPin || !(await window.trainer!.createPin(pin))) {
              setFirstPin('')
              return false
            }
            setHasPin(true)
            setOpen(true)
            return true
          }}
        />
        {!firstPin && <p className="text-slate-500">Если коды не совпадут, ввод начнётся заново.</p>}
      </Page>
    )
  }

  if (!open) {
    return (
      <Page>
        <PinPad
          title="Код родителя"
          onSubmit={async (pin) => {
            const ok = await window.trainer!.unlockSettings(pin)
            if (ok) setOpen(true)
            return ok
          }}
        />
      </Page>
    )
  }

  const change = (part: Partial<Settings>) => {
    setSettings({ ...settings, ...part })
    setSaved(false)
  }
  const save = async () => {
    await window.trainer!.saveSettings(settings)
    setSaved(true)
  }

  return (
    <Page>
      <h1 className="text-3xl font-extrabold">Настройки</h1>
      <div className={`flex flex-col items-center gap-3 rounded-2xl p-4 ${enabled ? 'bg-white' : 'bg-slate-200'}`}>
        <span className="text-lg font-bold">
          {enabled ? 'Тренажёр включён' : 'Тренажёр отключён: перерывов не будет'}
        </span>
        <button
          className={`rounded-2xl px-8 py-3 text-lg font-bold ${enabled ? 'bg-slate-200' : 'bg-[#6fbf8b]'}`}
          onClick={() => void window.trainer!.setEnabled(!enabled).then(() => setEnabled(!enabled))}
        >
          {enabled ? 'Отключить' : 'Включить'}
        </button>
      </div>
      <Field label="Перерыв через (минут за компьютером)">
        <input
          type="number"
          min={1}
          max={180}
          value={settings.intervalMinutes}
          onChange={(e) => change({ intervalMinutes: Number(e.target.value) })}
          className="w-28 rounded-xl border border-slate-300 bg-white p-3"
        />
      </Field>
      <Field label="«Подождать ещё» даёт минут (0 — выключить)">
        <input
          type="number"
          min={0}
          max={30}
          value={settings.postponeMinutes}
          onChange={(e) => change({ postponeMinutes: Number(e.target.value) })}
          className="w-28 rounded-xl border border-slate-300 bg-white p-3"
        />
      </Field>
      <Field label="Награда за «Выполнить сейчас», минут">
        <input
          type="number"
          min={0}
          max={60}
          value={settings.bonusMinutes}
          onChange={(e) => change({ bonusMinutes: Number(e.target.value) })}
          className="w-28 rounded-xl border border-slate-300 bg-white p-3"
        />
      </Field>
      <Field label="Заданий в миссии">
        <Choice value={settings.missionLength} options={[[5, '5'], [8, '8'], [10, '10']]} onChange={(v) => change({ missionLength: v })} />
      </Field>
      <div className="flex flex-col items-center gap-2">
        <label className="flex items-center gap-3 text-lg font-bold">
          <input
            type="checkbox"
            className="h-6 w-6"
            checked={settings.hintLimit != null}
            onChange={(e) => change({ hintLimit: e.target.checked ? 3 : null })}
          />
          Ограничить количество подсказок за миссию
        </label>
        {settings.hintLimit != null && (
          <>
            <input
              type="number"
              min={0}
              max={20}
              aria-label="Количество подсказок за миссию"
              value={settings.hintLimit}
              onChange={(e) => change({ hintLimit: Math.min(20, Math.max(0, Math.round(Number(e.target.value)) || 0)) })}
              className="w-28 rounded-xl border border-slate-300 bg-white p-3"
            />
            <p className="max-w-md text-center text-slate-600">
              Одна подсказка открывает помощь в одном задании: озвучку слогов и подсветку ответа после ошибок. 0 — без
              подсказок.
            </p>
          </>
        )}
      </div>
      <Field label="Уровень чтения">
        <Choice value={settings.readingLevel} options={[[1, 'L1'], [2, 'L2'], [3, 'L3']]} onChange={(v) => change({ readingLevel: v })} />
      </Field>
      <Field label="Уровень счёта">
        <Choice
          value={settings.mathLevel}
          options={[[1, 'до 10 с картинками'], [2, 'до 10'], [3, 'до 20']]}
          onChange={(v) => change({ mathLevel: v })}
        />
      </Field>
      <label className="flex items-center gap-3 text-lg">
        <input
          type="checkbox"
          className="h-6 w-6"
          checked={settings.autoStart}
          onChange={(e) => change({ autoStart: e.target.checked })}
        />
        Запускать вместе с Windows
      </label>
      <button className="rounded-2xl bg-[#6fbf8b] px-10 py-4 text-xl font-bold" onClick={() => void save()}>
        {saved ? 'Сохранено' : 'Сохранить'}
      </button>
      <div className="flex gap-4">
        <button
          className="rounded-2xl bg-[#ffd98a] px-6 py-3 text-lg font-bold disabled:opacity-40"
          disabled={!enabled}
          onClick={() => void save().then(() => window.trainer!.startBreak())}
        >
          Начать перерыв сейчас
        </button>
        <button className="rounded-2xl bg-slate-200 px-6 py-3 text-lg" onClick={() => void window.trainer!.quit()}>
          Закрыть приложение
        </button>
      </div>
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-white p-4">
        <span className="text-lg font-bold">Версия {update.current}</span>
        <p className="text-center text-slate-600">{updateText(update)}</p>
        {update.state === 'available' || update.state === 'ready' ? (
          <button
            className="rounded-2xl bg-[#6fbf8b] px-8 py-3 text-lg font-bold disabled:opacity-40"
            disabled={update.state === 'ready'}
            onClick={() => void window.trainer!.installUpdate()}
          >
            Скачать и установить
          </button>
        ) : (
          <button
            className="rounded-2xl bg-slate-200 px-8 py-3 text-lg font-bold disabled:opacity-40"
            disabled={update.state === 'checking' || update.state === 'downloading'}
            onClick={() => void window.trainer!.checkUpdate()}
          >
            Проверить обновление
          </button>
        )}
      </div>
      <p className="text-center text-slate-500">
        Окно можно закрыть: тренажёр останется в значке возле часов и будет считать время.
      </p>
    </Page>
  )
}

function updateText(update: UpdateStatus): string {
  if (update.state === 'checking') return 'Проверяю…'
  if (update.state === 'none') return 'Установлена последняя версия.'
  if (update.state === 'available') return `Доступна версия ${update.latest}.`
  if (update.state === 'downloading') return `Скачиваю… ${update.percent ?? 0}%`
  if (update.state === 'ready') return 'Устанавливаю и перезапускаю…'
  if (update.state === 'error' || update.state === 'dev') return update.message ?? ''
  return 'Обновления берутся с GitHub. Нужен интернет.'
}

function Page({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-screen flex-col items-center gap-5 bg-[#f7f1e6] p-8 text-[#2b3553]">{children}</main>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <span className="text-lg font-bold">{label}</span>
      {children}
    </div>
  )
}

function Choice({
  value,
  options,
  onChange,
}: {
  value: number
  options: [number, string][]
  onChange: (value: number) => void
}) {
  return (
    <div className="flex gap-2">
      {options.map(([option, label]) => (
        <button
          key={option}
          className={`rounded-xl px-5 py-3 text-lg ${value === option ? 'bg-[#2b3553] text-white' : 'bg-white'}`}
          onClick={() => onChange(option)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
