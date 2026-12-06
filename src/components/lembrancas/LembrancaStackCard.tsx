import { History, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent, type MouseEvent } from 'react'
import type { Lembranca } from '../../db/db'
import { appendLembrancaStatus } from '../../db/lembrancas'

const VISIBLE_STACK = 5

function dateLabel(timestamp: number): string {
  const date = new Date(timestamp)
  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

interface LembrancaStackCardProps {
  item: Lembranca
  active: boolean
  onActivate: () => void
  onOpenHistory: () => void
  onDelete: () => void
}

export function LembrancaStackCard({ item, active, onActivate, onOpenHistory, onDelete }: LembrancaStackCardProps) {
  const [draft, setDraft] = useState('')
  const history = item.history
  const visible = history.slice(-VISIBLE_STACK)
  const hiddenCount = Math.max(0, history.length - visible.length)
  const current = history[history.length - 1]

  async function submit(event?: FormEvent) {
    event?.preventDefault()
    const status = draft.trim()
    if (!status) return
    setDraft('')
    await appendLembrancaStatus(item.path, status)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      void submit()
    }
  }

  function handleDelete(event: MouseEvent) {
    event.stopPropagation()
    onDelete()
  }

  return (
    <article
      data-path={item.path}
      onClick={onActivate}
      className={`relative flex h-[28rem] w-[min(22rem,85vw)] shrink-0 snap-center flex-col transition-transform duration-300 ${
        active ? 'scale-100 opacity-100' : 'scale-[0.94] opacity-70'
      }`}
    >
      <div className="relative flex min-h-0 flex-1 items-center justify-center [perspective:1200px]">
        <div className="relative h-72 w-full [transform-style:preserve-3d]">
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onOpenHistory()
              }}
              className="absolute inset-x-4 top-0 flex h-full items-start justify-center pt-3 text-[11px] text-zinc-500 hover:text-zinc-300"
              style={{ transform: `translateZ(-${(VISIBLE_STACK + 1) * 18}px) translateY(-${(VISIBLE_STACK + 1) * 10}px) scale(0.86)` }}
            >
              +{hiddenCount} no histórico — ver tudo
            </button>
          )}
          {visible.map((entry, index) => {
            const depth = visible.length - 1 - index
            const isFront = depth === 0
            return (
              <button
                type="button"
                key={entry.id}
                onClick={(e) => {
                  e.stopPropagation()
                  if (!isFront) onOpenHistory()
                  else onActivate()
                }}
                className={`absolute inset-x-0 top-0 rounded-2xl border px-4 py-4 text-left shadow-xl shadow-black/40 transition-transform duration-300 ${
                  isFront
                    ? 'border-sky-500/50 bg-zinc-900'
                    : 'border-zinc-700/80 bg-zinc-900/90 hover:border-zinc-500'
                }`}
                style={{
                  height: '16.5rem',
                  transform: `translateZ(-${depth * 18}px) translateY(-${depth * 10}px) scale(${1 - depth * 0.035})`,
                  opacity: Math.max(0.35, 1 - depth * 0.18),
                  zIndex: index + 1,
                }}
              >
                <p className={`text-[11px] tracking-wide uppercase ${isFront ? 'text-sky-400' : 'text-zinc-500'}`}>
                  {isFront ? 'Status atual' : 'Histórico'}
                </p>
                <p className={`mt-3 text-lg leading-snug break-words ${isFront ? 'font-semibold text-zinc-50' : 'text-zinc-300'}`}>
                  {entry.status}
                </p>
                <p className="absolute right-4 bottom-4 left-4 text-[11px] text-zinc-500">{dateLabel(entry.createdAt)}</p>
              </button>
            )
          })}
          {history.length === 0 && (
            <div className="absolute inset-x-0 top-0 flex h-[16.5rem] items-center justify-center rounded-2xl border border-dashed border-zinc-700 bg-zinc-900/60 px-4 text-center text-sm text-zinc-500">
              Sem status ainda. Registre o primeiro abaixo.
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-sm font-semibold text-zinc-100">{item.title}</h2>
            <p className="text-[11px] text-zinc-500">
              {history.length} status · atual {current ? dateLabel(current.createdAt) : '—'}
            </p>
          </div>
          <button
            type="button"
            title="Ver histórico"
            onClick={(e) => {
              e.stopPropagation()
              onOpenHistory()
            }}
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <History size={14} />
          </button>
          <button
            type="button"
            title="Excluir"
            onClick={handleDelete}
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
          >
            <Trash2 size={14} />
          </button>
        </div>
        <form onSubmit={(e) => void submit(e)} className="flex gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={onActivate}
            placeholder="Novo status…"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-sky-500"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="rounded-lg bg-sky-600 px-3 py-2 text-sm font-medium hover:bg-sky-500 disabled:opacity-40"
          >
            +
          </button>
        </form>
      </div>
    </article>
  )
}
