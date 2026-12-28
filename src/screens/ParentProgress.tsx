import { useEffect, useMemo, useState } from 'react'
import { children } from '../children'
import { themes } from '../content'
import { dayKey, isScored, itemStats, type ItemStats, type ItemStatus } from '../learning'
import {
  conclusion,
  mathAnswers,
  missionRows,
  missionStateText,
  readingAnswers,
  resultOf,
  resultText,
  soloCount,
  toCsv,
  typeNames,
  weeks,
  type Result,
  type Week,
} from '../report'
import type { ChildId, JournalEntry } from '../shared'

type Period = 7 | 30 | 0

const colors: Record<Result, string> = { solo: 'bg-[#6fbf8b]', hint: 'bg-[#ffd98a]', mistake: 'bg-[#a9b4cc]' }
const resultNames: Record<Result, string> = { solo: 'без помощи', hint: 'с подсказкой', mistake: 'после ошибки' }
const results: Result[] = ['solo', 'hint', 'mistake']

const statuses: { id: ItemStatus; title: string; className: string }[] = [
  { id: 'mastered', title: 'Освоено', className: 'bg-[#cfeadb]' },
  { id: 'learning', title: 'В процессе', className: 'bg-white' },
  { id: 'hard', title: 'Трудно', className: 'bg-[#ffe9bd]' },
]

export function ParentProgress({ child }: { child: ChildId }) {
  const [entries, setEntries] = useState<JournalEntry[] | null>(null)
  const [period, setPeriod] = useState<Period>(7)
  const [message, setMessage] = useState('')
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    void window.trainer?.getJournal(child).then(setEntries)
  }, [child])

  const all = useMemo(() => entries ?? [], [entries])
  const visible = useMemo(() => {
    if (!period) return all
    const from = new Date()
    from.setHours(0, 0, 0, 0)
    from.setDate(from.getDate() - period + 1)
    return all.filter((e) => new Date(e.at) >= from)
  }, [all, period])
  // Whether something is mastered is known only from the whole history; the filter chooses what to show.
  const stats = useMemo(() => {
    const seen = new Set(readingAnswers(visible).map((e) => e.item))
    return [...itemStats(all).values()].filter((s) => seen.has(s.item))
  }, [all, visible])
  const periodStats = useMemo(() => [...itemStats(visible).values()], [visible])

  if (!entries) return <p>Загружаю…</p>

  const save = async () => {
    try {
      const path = await window.trainer!.exportJournal(child, toCsv(visible))
      if (path) setMessage(`Сохранено: ${path}`)
    } catch {
      setMessage('Не удалось сохранить. Если файл открыт в Excel, закройте его и попробуйте ещё раз.')
    }
  }
  const clear = async () => {
    const ok = await window.trainer!.clearJournal(child)
    setConfirming(false)
    setMessage(ok ? 'Журнал очищен.' : 'Не удалось очистить журнал.')
    if (ok) setEntries([])
  }

  const hardest = periodStats
    .filter((s) => s.total > s.solo)
    .sort((a, b) => b.total - b.solo - (a.total - a.solo))
    .slice(0, 8)

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6">
      <Section title={`Главное: ${children[child].name}`}>
        <p className="text-xl font-bold">Чтение. {conclusion(readingAnswers(all))}</p>
        <p>Счёт. {conclusion(mathAnswers(all))}</p>
      </Section>

      <Section title="По неделям">
        <div className="flex flex-wrap gap-8">
          <Chart title="Чтение" weeks={weeks(readingAnswers(all), 6)} />
          <Chart title="Счёт" weeks={weeks(mathAnswers(all), 6)} />
        </div>
        <div className="flex gap-5 text-sm">
          {results.map((r) => (
            <span key={r} className="flex items-center gap-2">
              <span className={`h-4 w-4 rounded ${colors[r]}`} />
              {resultNames[r]}
            </span>
          ))}
        </div>
      </Section>

      <div className="flex items-center justify-center gap-2">
        {([[7, 'Неделя'], [30, 'Месяц'], [0, 'Всё время']] as [Period, string][]).map(([value, label]) => (
          <button
            key={value}
            className={`rounded-xl px-5 py-3 ${period === value ? 'bg-[#2b3553] text-white' : 'bg-white'}`}
            onClick={() => setPeriod(value)}
          >
            {label}
          </button>
        ))}
      </div>

      <Section title="Слоги и слова">
        {!stats.length && <p className="text-slate-500">За это время ответов нет.</p>}
        {statuses.map(({ id, title, className }) => {
          const list = stats.filter((s) => s.status === id).sort((a, b) => a.kind.localeCompare(b.kind) || a.item.localeCompare(b.item))
          if (!list.length) return null
          return (
            <div key={id} className="flex flex-col gap-2">
              <span className="font-bold">
                {title}: {list.length}
              </span>
              <div className="flex flex-wrap gap-2">
                {list.map((s) => (
                  <span key={s.item} title={`Без помощи: ${s.solo} из ${s.total}`} className={`rounded-lg border border-slate-300 px-3 py-1 font-bold ${className}`}>
                    {s.item}
                  </span>
                ))}
              </div>
            </div>
          )
        })}
        <p className="text-sm text-slate-500">
          Освоено: прочитано без помощи в три разных дня. Трудно: помощь понадобилась хотя бы в двух из последних четырёх раз.
        </p>
      </Section>

      <Section title="Трудные места">
        {!hardest.length && <p className="text-slate-500">Пока ничего.</p>}
        {hardest.map((s) => (
          <p key={s.item}>
            <b>{s.item}</b>: помощь или ошибка {s.total - s.solo} из {s.total}
            {confusedText(s)}
          </p>
        ))}
      </Section>

      <Section title="Миссии">
        <Missions entries={visible} />
      </Section>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <button className="rounded-2xl bg-[#6fbf8b] px-6 py-3 font-bold disabled:opacity-40" disabled={!visible.length} onClick={() => void save()}>
          Сохранить в CSV для Excel
        </button>
        {confirming ? (
          <>
            <span>Удалить весь журнал ({children[child].name})? Вернуть его будет нельзя.</span>
            <button className="rounded-2xl bg-[#ffd98a] px-6 py-3 font-bold" onClick={() => void clear()}>
              Да, удалить
            </button>
            <button className="rounded-2xl bg-slate-200 px-6 py-3" onClick={() => setConfirming(false)}>
              Отмена
            </button>
          </>
        ) : (
          <button className="rounded-2xl bg-slate-200 px-6 py-3 disabled:opacity-40" disabled={!all.length} onClick={() => setConfirming(true)}>
            Очистить журнал
          </button>
        )}
      </div>
      {message && <p className="text-center break-all">{message}</p>}
      <p className="text-center text-sm text-slate-500">
        Журнал хранится только на этом компьютере и никуда не отправляется. «Назови слог» в подсчёты не входит: программа не
        слышит, верно ли прочитано.
      </p>
    </div>
  )
}

