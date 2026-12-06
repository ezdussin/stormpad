import { Pin } from 'lucide-react'
import { useRef, type DragEvent, type MouseEvent } from 'react'
import type { Memory } from '../../db/db'
import { MEMORY_DRAG_TYPE } from './boardShared'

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
}

export function MemoryCard({
  memory,
  dragging,
  highlighted = false,
  onOpen,
  onMenu,
  onDragStart,
  onDragEnd,
}: MemoryCardProps) {
  const moved = useRef(false)

  function handleDragStart(event: DragEvent) {
    moved.current = false
    event.dataTransfer.setData(MEMORY_DRAG_TYPE, memory.path)
    event.dataTransfer.effectAllowed = 'move'
    onDragStart()
  }

  return (
    <div
      draggable
      onDragStart={handleDragStart}
      onDrag={() => {
        moved.current = true
      }}
      onDragEnd={onDragEnd}
      onClick={() => {
        if (!moved.current) onOpen()
      }}
      onContextMenu={onMenu}
      className={`cursor-pointer rounded-lg border p-2.5 text-sm shadow-sm shadow-black/30 transition-opacity active:cursor-grabbing ${
        memory.syncStatus === 'conflict'
          ? 'border-amber-500/60 bg-amber-950/40'
          : highlighted
            ? 'border-sky-500 bg-sky-950/40 ring-1 ring-sky-500/40'
            : 'border-zinc-800 bg-zinc-900 hover:border-zinc-700'
      } ${dragging ? 'opacity-40' : ''}`}
    >
      <p className="line-clamp-4 break-words whitespace-pre-wrap font-medium">{memory.body || 'Sem título'}</p>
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
