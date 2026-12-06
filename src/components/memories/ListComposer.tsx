import { Plus } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { rowsFor } from './boardShared'

interface ListComposerProps {
  onAdd: (body: string) => Promise<void>
}

export function ListComposer({ onAdd }: ListComposerProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    const el = ref.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [open])

  async function submit() {
    const body = draft.trim()
    if (!body || saving) return
    setSaving(true)
    try {
      await onAdd(body)
      setDraft('')
      setOpen(false)
    } finally {
      setSaving(false)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void submit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setDraft('')
      setOpen(false)
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-zinc-500 hover:bg-zinc-800/80 hover:text-zinc-200"
      >
        <Plus size={14} /> Adicionar cartão
      </button>
    )
  }

  return (
    <div className="space-y-2 rounded-lg border border-zinc-700 bg-zinc-950 p-2">
      <textarea
        ref={ref}
        rows={rowsFor(draft)}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Texto do cartão…"
        spellCheck={false}
        className="w-full resize-none rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm outline-none focus:border-sky-500"
      />
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setDraft('')
            setOpen(false)
          }}
          className="rounded-md px-2 py-1 text-xs text-zinc-400 hover:bg-zinc-800"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={!draft.trim() || saving}
          onClick={() => void submit()}
          className="rounded-md bg-sky-600 px-2 py-1 text-xs font-medium hover:bg-sky-500 disabled:opacity-40"
        >
          Adicionar
        </button>
      </div>
    </div>
  )
}
