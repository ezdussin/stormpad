import {
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  History,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  Type,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import type { Lembranca } from '../../db/db'
import {
  addLembranca,
  completeLembranca,
  deleteLembranca,
  removeLembrancaStatus,
  useDoneLembrancas,
  useLembrancas,
} from '../../db/lembrancas'
import type { MenuEntry } from '../ContextMenu'
import { ConfirmDialog } from '../Modal'
import { useContextMenu } from '../useContextMenu'
import { DoneLembrancasPanel } from './DoneLembrancasPanel'
import { LembrancaStackCard, type CardCommand } from './LembrancaStackCard'

type PendingRemove =
  | { kind: 'all'; path: string; title: string }
  | { kind: 'entry'; path: string; entryId: string; title: string; historyLength: number; isCurrent: boolean }

const LOOP_SETS = 3
const MAX_DOTS = 16

function smoothstep(t: number): number {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable
}

export function LembrancasView() {
  const items = useLembrancas()
  const doneItems = useDoneLembrancas()
  const trackRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const jumping = useRef(false)
  const focusFrame = useRef(0)
  const touching = useRef(false)
  const settleTimer = useRef(0)
  const needsCenter = useRef(true)
  const pendingCenterPath = useRef<string | null>(null)
  const activePathRef = useRef<string | null>(null)
  const activeKeyRef = useRef<string | null>(null)
  const [activePath, setActivePath] = useState<string | null>(null)
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [statusDraft, setStatusDraft] = useState('')
  const [editTick, setEditTick] = useState(0)
  const [newStatusTick, setNewStatusTick] = useState(0)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [command, setCommand] = useState<{ key: string; type: CardCommand; tick: number } | null>(null)
  const [pendingRemove, setPendingRemove] = useState<PendingRemove | null>(null)
  const [focusByKey, setFocusByKey] = useState<Record<string, number>>({})
  const [showDone, setShowDone] = useState(false)
  const menu = useContextMenu()
  const commandTick = useRef(0)

  function sendCommand(key: string, type: CardCommand) {
    commandTick.current += 1
    setCommand({ key, type, tick: commandTick.current })
  }

  function openCardMenu(event: MouseEvent, item: Lembranca, key: string, fanOpen: boolean) {
    const current = item.history[item.history.length - 1]
    const entries: MenuEntry[] = [
      { label: 'Editar status', icon: Pencil, onSelect: () => sendCommand(key, 'editStatus') },
      { label: 'Editar título', icon: Type, onSelect: () => sendCommand(key, 'editTitle') },
      { label: 'Novo status', icon: Plus, onSelect: () => sendCommand(key, 'newStatus') },
      {
        label: 'Copiar status',
        icon: Copy,
        disabled: !current?.status.trim(),
        onSelect: () => {
          if (current?.status) void navigator.clipboard.writeText(current.status)
        },
      },
    ]
    if (item.history.length > 1) {
      entries.push({
        label: fanOpen ? 'Fechar histórico' : 'Abrir histórico',
        icon: History,
        onSelect: () => sendCommand(key, 'toggleFan'),
      })
    }
    entries.push(
      'separator',
      {
        label: 'Concluir',
        icon: CheckCheck,
        onSelect: () => void completeLembranca(item.path),
      },
      'separator',
      {
        label: 'Remover um',
        icon: Trash2,
        disabled: !current,
        onSelect: () => {
          if (!current) return
          setPendingRemove({
            kind: 'entry',
            path: item.path,
            entryId: current.id,
            title: item.title,
            historyLength: item.history.length,
            isCurrent: true,
          })
        },
      },
      {
        label: 'Remover tudo',
        icon: Trash2,
        danger: true,
        onSelect: () => setPendingRemove({ kind: 'all', path: item.path, title: item.title }),
      },
    )
    menu.open(event, entries)
  }

  function requestRemove(item: Lembranca, target: 'one' | 'all' | string) {
    if (target === 'all') {
      setPendingRemove({ kind: 'all', path: item.path, title: item.title })
      return
    }
    const entryId = target === 'one' ? item.history[item.history.length - 1]?.id : target
    if (!entryId) return
    const currentId = item.history[item.history.length - 1]?.id
    setPendingRemove({
      kind: 'entry',
      path: item.path,
      entryId,
      title: item.title,
      historyLength: item.history.length,
      isCurrent: entryId === currentId,
    })
  }

  const ordered = useMemo(() => (items ? [...items].reverse() : []), [items])
  const canLoop = ordered.length > 1

  const looped = useMemo(() => {
    if (!ordered.length) return []
    if (!canLoop) return ordered.map((item) => ({ item, key: `0:${item.path}`, set: 0 }))
    return Array.from({ length: LOOP_SETS }, (_, set) =>
      ordered.map((item) => ({ item, key: `${set}:${item.path}`, set })),
    ).flat()
  }, [ordered, canLoop])

  const activeIndex = Math.max(
    0,
    ordered.findIndex((item) => item.path === (activePath ?? ordered[0]?.path)),
  )

  const searchHits = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return ordered.filter((item) => {
      const title = item.title.toLowerCase()
      const status = item.history[item.history.length - 1]?.status.toLowerCase() ?? ''
      return title.includes(q) || status.includes(q)
    })
  }, [ordered, query])

  activePathRef.current = activePath
  activeKeyRef.current = activeKey

  useEffect(() => {
    if (!items) return
    const alive = items.filter((item) => item.syncStatus !== 'deleted')
    if (!alive.length) {
      setActivePath(null)
      setActiveKey(null)
      setFocusByKey({})
      return
    }
    if (!activePath || !alive.some((item) => item.path === activePath)) {
      const newest = [...alive].sort((a, b) => b.createdAt - a.createdAt)[0]
      const key = canLoop ? `1:${newest.path}` : `0:${newest.path}`
      setActivePath(newest.path)
      setActiveKey(key)
      setFocusByKey({ [key]: 1 })
    }
  }, [items, activePath, canLoop])

  useEffect(() => {
    needsCenter.current = true
  }, [ordered.length, canLoop])

  // Land on the middle copy once data/layout is ready, then measure focus.
  useEffect(() => {
    const track = trackRef.current
    if (!track || !activePath || ordered.length === 0 || !needsCenter.current) return
    const set = canLoop ? 1 : 0
    const key = `${set}:${activePath}`
    const card = track.querySelector(`[data-loop-set="${set}"][data-path="${CSS.escape(activePath)}"]`) as HTMLElement | null
    if (!card) return
    needsCenter.current = false
    jumping.current = true
    card.scrollIntoView({ behavior: 'auto', inline: 'center', block: 'nearest' })
    setActiveKey(key)
    setFocusByKey({ [key]: 1 })
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        jumping.current = false
        paintFocus()
      })
    })
  }, [ordered.length, canLoop, activePath]) // eslint-disable-line react-hooks/exhaustive-deps -- initial center when path becomes available

  function paintFocus() {
    const track = trackRef.current
    if (!track) return
    const trackRect = track.getBoundingClientRect()
    if (trackRect.width < 8) return
    const mid = trackRect.left + trackRect.width / 2
    const nextFocus: Record<string, number> = {}
    let best: { path: string; key: string; dist: number } | null = null

    for (const card of track.querySelectorAll<HTMLElement>('[data-carousel-card]')) {
      const path = card.dataset.path
      const key = card.dataset.loopKey
      if (!path || !key) continue

      const rect = card.getBoundingClientRect()
      if (rect.width < 1) continue
      const half = rect.width / 2
      const center = rect.left + half
      const dist = Math.abs(center - mid)
      const focus = smoothstep(1 - dist / Math.max(half * 1.4, 1))
      nextFocus[key] = focus
      if (!best || dist < best.dist) best = { path, key, dist }
    }

    if (!best || Object.keys(nextFocus).length === 0) return
    setFocusByKey(nextFocus)
    if (best.path !== activePathRef.current) setActivePath(best.path)
    if (best.key !== activeKeyRef.current) setActiveKey(best.key)
  }

  function scheduleFocusPaint() {
    if (focusFrame.current) return
    focusFrame.current = requestAnimationFrame(() => {
      focusFrame.current = 0
      paintFocus()
    })
  }

  function cardForPath(path: string, preferMiddle = true): HTMLElement | null {
    const track = trackRef.current
    if (!track) return null
    if (preferMiddle) {
      const set = ordered.length > 1 ? 1 : 0
      const middle = track.querySelector(
        `[data-loop-set="${set}"][data-path="${CSS.escape(path)}"]`,
      ) as HTMLElement | null
      if (middle) return middle
    }
    const cards = [...track.querySelectorAll<HTMLElement>(`[data-path="${CSS.escape(path)}"]`)]
    if (!cards.length) return null
    const trackRect = track.getBoundingClientRect()
    const mid = trackRect.left + trackRect.width / 2
    return cards.reduce((best, card) => {
      const rect = card.getBoundingClientRect()
      const dist = Math.abs(rect.left + rect.width / 2 - mid)
      return !best || dist < best.dist ? { card, dist } : best
    }, null as { card: HTMLElement; dist: number } | null)?.card ?? null
  }

  function centerOn(path: string, behavior: ScrollBehavior = 'smooth') {
    const card = cardForPath(path, true)
    if (!card) return false
    const key = card.dataset.loopKey ?? (ordered.length > 1 ? `1:${path}` : `0:${path}`)
    jumping.current = behavior === 'auto'
    card.scrollIntoView({ behavior, inline: 'center', block: 'nearest' })
    setActivePath(path)
    setActiveKey(key)
    setFocusByKey((prev) => ({ ...prev, [key]: 1 }))
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        jumping.current = false
        paintFocus()
      })
    })
    return true
  }

  // After create/delete, wait until the target card exists in the track, then center the middle copy.
  useEffect(() => {
    const path = pendingCenterPath.current
    if (!path || !ordered.some((item) => item.path === path)) return
    pendingCenterPath.current = null
    needsCenter.current = false
    centerOn(path, 'auto')
  }, [ordered]) // eslint-disable-line react-hooks/exhaustive-deps

  function jumpTo(path: string) {
    setQuery('')
    setSearchOpen(false)
    if (!centerOn(path, 'smooth')) {
      pendingCenterPath.current = path
      setActivePath(path)
    }
    rootRef.current?.focus()
  }

  function move(delta: -1 | 1) {
    if (!ordered.length) return
    const next = (activeIndex + delta + ordered.length) % ordered.length
    const path = ordered[next].path
    centerOn(path, 'smooth')
  }

  // Distance between the same card in two consecutive loop sets (includes the flex gap).
  function loopPeriod(track: HTMLElement): number {
    const first = ordered[0]?.path
    if (!first) return 0
    const a = track.querySelector<HTMLElement>(`[data-loop-set="1"][data-path="${CSS.escape(first)}"]`)
    const b = track.querySelector<HTMLElement>(`[data-loop-set="2"][data-path="${CSS.escape(first)}"]`)
    if (!a || !b) return 0
    return b.offsetLeft - a.offsetLeft
  }

  // Once the scroll has fully settled (finger up, momentum and snap done), move back to the
  // middle copy by exactly one loop period. Doing this mid-gesture is what left cards off-center
  // on mobile: iOS/Android cancel momentum and skip re-snapping after a programmatic jump.
  function recenterLoop() {
    const track = trackRef.current
    if (!track || !canLoop || ordered.length === 0 || touching.current) return
    const period = loopPeriod(track)
    if (period <= 0) return

    const mid = track.scrollLeft + track.clientWidth / 2
    let bestSet = 1
    let bestDist = Infinity
    for (const card of track.querySelectorAll<HTMLElement>('[data-carousel-card]')) {
      const dist = Math.abs(card.offsetLeft + card.offsetWidth / 2 - mid)
      if (dist < bestDist) {
        bestDist = dist
        bestSet = Number(card.dataset.loopSet ?? 1)
      }
    }
    if (bestSet === 1) return

    jumping.current = true
    track.scrollLeft += bestSet < 1 ? period : -period
    requestAnimationFrame(() => {
      jumping.current = false
      paintFocus()
    })
  }

  function scheduleSettle() {
    window.clearTimeout(settleTimer.current)
    settleTimer.current = window.setTimeout(recenterLoop, 140)
  }

  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    const onTouchStart = () => {
      touching.current = true
      window.clearTimeout(settleTimer.current)
    }
    const onTouchEnd = () => {
      touching.current = false
      scheduleSettle()
    }
    const onScrollEnd = () => {
      if (touching.current) return
      window.clearTimeout(settleTimer.current)
      recenterLoop()
    }
    track.addEventListener('touchstart', onTouchStart, { passive: true })
    track.addEventListener('touchend', onTouchEnd, { passive: true })
    track.addEventListener('touchcancel', onTouchEnd, { passive: true })
    track.addEventListener('scrollend', onScrollEnd)
    return () => {
      track.removeEventListener('touchstart', onTouchStart)
      track.removeEventListener('touchend', onTouchEnd)
      track.removeEventListener('touchcancel', onTouchEnd)
      track.removeEventListener('scrollend', onScrollEnd)
      window.clearTimeout(settleTimer.current)
    }
  }) // re-bind every render so the handlers see current ordered/canLoop

  function handleScroll() {
    if (jumping.current) return
    scheduleFocusPaint()
    // Fallback for browsers without `scrollend` (older Safari): debounce until scrolling stops.
    if (!touching.current) scheduleSettle()
  }

  async function create() {
    const title = titleDraft.trim()
    const status = statusDraft.trim()
    if (!title) return
    const path = await addLembranca(title, status)
    setTitleDraft('')
    setStatusDraft('')
    setCreating(false)
    const nextCanLoop = ordered.length >= 1
    const key = nextCanLoop ? `1:${path}` : `0:${path}`
    setActivePath(path)
    setActiveKey(key)
    setFocusByKey({ [key]: 1 })
    pendingCenterPath.current = path
    // Prefer immediate center if the live query already flushed; otherwise the effect waits.
    requestAnimationFrame(() => {
      if (pendingCenterPath.current === path && centerOn(path, 'auto')) {
        pendingCenterPath.current = null
      }
    })
  }

  function handleCreateKey(event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      setCreating(false)
      return
    }
    if (event.key !== 'Enter') return
    const isTextArea = event.currentTarget instanceof HTMLTextAreaElement
    if (isTextArea && !event.ctrlKey && !event.metaKey) return
    event.preventDefault()
    void create()
  }

  function openSearch() {
    setSearchOpen(true)
    requestAnimationFrame(() => searchRef.current?.focus())
  }

  function handleViewKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || creating) return
    if (isTypingTarget(event.target) && event.key !== 'Escape') return

    if (event.key === '/' && !searchOpen) {
      event.preventDefault()
      openSearch()
      return
    }

    if (searchOpen) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setSearchOpen(false)
        setQuery('')
        rootRef.current?.focus()
      }
      return
    }

    if (!ordered.length) return

    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      move(-1)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      move(1)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      setEditTick((n) => n + 1)
    } else if (event.key === 'n' || event.key === 'N') {
      event.preventDefault()
      setNewStatusTick((n) => n + 1)
    }
  }

  const showDots = ordered.length > 0 && ordered.length <= MAX_DOTS

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={handleViewKey}
      className="flex min-w-0 flex-1 flex-col outline-none"
    >
      {menu.element}
      {pendingRemove?.kind === 'all' && (
        <ConfirmDialog
          title="Remover lembrança"
          message={`Excluir “${pendingRemove.title}” e todo o histórico de status?`}
          confirmLabel="Remover tudo"
          danger
          onCancel={() => setPendingRemove(null)}
          onConfirm={() => {
            const path = pendingRemove.path
            setPendingRemove(null)
            void deleteLembranca(path)
          }}
        />
      )}
      {pendingRemove?.kind === 'entry' && (
        <ConfirmDialog
          title="Remover status"
          message={
            pendingRemove.historyLength <= 1
              ? `Este é o único status de “${pendingRemove.title}”. Remover também exclui a lembrança.`
              : pendingRemove.isCurrent
                ? 'Remover o status atual? O anterior volta a ser o status ativo.'
                : 'Remover este status do histórico?'
          }
          confirmLabel="Remover"
          danger
          onCancel={() => setPendingRemove(null)}
          onConfirm={() => {
            const { path, entryId } = pendingRemove
            setPendingRemove(null)
            void removeLembrancaStatus(path, entryId)
          }}
        />
      )}
      <header className="flex items-center gap-1.5 border-b border-zinc-800 px-3 py-2 md:gap-2 md:px-4 md:py-2.5">
        <h1 className="shrink-0 text-sm font-semibold">Lembranças</h1>
        <span className="shrink-0 text-xs text-zinc-500">{ordered.length}</span>
        {searchOpen ? (
          <div className="relative min-w-0 flex-1">
            <div className="flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-950 px-2">
              <Search size={14} className="shrink-0 text-zinc-500" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar…"
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent py-1.5 text-sm outline-none"
              />
              <button
                type="button"
                title="Fechar"
                onClick={() => {
                  setSearchOpen(false)
                  setQuery('')
                  rootRef.current?.focus()
                }}
                className="rounded p-0.5 text-zinc-500 hover:text-zinc-200"
              >
                <X size={14} />
              </button>
            </div>
            {query.trim() && (
              <div className="absolute top-full z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-zinc-700 bg-zinc-900 py-1 shadow-xl shadow-black/40">
                {searchHits.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-zinc-500">Nenhum resultado</p>
                ) : (
                  searchHits.map((item) => {
                    const status = item.history[item.history.length - 1]?.status.trim()
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => jumpTo(item.path)}
                        className="flex w-full flex-col gap-0.5 px-3 py-2 text-left hover:bg-zinc-800"
                      >
                        <span className="truncate text-sm text-zinc-100">{item.title}</span>
                        {status ? <span className="truncate text-xs text-zinc-500">{status}</span> : null}
                      </button>
                    )
                  })
                )}
              </div>
            )}
          </div>
        ) : null}
        <div className="ml-auto flex shrink-0 items-center gap-0.5 md:gap-1">
          <button
            type="button"
            title="Concluídas"
            onClick={() => setShowDone(true)}
            className="relative rounded-md p-1.5 text-emerald-500/80 hover:bg-zinc-800 hover:text-emerald-400"
          >
            <CheckCheck size={16} />
            {(doneItems?.length ?? 0) > 0 && (
              <span className="absolute -top-0.5 -right-0.5 flex min-w-3.5 items-center justify-center rounded-full bg-emerald-500 px-0.5 text-[9px] font-medium text-zinc-950">
                {doneItems!.length > 99 ? '99+' : doneItems!.length}
              </span>
            )}
          </button>
          {!searchOpen && (
            <button
              type="button"
              title="Buscar (/)"
              disabled={ordered.length === 0}
              onClick={openSearch}
              className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
            >
              <Search size={16} />
            </button>
          )}
          <button
            type="button"
            title="Anterior (←)"
            disabled={ordered.length === 0}
            onClick={() => move(-1)}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            title="Próxima (→)"
            disabled={ordered.length === 0}
            onClick={() => move(1)}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            title="Nova"
            onClick={() => setCreating(true)}
            className="ml-1 flex items-center gap-1.5 rounded-md bg-sky-600 px-2.5 py-1.5 text-sm font-medium hover:bg-sky-500 md:px-3"
          >
            <Plus size={16} />
            <span className="max-sm:hidden">Nova</span>
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {showDone && <DoneLembrancasPanel onClose={() => setShowDone(false)} />}
        {ordered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-zinc-500">
            <Layers size={32} className="text-zinc-700" />
            <p>Nenhuma lembrança ativa.</p>
            <p className="max-w-sm text-xs text-zinc-600">
              Crie uma nova ou abra as concluídas. Use ✓✓ no card para marcar como feita.
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setCreating(true)}
                className="flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 font-medium text-zinc-100 hover:bg-sky-500"
              >
                <Plus size={16} /> Criar lembrança
              </button>
              <button
                type="button"
                onClick={() => setShowDone(true)}
                className="flex items-center gap-1.5 rounded-md border border-zinc-700 px-3 py-1.5 text-zinc-300 hover:bg-zinc-800"
              >
                <CheckCheck size={16} /> Concluídas
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              ref={trackRef}
              onScroll={handleScroll}
              className="relative flex min-h-0 flex-1 items-center gap-4 overflow-x-auto px-[max(1rem,calc(50%-9.25rem))] py-6 snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [&::-webkit-scrollbar]:hidden md:gap-8 md:px-[max(1.5rem,calc(50%-17rem))] md:py-10"
            >
              {looped.map(({ item, key, set }) => {
                const fallbackKey =
                  activeKey ?? (canLoop ? `1:${activePath ?? ordered[0]?.path}` : `0:${activePath ?? ordered[0]?.path}`)
                const isActive = key === fallbackKey
                return (
                  <LembrancaStackCard
                    key={key}
                    item={item}
                    loopSet={set}
                    loopKey={key}
                    active={isActive}
                    focus={
                      key in focusByKey
                        ? focusByKey[key]
                        : isActive
                          ? 1
                          : 0.42
                    }
                    editTick={isActive ? editTick : 0}
                    newStatusTick={isActive ? newStatusTick : 0}
                    command={command?.key === key ? command : null}
                    onActivate={() => {
                      centerOn(item.path, 'smooth')
                      rootRef.current?.focus()
                    }}
                    onMenu={(event, meta) => openCardMenu(event, item, key, meta.fanOpen)}
                    onRequestRemove={(target) => requestRemove(item, target)}
                    onCompleted={() => {
                      needsCenter.current = true
                    }}
                  />
                )
              })}
            </div>

            <div className="flex shrink-0 flex-col items-center gap-2 pb-4 pt-1">
              {showDots ? (
                <div className="flex items-center gap-1.5">
                  {ordered.map((item, index) => (
                    <button
                      key={item.path}
                      type="button"
                      title={item.title}
                      onClick={() => jumpTo(item.path)}
                      className={`size-1.5 rounded-full transition-colors ${
                        index === activeIndex ? 'bg-sky-400' : 'bg-zinc-600 hover:bg-zinc-400'
                      }`}
                    />
                  ))}
                </div>
              ) : null}
              <p className="text-[11px] tabular-nums text-zinc-500">
                {activeIndex + 1} / {ordered.length}
              </p>
            </div>
          </>
        )}

        {creating && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-zinc-950/70 px-4 backdrop-blur-[2px]">
            <div className="flex h-[min(22rem,70vh)] w-[min(28rem,92vw)] flex-col overflow-hidden rounded-2xl border border-sky-500/40 bg-zinc-900 shadow-xl shadow-black/40">
              <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
                <h2 className="shrink-0 text-base font-semibold tracking-tight">Nova lembrança</h2>
                <input
                  autoFocus
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onKeyDown={handleCreateKey}
                  placeholder="Título do card…"
                  spellCheck={false}
                  className="w-full shrink-0 truncate rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
                />
                <textarea
                  value={statusDraft}
                  onChange={(e) => setStatusDraft(e.target.value)}
                  onKeyDown={handleCreateKey}
                  placeholder="Primeiro status…"
                  spellCheck={false}
                  className="min-h-0 w-full flex-1 resize-none rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-sky-500"
                />
              </div>
              <div className="flex shrink-0 justify-end gap-2 border-t border-zinc-800 bg-zinc-950/60 p-3">
                <button
                  type="button"
                  onClick={() => setCreating(false)}
                  className="rounded-md px-3 py-1.5 text-sm text-zinc-400 hover:bg-zinc-800"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void create()}
                  disabled={!titleDraft.trim()}
                  className="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium hover:bg-sky-500 disabled:opacity-40"
                >
                  Criar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
