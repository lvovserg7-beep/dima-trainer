/**
 * One star per task, lit when it was solved without a single mistake.
 * A task with mistakes just keeps a quiet star: nothing red, nothing taken away.
 */
export function CleanStars({ results, total }: { results: boolean[]; total: number }) {
  const count = results.filter(Boolean).length
  return (
    <div className="flex items-center justify-center gap-4">
      <span className="text-2xl font-bold">Без ошибок: {count}</span>
      <div className="flex gap-1">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={`text-4xl leading-none transition-all duration-500 ${
              results[i] ? 'scale-110 text-[#ffc94d]' : 'opacity-25'
            }`}
          >
            {results[i] ? '★' : '☆'}
          </span>
        ))}
      </div>
    </div>
  )
}
