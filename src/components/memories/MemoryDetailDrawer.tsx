import { Pin, PinOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { editMemory, editMemoryDescription, setMemoryPinned } from '../../db/memories'
import { MarkdownBodyEditor } from '../MarkdownBodyEditor'
import { SideDrawer } from '../SideDrawer'

interface MemoryDetailDrawerProps {
  path: string
  onClose: () => void
}

export function MemoryDetailDrawer({ path, onClose }: MemoryDetailDrawerProps) {
  const memory = useLiveQuery(() => db.memories.get(path), [path])
  const [titleDraft, setTitleDraft] = useState('')

  useEffect(() => {
    if (memory) setTitleDraft(memory.body)
  }, [memory?.path, memory?.body])

  if (!memory || memory.syncStatus === 'deleted') {
    return (
      <SideDrawer title="Cartão" onClose={onClose}>
        <p className="p-4 text-sm text-zinc-500">Este cartão não existe mais.</p>
      </SideDrawer>
    )
  }

  const created = new Date(memory.createdAt).toLocaleString()
  const edited = memory.editedAt ? new Date(memory.editedAt).toLocaleString() : null

  function commitTitle() {
    const next = titleDraft.trim() || 'Sem título'
    if (next !== memory!.body) void editMemory(memory!.path, next)
    setTitleDraft(next)
  }

  return (
    <SideDrawer
      title="Cartão"
      subtitle={
        <span>
          {created}
          {edited ? ` · editado ${edited}` : ''}
        </span>
      }
      onClose={onClose}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-zinc-800 px-4 py-2">
        <button
          type="button"
          onClick={() => void setMemoryPinned(memory.path, !memory.pinned)}
          className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs ${
            memory.pinned ? 'bg-sky-500/15 text-sky-300' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
          }`}
        >
          {memory.pinned ? <PinOff size={13} /> : <Pin size={13} />}
          {memory.pinned ? 'Desafixar' : 'Fixar'}
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <section className="shrink-0 space-y-2 border-b border-zinc-800 px-4 py-4">
          <label className="block text-xs font-medium tracking-wide text-zinc-500 uppercase">Título</label>
          <input
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                ;(e.target as HTMLInputElement).blur()
              }
            }}
            spellCheck={false}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium outline-none focus:border-sky-500"
          />
        </section>

        <section className="relative flex min-h-0 flex-1 flex-col px-4 py-4">
          <h3 className="mb-2 shrink-0 text-xs font-medium tracking-wide text-zinc-500 uppercase">Descrição</h3>
          <MarkdownBodyEditor
            documentKey={`${memory.path}:description`}
            markdown={memory.description ?? ''}
            onChange={(description) => void editMemoryDescription(memory.path, description)}
            placeholder="Escreva a descrição em Markdown…"
          />
        </section>
      </div>
    </SideDrawer>
  )
}