function confusedText(s: ItemStats): string {
  const list = [...s.confused].sort((a, b) => b[1] - a[1]).slice(0, 3)
  return list.length ? `. Путает с: ${list.map(([item, n]) => (n > 1 ? `${item} (${n})` : item)).join(', ')}` : ''
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-white/70 p-5">
      <h2 className="text-xl font-extrabold">{title}</h2>
      {children}
    </section>
  )
}

const CHART_HEIGHT = 130

function Chart({ title, weeks: list }: { title: string; weeks: Week[] }) {
  const max = Math.max(1, ...list.map((w) => w.total))
  return (
    <div className="flex flex-col gap-2">
      <span className="font-bold">{title}</span>
      <div className="flex items-end gap-3" style={{ height: CHART_HEIGHT + 44 }}>
        {list.map((week) => (
          <div
            key={dayKey(week.start)}
            className="flex w-11 flex-col items-center gap-1"
            title={`Без помощи: ${week.solo}, с подсказкой: ${week.hint}, после ошибки: ${week.mistake}`}
          >
            <span className="text-sm">{week.total ? `${Math.round((week.solo / week.total) * 100)}%` : ''}</span>
            <div className="flex w-full flex-col-reverse overflow-hidden rounded-md">
              {results.map((r) => (
                <div key={r} className={colors[r]} style={{ height: (week[r] / max) * CHART_HEIGHT }} />
              ))}
            </div>
            <span className="text-xs text-slate-500">{week.start.toLocaleDateString('ru-RU', { day: 'numeric', month: 'numeric' })}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Missions({ entries }: { entries: JournalEntry[] }) {
  const rows = missionRows(entries)
  if (!rows.length) return <p className="text-slate-500">За это время миссий нет.</p>

  const days = new Map<string, typeof rows>()
  for (const row of rows) days.set(dayKey(row.at), [...(days.get(dayKey(row.at)) ?? []), row])

  return [...days].map(([day, missions]) => (
    <div key={day} className="flex flex-col gap-2">
      <span className="font-bold">{new Date(missions[0].at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' })}</span>
      {missions.map((mission) => (
        <details key={mission.id} className="rounded-xl bg-white px-4 py-2">
          <summary className="cursor-pointer">
            {new Date(mission.at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}
            {mission.theme && `, ${themes[mission.theme].title}`}, {missionStateText[mission.state]}, без помощи: {soloCount(mission.answers)} из{' '}
            {mission.answers.filter(isScored).length}
          </summary>
          <div className="flex flex-col gap-1 py-2">
            {mission.answers.map((e, i) => (
              <p key={i} className="flex items-baseline gap-2 text-sm">
                <span className={`h-3 w-3 shrink-0 rounded-full ${isScored(e) ? colors[resultOf(e)] : 'bg-slate-200'}`} />
                <span>
                  {typeNames[e.type]}: <b>{e.item}</b>, {resultText(e)}
                  {e.help > 0 && `, шаг помощи ${e.help}`}
                  {e.wrong.length > 0 && `, выбрано: ${e.wrong.join(', ')}`}, {e.seconds} с
                </span>
              </p>
            ))}
          </div>
        </details>
      ))}
    </div>
  ))
}
