import { ChevronLeft, ChevronRight, Layers, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  addLembranca,
  deleteLembranca,
  useLembrancas,
} from '../../db/lembrancas'
import { ConfirmDialog } from '../Modal'
import { LembrancaHistoryDrawer } from './LembrancaHistoryDrawer'
import { LembrancaStackCard } from './LembrancaStackCard'

export function LembrancasView() {
  const items = useLembrancas()
  const trackRef = useRef<HTMLDivElement>(null)
  const [activePath, setActivePath] = useState<string | null>(null)
  const [historyPath, setHistoryPath] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [titleDraft, setTitleDraft] = useState('')
  const [statusDraft, setStatusDraft] = useState('')

  const ordered = items ? [...items].reverse() : []
  const activeIndex = Math.max(
    0,
    ordered.findIndex((item) => item.path === (activePath ?? ordered[0]?.path)),
  )

  useEffect(() => {
    if (!items) return
    const alive = items.filter((item) => item.syncStatus !== 'deleted')
    if (!alive.length) {
      setActivePath(null)
      return
    }
    if (!activePath || !alive.some((item) => item.path === activePath)) {
      const newest = [...alive].sort((a, b) => b.createdAt - a.createdAt)[0]
      setActivePath(newest.path)
    }
  }, [items, activePath])

  useEffect(() => {
    const track = trackRef.current
    if (!track || !activePath) return
    const card = track.querySelector(`[data-path="${CSS.escape(activePath)}"]`) as HTMLElement | null
    card?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [activePath])

  function move(delta: -1 | 1) {
    if (!ordered.length) return
    const next = Math.min(ordered.length - 1, Math.max(0, activeIndex + delta))
    setActivePath(ordered[next].path)
  }

  async function create() {
    const title = titleDraft.trim()
    const status = statusDraft.trim()
    if (!title && !status) return
    const path = await addLembranca(title || 'Sem título', status || 'Criado')
    setTitleDraft('')
    setStatusDraft('')
    setCreating(false)
    setActivePath(path)
  }

  function handleCreateKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      void create()
    } else if (event.key === 'Escape') {
      setCreating(false)
    }
  }

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-2 border-b border-zinc-800 px-4 py-2.5">
        <h1 className="text-sm font-semibold">Lembranças</h1>
        <span className="text-xs text-zinc-500">{ordered.length}</span>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            title="Anterior"
            disabled={activeIndex <= 0}
            onClick={() => move(-1)}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            title="Próxima"
            disabled={activeIndex >= ordered.length - 1}
            onClick={() => move(1)}
            className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:opacity-30"
          >
            <ChevronRight size={16} />
          </button>
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="ml-1 flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium hover:bg-sky-500"
          >
            <Plus size={16} /> Nova
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {ordered.length === 0 && !creating ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-zinc-500">
            <Layers size={32} className="text-zinc-700" />
            <p>Nenhuma lembrança ainda.</p>
            <p className="max-w-sm text-xs text-zinc-600">
              Cada card guarda um histórico de status empilhado. Use o carousel para navegar e o campo para registrar o
              próximo passo.
            </p>
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="mt-1 flex items-center gap-1.5 rounded-md bg-sky-600 px-3 py-1.5 font-medium text-zinc-100 hover:bg-sky-500"
            >
              <Plus size={16} /> Criar lembrança
            </button>
          </div>
        ) : (
          <div
            ref={trackRef}
            className="flex h-full items-center gap-6 overflow-x-auto px-[max(1rem,calc(50%-11rem))] py-8 scroll-smooth snap-x snap-mandatory [scrollbar-width:thin]"
          >
            {creating && (
              <div className="flex h-[28rem] w-[min(22rem,85vw)] shrink-0 snap-center flex-col justify-end">
                <div className="space-y-3 rounded-xl border border-sky-500/40 bg-zinc-950 p-4">
                  <h2 className="text-sm font-semibold">Nova lembrança</h2>
                  <input
                    autoFocus
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onKeyDown={handleCreateKey}
                    placeholder="Título do card…"
                    spellCheck={false}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-sky-500"
                  />
                  <input
                    value={statusDraft}
                    onChange={(e) => setStatusDraft(e.target.value)}
                    onKeyDown={handleCreateKey}
                    placeholder="Primeiro status…"
                    spellCheck={false}
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-sky-500"
                  />
                  <div className="flex justify-end gap-2">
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
                      disabled={!titleDraft.trim() && !statusDraft.trim()}
                      className="rounded-md bg-sky-600 px-3 py-1.5 text-sm font-medium hover:bg-sky-500 disabled:opacity-40"
                    >
                      Criar
                    </button>
                  </div>
                </div>
              </div>
            )}
            {ordered.map((item) => (
              <LembrancaStackCard
                key={item.path}
                item={item}
                active={item.path === (activePath ?? ordered[0]?.path)}
                onActivate={() => setActivePath(item.path)}
                onOpenHistory={() => setHistoryPath(item.path)}
                onDelete={() => setPendingDelete(item.path)}
              />
            ))}
          </div>
        )}
      </div>

      {historyPath && <LembrancaHistoryDrawer path={historyPath} onClose={() => setHistoryPath(null)} />}
      {pendingDelete && (
        <ConfirmDialog
          title="Excluir lembrança"
          danger
          confirmLabel="Excluir"
          message={
            <p className="text-zinc-300">
              Excluir esta lembrança e todo o histórico de status? Ela também será removida do GitHub no próximo sync.
            </p>
          }
          onConfirm={() => {
            void deleteLembranca(pendingDelete)
            setPendingDelete(null)
          }}
          onCancel={() => setPendingDelete(null)}
        />
      )}
    </div>
  )
}
