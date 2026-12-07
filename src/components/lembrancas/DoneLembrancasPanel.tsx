import { ArrowLeft, CheckCheck, History, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import type { Lembranca } from '../../db/db'
import { purgeLembranca, reopenLembranca, useDoneLembrancas } from '../../db/lembrancas'
import { ConfirmDialog } from '../Modal'

function dateLabel(timestamp: number): string {
  const date = new Date(timestamp)
  if (date.toDateString() === new Date().toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
}

interface DoneLembrancasPanelProps {
  onClose: () => void
}

export function DoneLembrancasPanel({ onClose }: DoneLembrancasPanelProps) {
  const items = useDoneLembrancas()
  const [openPath, setOpenPath] = useState<string | null>(null)
  const [pendingPurge, setPendingPurge] = useState<Lembranca | null>(null)
  const open = items?.find((item) => item.path === openPath) ?? null

  return (
    <div className="absolute inset-0 z-40 flex flex-col bg-zinc-950">
      <header className="flex shrink-0 items-center gap-2 border-b border-zinc-800 px-3 py-2.5 md:px-4">
        <button
          type="button"
          title="Voltar"
          onClick={onClose}
          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
        >
          <ArrowLeft size={16} />
        </button>
        <CheckCheck size={16} className="text-emerald-400" />
        <h1 className="text-sm font-semibold">Concluídas</h1>
        <span className="text-xs text-zinc-500">{items?.length ?? 0}</span>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-4">
        {!items ? null : items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-sm text-zinc-500">
            <CheckCheck size={28} className="text-zinc-700" />
            <p>Nenhuma lembrança concluída.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((item) => {
              const current = item.history[item.history.length - 1]
              return (
                <article
                  key={item.path}
                  className="flex flex-col rounded-xl border border-zinc-800 bg-zinc-900/70 p-3 shadow-sm shadow-black/20"
                >
                  <div className="flex items-start gap-2">
                    <h2 className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-50">{item.title}</h2>
                    <button
                      type="button"
                      title="Ver histórico"
                      onClick={() => setOpenPath(item.path)}
                      className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-sky-300"
                    >
                      <History size={15} />
                    </button>
                    <button
                      type="button"
                      title="Excluir permanentemente"
                      onClick={() => setPendingPurge(item)}
                      className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-red-400"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <p className="mt-2 line-clamp-4 min-h-16 text-sm leading-snug break-words whitespace-pre-wrap text-zinc-300">
                    {current?.status.trim() || <span className="text-zinc-600">Sem status</span>}
                  </p>
                  <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-[11px] text-zinc-500">
                    <span>{item.doneAt ? `Concluída · ${dateLabel(item.doneAt)}` : 'Concluída'}</span>
                    <span>{item.history.length} status</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void reopenLembranca(item.path)}
                    className="mt-2 rounded-md border border-zinc-800 px-2 py-1.5 text-xs text-zinc-400 hover:border-zinc-700 hover:bg-zinc-800 hover:text-zinc-200"
                  >
                    Reabrir no carrossel
                  </button>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {open && (
        <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
          <div className="flex max-h-[min(32rem,85dvh)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-950 shadow-xl shadow-black/50">
            <div className="flex items-center gap-2 border-b border-zinc-800 px-3 py-2.5">
              <p className="min-w-0 flex-1 truncate text-sm font-medium text-zinc-100">Histórico · {open.title}</p>
              <button
                type="button"
                title="Fechar"
                onClick={() => setOpenPath(null)}
                className="rounded-md p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
              {[...open.history].reverse().map((entry, index) => (
                <div
                  key={entry.id}
                  className={`rounded-xl border px-3 py-2.5 ${
                    index === 0 ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-zinc-800 bg-zinc-900/80'
                  }`}
                >
                  <div className="flex items-center gap-2 text-[10px] text-zinc-500">
                    {index === 0 && <span className="font-medium text-emerald-400">Último</span>}
                    <span>{dateLabel(entry.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm leading-snug break-words whitespace-pre-wrap text-zinc-100">
                    {entry.status.trim() || <span className="text-zinc-500">Vazio</span>}
                  </p>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-zinc-800 p-3">
              <button
                type="button"
                onClick={() => setPendingPurge(open)}
                className="rounded-md px-3 py-1.5 text-sm text-red-400 hover:bg-zinc-800"
              >
                Excluir permanentemente
              </button>
              <button
                type="button"
                onClick={() => setOpenPath(null)}
                className="rounded-md bg-zinc-800 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-700"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingPurge && (
        <ConfirmDialog
          title="Excluir permanentemente"
          message={`Remover “${pendingPurge.title}” de vez? Isso não dá para desfazer.`}
          confirmLabel="Excluir"
          danger
          onCancel={() => setPendingPurge(null)}
          onConfirm={() => {
            const path = pendingPurge.path
            setPendingPurge(null)
            if (openPath === path) setOpenPath(null)
            void purgeLembranca(path)
          }}
        />
      )}
    </div>
  )
}
