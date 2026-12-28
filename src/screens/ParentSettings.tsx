import { useEffect, useState } from 'react'
import { childIds, children } from '../children'
import { PinPad } from '../components/PinPad'
import { games } from '../content'
import { autoLength, MISSIONS_PER_GAME, openGames } from '../session'
import type { ChildId, GameId, Settings, TrainerState, UpdateStatus } from '../shared'
import { missionsSinceGames } from '../storage'
import { ParentProgress } from './ParentProgress'

const steps: [number, string][] = [
  [0, 'Слоги: выбор из 2'],
  [1, 'Слоги и дочитывание слова'],
  [2, 'Слова: ЛИ-СА'],
  [3, 'Похожие слова: КОЗА, РОЗА'],
  [4, 'Закрытые слоги: КОТ, ЛАМПА'],
  [5, 'Длинные слова: МАШИНА'],
]

export function ParentSettings({ state }: { state: TrainerState }) {
  const [hasPin, setHasPin] = useState(state.hasPin)
  const [open, setOpen] = useState(state.authorized)
  const [firstPin, setFirstPin] = useState('')
  const [child, setChild] = useState<ChildId>(state.lastChild)
  const [profiles, setProfiles] = useState(state.profiles)
  const settings = profiles[child]
  const [saved, setSaved] = useState(false)
  const [tab, setTab] = useState<'settings' | 'progress'>('settings')
  const [enabled, setEnabled] = useState(state.enabled)
  const [update, setUpdate] = useState<UpdateStatus>(state.update ?? { state: 'idle', current: state.version })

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
    setProfiles((all) => {
      const next = { ...all, [child]: { ...all[child], ...part } }
      // Starting with Windows is a setting of the computer.
      if (part.autoStart !== undefined) for (const id of childIds) next[id] = { ...next[id], autoStart: part.autoStart }
      return next
    })
    setSaved(false)
  }
  const save = async () => {
    for (const id of childIds) await window.trainer!.saveSettings(id, profiles[id])
    setSaved(true)
  }

  const tabs = (
    <>
    <div className="flex gap-3">
      {childIds.map((id) => (
        <button
          key={id}
          aria-pressed={child === id}
          className={`flex items-center gap-3 rounded-2xl border-4 px-6 py-2 text-2xl font-extrabold ${children[id].background} ${child === id ? 'border-[#2b3553]' : 'border-transparent opacity-60'}`}
          onClick={() => setChild(id)}
        >
          <img src={children[id].picture} alt="" className="h-12 w-12" />
          {children[id].name}
        </button>
      ))}
    </div>
    <div className="flex gap-2 rounded-2xl bg-white p-2">
      {([['settings', 'Настройки'], ['progress', 'Прогресс']] as const).map(([id, label]) => (
        <button
          key={id}
          className={`rounded-xl px-8 py-3 text-xl font-extrabold ${tab === id ? 'bg-[#2b3553] text-white' : ''}`}
          onClick={() => setTab(id)}
        >
          {label}
        </button>
      ))}
    </div>
    </>
  )
  if (tab === 'progress') {
    return (
      <Page>
        {tabs}
        <ParentProgress key={child} child={child} />
      </Page>
    )
  }

  const missions = missionsSinceGames(child)
  const opened = openGames(missions, settings.disabledGames)
  const toggleGame = (id: GameId, on: boolean) =>
    change({ disabledGames: on ? settings.disabledGames.filter((g) => g !== id) : [...settings.disabledGames, id] })
  const allowed = games.filter((g) => !settings.disabledGames.includes(g.id))
  const gameState = (id: GameId) => {
    if (settings.disabledGames.includes(id)) return 'выключена'
    if (opened.includes(id)) return 'открыта'
    const left = (allowed.findIndex((g) => g.id === id) + 1) * MISSIONS_PER_GAME - missions
    return `откроется, осталось миссий: ${left}`
  }

  return (
    <Page>
      {tabs}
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
      <h2 className="text-2xl font-extrabold">Настройки: {children[child].name}</h2>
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
      <p className="max-w-lg text-center text-slate-600">
        Время до следующего перерыва считается по настройкам того, кто играл последним.
      </p>
      <Field label="Заданий в миссии">
        <Choice value={settings.missionLength} options={[[0, `Растёт сама, сейчас ${autoLength(missions)}`], [5, '5'], [8, '8'], [10, '10']]} onChange={(v) => change({ missionLength: v })} />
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
              подсказок. Пока ребёнок учится читать, лучше не ограничивать.
            </p>
          </>
        )}
      </div>
      <Field label="Ступень чтения">
        <Choice value={settings.readingStep} options={steps} onChange={(v) => change({ readingStep: v })} />
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="h-6 w-6"
            checked={settings.autoLevel}
            onChange={(e) => change({ autoLevel: e.target.checked })}
          />
          Менять ступень самой программой
        </label>
        <p className="max-w-lg text-center text-slate-600">
          Пять ответов подряд без помощи: шаг вперёд. Две ошибки подряд: шаг назад. Первая миссия сама подбирает ступень.
        </p>
      </Field>
      <Field label="Уровень счёта">
        <Choice
          value={settings.mathLevel}
          options={[[1, 'до 10 с картинками'], [2, 'до 10'], [3, 'до 20']]}
          onChange={(v) => change({ mathLevel: v })}
        />
      </Field>
      <Field label="Игры">
        <div className="flex w-full max-w-xl flex-col gap-2">
          {games.map((game) => (
            <div key={game.id} className="flex items-center gap-3 rounded-xl bg-white px-4 py-2">
              <label className="flex flex-1 items-center gap-3">
                <input
                  type="checkbox"
                  className="h-6 w-6"
                  checked={!settings.disabledGames.includes(game.id)}
                  onChange={(e) => toggleGame(game.id, e.target.checked)}
                />
                <span>
                  <b>{game.title}</b>, {gameState(game.id)}
                </span>
              </label>
              <button className="rounded-xl bg-slate-200 px-4 py-2" onClick={() => void window.trainer!.startTrial(child, game.id)}>
                Посмотреть
              </button>
            </div>
          ))}
        </div>
        <p className="max-w-lg text-center text-slate-600">
          Новая игра открывается каждые {MISSIONS_PER_GAME} миссии, сначала программа показывает пример.
        </p>
      </Field>
      <label className="flex items-center gap-3 text-lg">
        <input
          type="checkbox"
          className="h-6 w-6"
          checked={settings.autoStart}
          onChange={(e) => change({ autoStart: e.target.checked })}
        />
        Запускать вместе с Windows (для всех)
      </label>
      <button className="rounded-2xl bg-[#6fbf8b] px-10 py-4 text-xl font-bold" onClick={() => void save()}>
        {saved ? 'Сохранено' : 'Сохранить'}
      </button>
      <div className="flex flex-wrap justify-center gap-4">
        <button className="rounded-2xl bg-white px-6 py-3 text-lg font-bold" onClick={() => void save().then(() => window.trainer!.startTrial(child))}>
          Пробная миссия
        </button>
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
      <p className="max-w-lg text-center text-slate-600">
        Пробная миссия открывается в обычном окне и не попадает в журнал. Проверяйте ею, чтобы не испортить статистику ребёнка.
      </p>
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-white p-4">
        <span className="text-lg font-bold">Версия {update.current}</span>
        <p className="text-center text-slate-600">{updateText(update)}</p>
        {update.state === 'available' || update.state === 'ready' ? (
          <button
            className="rounded-2xl bg-[#6fbf8b] px-8 py-3 text-lg font-bold disabled:opacity-40"
            disabled={update.state === 'ready' && !update.message}
            onClick={() => void window.trainer!.installUpdate()}
          >
            {update.state === 'ready' ? 'Установить сейчас' : 'Скачать и установить'}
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
  if (update.state === 'ready') return update.message ?? 'Устанавливаю и перезапускаю…'
  if (update.state === 'error' || update.state === 'dev') return update.message ?? ''
  return 'Программа сама проверяет обновления за 5 минут до перерыва и устанавливает их. Нужен интернет.'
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
    <div className="flex max-w-2xl flex-wrap justify-center gap-2">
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
