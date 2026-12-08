import { CheckCheck, MoreHorizontal, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { Lembranca } from '../../db/db'
import {
  appendLembrancaStatus,
  completeLembranca,
  removeLembrancaStatus,
  renameLembranca,
  updateLembrancaStatus,
} from '../../db/lembrancas'

function dateLabel(timestamp: number): string {
  const date = new Date(timestamp)
  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

export type CardCommand = 'editStatus' | 'editTitle' | 'newStatus' | 'toggleFan'

interface LembrancaStackCardProps {
  item: Lembranca
  active: boolean
  focus?: number
  loopSet?: number
  loopKey?: string
  editTick?: number
  newStatusTick?: number
  command?: { type: CardCommand; tick: number } | null
  onActivate: () => void
  onMenu: (event: MouseEvent, meta: { fanOpen: boolean }) => void
  onRequestRemove: (target: 'one' | 'all' | string) => void
  onCompleted?: () => void
}

export function LembrancaStackCard({
  item,
  active,
  focus = 0,
  loopSet = 0,
  loopKey,
  editTick = 0,
  newStatusTick = 0,
  command = null,
  onActivate,
  onMenu,
  onRequestRemove,
  onCompleted,
}: LembrancaStackCardProps) {
  const history = item.history
  const current = history[history.length - 1]
  const previous = history.length > 1 ? history[history.length - 2] : null

  const [statusDraft, setStatusDraft] = useState(current?.status ?? '')
  const [titleDraft, setTitleDraft] = useState(item.title)
  const [editingStatus, setEditingStatus] = useState(false)
  const [editingTitle, setEditingTitle] = useState(false)
  const [fanOpen, setFanOpen] = useState(false)

  const statusRef = useRef<HTMLTextAreaElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const lastCommandTick = useRef(0)

  useEffect(() => {
    if (!editingStatus) setStatusDraft(current?.status ?? '')
  }, [current?.id, current?.status, editingStatus])

  useEffect(() => {
    if (!editingTitle) setTitleDraft(item.title)
  }, [item.title, editingTitle])

  useEffect(() => {
    if (active) return
    setFanOpen(false)
    setEditingTitle(false)
    if (editingStatus) {
      setEditingStatus(false)
      if (!statusDraft.trim() && current && !current.status.trim()) {
        void removeLembrancaStatus(item.path, current.id)
      }
    }
  }, [active]) // eslint-disable-line react-hooks/exhaustive-deps -- close editors when card leaves focus

  useEffect(() => {
    if (!editingStatus) return
    const el = statusRef.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [editingStatus, current?.id])

  useEffect(() => {
    if (!editingTitle) return
    titleRef.current?.focus()
    titleRef.current?.select()
  }, [editingTitle])

  async function commitStatus() {
    const next = statusDraft
    setEditingStatus(false)
    if (!current) {
      if (!next.trim()) return
      await appendLembrancaStatus(item.path, next)
      return
    }
    if (!next.trim()) {
      await removeLembrancaStatus(item.path, current.id)
      return
    }
    if (next === current.status) return
    await updateLembrancaStatus(item.path, current.id, next)
  }

  async function commitTitle() {
    setEditingTitle(false)
    const next = titleDraft.trim() || 'Sem título'
    setTitleDraft(next)
    if (next !== item.title) await renameLembranca(item.path, next)
  }

  async function createStatus() {
    onActivate()
    setFanOpen(false)
    if (editingStatus && current) await updateLembrancaStatus(item.path, current.id, statusDraft)
    await appendLembrancaStatus(item.path, '')
    setStatusDraft('')
    setEditingStatus(true)
  }

  function startEditStatus() {
    setFanOpen(false)
    setStatusDraft(current?.status ?? '')
    setEditingStatus(true)
  }

  function startEditTitle() {
    setFanOpen(false)
    setEditingTitle(true)
  }

  useEffect(() => {
    if (!active || !editTick) return
    startEditStatus()
  }, [editTick]) // eslint-disable-line react-hooks/exhaustive-deps -- tick-driven keyboard trigger

  useEffect(() => {
    if (!active || !newStatusTick) return
    void createStatus()
  }, [newStatusTick]) // eslint-disable-line react-hooks/exhaustive-deps -- tick-driven keyboard trigger

  useEffect(() => {
    if (!command || command.tick === lastCommandTick.current) return
    lastCommandTick.current = command.tick
    if (command.type === 'editStatus') startEditStatus()
    else if (command.type === 'editTitle') startEditTitle()
    else if (command.type === 'newStatus') void createStatus()
    else if (command.type === 'toggleFan') {
      onActivate()
      setFanOpen((open) => !open)
    }
  }, [command]) // eslint-disable-line react-hooks/exhaustive-deps -- command tick from parent menu

  async function addStatus(event: MouseEvent) {
    event.stopPropagation()
    await createStatus()
  }

  function handleStatusKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      setEditingStatus(false)
      if (current && !current.status.trim() && !statusDraft.trim()) {
        void removeLembrancaStatus(item.path, current.id)
        return
      }
      setStatusDraft(current?.status ?? '')
    }
  }

  function handleTitleKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      void commitTitle()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setTitleDraft(item.title)
      setEditingTitle(false)
    }
  }

  const fanEntries = [...history].reverse()
  const scale = 0.82 + focus * 0.18
  const opacity = 0.4 + focus * 0.6
  const lift = (1 - focus) * 12

  return (
    <div
      data-path={item.path}
      data-loop-set={loopSet}
      data-loop-key={loopKey}
      data-carousel-card=""
      onContextMenu={(event) => {
        if (!active) {
          event.preventDefault()
          onActivate()
          return
        }
        onMenu(event, { fanOpen })
      }}
      className="flex w-[min(18.5rem,calc(100vw-4.5rem))] shrink-0 snap-center snap-always items-stretch gap-1.5 origin-center will-change-transform md:w-[min(34rem,92vw)] md:gap-2"
      style={{
        transform: `translateY(${lift}px) scale(${scale})`,
        opacity,
        zIndex: Math.round(focus * 20),
      }}
    >
      <div className="relative w-[calc(100%-2.25rem)] md:w-[calc(100%-2.75rem)]">
        {active && (previous || history.length > 1) && !fanOpen && (
          <button
            type="button"
            title="Abrir histórico"
            onClick={(e) => {
              e.stopPropagation()
              setFanOpen(true)
            }}
            className="absolute inset-x-2 top-0 bottom-3 translate-y-[-10px] rounded-2xl border border-zinc-700/80 bg-zinc-950/80 opacity-45 shadow-lg shadow-black/20 transition-opacity duration-300 hover:opacity-70"
          />
        )}

        {!fanOpen ? (
          <article
            onClick={onActivate}
            data-card-face=""
            className={`relative z-10 flex h-[min(15rem,42dvh)] flex-col items-stretch rounded-2xl border px-3 py-2.5 shadow-xl shadow-black/40 md:h-[22rem] md:px-4 md:py-3 ${
              active ? 'border-sky-500/45 bg-zinc-900' : 'border-zinc-700 bg-zinc-900/90'
            }`}
          >
            <div className="flex w-full items-start justify-start gap-1">
              {active && editingTitle ? (
                <input
                  ref={titleRef}
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={() => void commitTitle()}
                  onKeyDown={handleTitleKey}
                  onClick={(e) => e.stopPropagation()}
                  spellCheck={false}
                  className="min-w-0 w-full flex-1 bg-transparent text-left text-sm font-semibold text-zinc-50 outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    if (!active) {
                      onActivate()
                      return
                    }
                    setEditingTitle(true)
                  }}
                  className={`min-w-0 flex-1 truncate text-left text-sm font-semibold text-zinc-50 ${
                    active ? 'hover:text-sky-200' : 'pointer-events-none'
                  }`}
                  title={active ? 'Editar título' : undefined}
                  tabIndex={active ? 0 : -1}
                >
                  {item.title}
                </button>
              )}
              {active && (
                <button
                  type="button"
                  title="Opções"
                  onClick={(e) => {
                    e.stopPropagation()
                    onMenu(e, { fanOpen })
                  }}
                  className="shrink-0 rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                >
                  <MoreHorizontal size={16} />
                </button>
              )}
            </div>

            {active && editingStatus ? (
              <textarea
                ref={statusRef}
                value={statusDraft}
                onChange={(e) => setStatusDraft(e.target.value)}
                onBlur={() => void commitStatus()}
                onKeyDown={handleStatusKey}
                onClick={(e) => e.stopPropagation()}
                placeholder="Escreva o status…"
                spellCheck={false}
                className="mt-2 h-full min-h-0 w-full flex-1 resize-none bg-transparent text-left text-[15px] leading-snug font-semibold text-zinc-50 outline-none"
              />
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  if (!active) {
                    onActivate()
                    return
                  }
                  setStatusDraft(current?.status ?? '')
                  setEditingStatus(true)
                }}
                className={`mt-2 flex min-h-0 w-full flex-1 items-start justify-start self-stretch text-left text-[16px] leading-snug font-semibold break-words whitespace-pre-wrap text-zinc-50 ${
                  active ? '' : 'pointer-events-none'
                }`}
                tabIndex={active ? 0 : -1}
              >
                {current?.status.trim() || (
                  <span className="font-normal text-zinc-500">{active ? 'Clique para editar…' : ''}</span>
                )}
              </button>
            )}

            <p className="mt-auto pt-2 shrink-0 text-left text-[11px] text-zinc-500">
              {current ? dateLabel(current.createdAt) : '—'}
              {history.length > 1 ? ` · ${history.length} status` : ''}
            </p>
          </article>
        ) : (
          <div
            className="relative z-10 flex h-[min(15rem,42dvh)] flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-950 shadow-xl shadow-black/40 md:h-[22rem]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2">
              <p className="min-w-0 flex-1 truncate text-xs font-medium text-zinc-400">
                Histórico · {item.title}
              </p>
              <button
                type="button"
                title="Fechar"
                onClick={() => setFanOpen(false)}
                className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X size={14} />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3 [scrollbar-width:thin]">
              {fanEntries.map((entry, index) => {
                const isCurrent = index === 0
                return (
                  <div
                    key={entry.id}
                    className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 ${
                      isCurrent ? 'border-sky-500/40 bg-sky-500/5' : 'border-zinc-800 bg-zinc-900/80'
                    }`}
                    style={{ transform: `translateX(${Math.min(index, 4) * 4}px)` }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[10px] text-zinc-500">
                        {isCurrent && <span className="font-medium text-sky-400">Atual</span>}
                        <span>{dateLabel(entry.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-sm leading-snug break-words whitespace-pre-wrap text-zinc-100">
                        {entry.status.trim() || <span className="text-zinc-500">Vazio</span>}
                      </p>
                    </div>
                    <button
                      type="button"
                      title="Remover este status"
                      onClick={(e) => {
                        e.stopPropagation()
                        onRequestRemove(entry.id)
                      }}
                      className="shrink-0 rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                )
              })}
            </div>
            <p className="border-t border-zinc-800 px-3 py-2 text-[10px] text-zinc-600">
              Remova cada status. O card só some quando o histórico ficar vazio.
            </p>
          </div>
        )}
      </div>

      {active ? (
        <div
          data-card-action=""
          className="flex w-8 shrink-0 flex-col gap-1.5 self-stretch md:w-10"
          style={{ opacity: 0.35 + focus * 0.65 }}
        >
          <button
            type="button"
            title="Novo status"
            onClick={(e) => void addStatus(e)}
            className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-400 transition-colors duration-300 hover:border-sky-500/50 hover:bg-zinc-800 hover:text-sky-300"
          >
            <Plus size={18} />
          </button>
          <button
            type="button"
            title="Concluir"
            onClick={(e) => {
              e.stopPropagation()
              void completeLembranca(item.path).then(() => onCompleted?.())
            }}
            className="flex min-h-0 flex-1 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-400 transition-colors duration-300 hover:border-sky-500/50 hover:bg-zinc-800 hover:text-sky-300"
          >
            <CheckCheck size={18} />
          </button>
        </div>
      ) : (
        <div className="w-8 shrink-0 md:w-10" aria-hidden />
      )}
    </div>
  )
}
