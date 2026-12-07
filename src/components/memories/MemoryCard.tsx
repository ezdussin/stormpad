import { MoreHorizontal, Pin } from 'lucide-react'
import { useEffect, useRef, type DragEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import type { Memory } from '../../db/db'
import { MEMORY_DRAG_TYPE } from './boardShared'

const LONG_PRESS_MS = 380
const MOVE_TOLERANCE = 10

function dateLabel(timestamp: number): string {
  const date = new Date(timestamp)
  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

interface MemoryCardProps {
  memory: Memory
  dragging: boolean
  highlighted?: boolean
  onOpen: () => void
  onMenu: (event: MouseEvent) => void
  onDragStart: () => void
  onDragEnd: () => void
  onHoverList: (listId: string | null) => void
  onDropOnList: (listId: string) => void
}

function listIdFromPoint(x: number, y: number): string | null {
  const el = document.elementFromPoint(x, y)
  const host = el?.closest<HTMLElement>('[data-list-id]')
  return host?.dataset.listId ?? null
}

export function MemoryCard({
  memory,
  dragging,
  highlighted = false,
  onOpen,
  onMenu,
  onDragStart,
  onDragEnd,
  onHoverList,
  onDropOnList,
}: MemoryCardProps) {
  const suppressClick = useRef(false)
  const pointerDrag = useRef(false)
  const start = useRef({ x: 0, y: 0 })
  const longPressTimer = useRef(0)
  const activePointer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (longPressTimer.current) window.clearTimeout(longPressTimer.current)
    }
  }, [])

  function clearLongPress() {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current)
      longPressTimer.current = 0
    }
  }

  function endPointerDrag(clientX: number, clientY: number) {
    if (!pointerDrag.current) return
    const listId = listIdFromPoint(clientX, clientY)
    if (listId) onDropOnList(listId)
    pointerDrag.current = false
    activePointer.current = null
    onHoverList(null)
    onDragEnd()
    suppressClick.current = true
    window.setTimeout(() => {
      suppressClick.current = false
    }, 0)
  }

  function handleDragStart(event: DragEvent) {
    suppressClick.current = false
    clearLongPress()
    event.dataTransfer.setData(MEMORY_DRAG_TYPE, memory.path)
    event.dataTransfer.effectAllowed = 'move'
    onDragStart()
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || event.pointerType === 'mouse') return
    clearLongPress()
    activePointer.current = event.pointerId
    start.current = { x: event.clientX, y: event.clientY }
    pointerDrag.current = false
    longPressTimer.current = window.setTimeout(() => {
      longPressTimer.current = 0
      pointerDrag.current = true
      suppressClick.current = true
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        /* capture may fail if the node unmounted */
      }
      onDragStart()
      onHoverList(listIdFromPoint(event.clientX, event.clientY))
      if (navigator.vibrate) navigator.vibrate(12)
    }, LONG_PRESS_MS)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId) return
    const dx = event.clientX - start.current.x
    const dy = event.clientY - start.current.y
    if (!pointerDrag.current) {
      if (Math.hypot(dx, dy) > MOVE_TOLERANCE) clearLongPress()
      return
    }
    event.preventDefault()
    onHoverList(listIdFromPoint(event.clientX, event.clientY))
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId) return
    clearLongPress()
    if (pointerDrag.current) {
      endPointerDrag(event.clientX, event.clientY)
      try {
        event.currentTarget.releasePointerCapture(event.pointerId)
      } catch {
        /* already released */
      }
      return
    }
    activePointer.current = null
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId) return
    clearLongPress()
    if (pointerDrag.current) {
      pointerDrag.current = false
      onHoverList(null)
      onDragEnd()
      suppressClick.current = true
      window.setTimeout(() => {
        suppressClick.current = false
      }, 0)
    }
    activePointer.current = null
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDrag={() => {
        suppressClick.current = true
      }}
      onDragEnd={onDragEnd}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onClick={() => {
        if (suppressClick.current || pointerDrag.current) return
        onOpen()
      }}
      onContextMenu={onMenu}
      style={pointerDrag.current || dragging ? { touchAction: 'none' } : undefined}
      className={`cursor-pointer touch-manipulation rounded-lg border p-2.5 text-sm shadow-sm shadow-black/30 transition-opacity active:cursor-grabbing ${
        memory.syncStatus === 'conflict'
          ? 'border-amber-500/60 bg-amber-950/40'
          : highlighted
            ? 'border-sky-500 bg-sky-950/40 ring-1 ring-sky-500/40'
            : 'border-zinc-800 bg-zinc-900 hover:border-zinc-700'
      } ${dragging ? 'opacity-40 scale-[0.98]' : ''}`}
    >
      <div className="flex items-start gap-1">
        <p className="min-w-0 flex-1 line-clamp-4 break-words whitespace-pre-wrap font-medium">
          {memory.body || 'Sem título'}
        </p>
        <button
          type="button"
          title="Opções"
          onClick={(e) => {
            e.stopPropagation()
            onMenu(e)
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="shrink-0 rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
        >
          <MoreHorizontal size={15} />
        </button>
      </div>
      {memory.description?.trim() ? (
        <p className="mt-1.5 line-clamp-3 break-words text-xs whitespace-pre-wrap text-zinc-500">{memory.description.trim()}</p>
      ) : null}
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-500">
        {memory.pinned && <Pin size={11} className="text-sky-400" />}
        <span title={new Date(memory.createdAt).toLocaleString()}>{dateLabel(memory.createdAt)}</span>
        {memory.editedAt && <span title={new Date(memory.editedAt).toLocaleString()}>· editado</span>}
        {memory.syncStatus === 'dirty' && <span title="Ainda não enviado" className="ml-auto size-1.5 rounded-full bg-sky-400" />}
      </div>
    </div>
  )
}
