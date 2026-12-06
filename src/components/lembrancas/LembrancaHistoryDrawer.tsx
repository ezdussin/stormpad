import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/db'
import { SideDrawer } from '../SideDrawer'

function fullDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

interface LembrancaHistoryDrawerProps {
  path: string
  onClose: () => void
}

export function LembrancaHistoryDrawer({ path, onClose }: LembrancaHistoryDrawerProps) {
  const item = useLiveQuery(() => db.lembrancas.get(path), [path])

  if (!item || item.syncStatus === 'deleted') {
    return (
      <SideDrawer title="Histórico" onClose={onClose}>
        <p className="p-4 text-sm text-zinc-500">Esta lembrança não existe mais.</p>
      </SideDrawer>
    )
  }

  const history = [...item.history].reverse()

  return (
    <SideDrawer
      title="Histórico"
      subtitle={`${item.title} · ${item.history.length} status`}
      onClose={onClose}
    >
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {history.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhum status registrado ainda.</p>
        ) : (
          <ol className="relative space-y-0 border-l border-zinc-800 pl-4">
            {history.map((entry, index) => {
              const isCurrent = index === 0
              return (
                <li key={entry.id} className="relative pb-5 last:pb-0">
                  <span
                    className={`absolute top-1.5 -left-[1.3125rem] size-2.5 rounded-full ring-4 ring-zinc-950 ${
                      isCurrent ? 'bg-sky-400' : 'bg-zinc-600'
                    }`}
                  />
                  <div
                    className={`rounded-lg border px-3 py-2.5 ${
                      isCurrent ? 'border-sky-500/40 bg-sky-500/5' : 'border-zinc-800 bg-zinc-900/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                      {isCurrent && <span className="font-medium text-sky-400">Atual</span>}
                      <span>{fullDate(entry.createdAt)}</span>
                    </div>
                    <p className="mt-1.5 text-sm break-words text-zinc-100">{entry.status}</p>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </SideDrawer>
  )
}
