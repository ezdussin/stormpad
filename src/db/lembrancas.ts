import { useLiveQuery } from 'dexie-react-hooks'
import { datedBasePath } from '../lib/paths'
import { db, type Lembranca, type LembrancaStatus } from './db'

type LembrancaMeta = Pick<Lembranca, 'id' | 'title' | 'history' | 'createdAt' | 'doneAt'>

function parseTimestamp(raw: unknown): number {
  const time = typeof raw === 'string' ? Date.parse(raw) : typeof raw === 'number' ? raw : NaN
  return Number.isNaN(time) ? 0 : time
}

function parseOptionalTimestamp(raw: unknown): number | null {
  if (raw == null || raw === '') return null
  const time = parseTimestamp(raw)
  return time || null
}

function parseHistory(raw: unknown): LembrancaStatus[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(
      (entry): entry is Record<string, unknown> =>
        Boolean(entry) && typeof entry === 'object' && typeof (entry as { status?: unknown }).status === 'string',
    )
    .map((entry) => ({
      id: typeof entry.id === 'string' ? entry.id : crypto.randomUUID(),
      status: String(entry.status),
      createdAt: parseTimestamp(entry.created_at ?? entry.createdAt),
    }))
}

export function parseLembranca(path: string, content: string): LembrancaMeta {
  try {
    const file = JSON.parse(content) as Record<string, unknown>
    return {
      id: typeof file.id === 'string' ? file.id : path,
      title: typeof file.title === 'string' ? file.title : '',
      history: parseHistory(file.history),
      createdAt: parseTimestamp(file.created_at),
      doneAt: parseOptionalTimestamp(file.done_at ?? file.doneAt),
    }
  } catch {
    return { id: path, title: '', history: [], createdAt: 0, doneAt: null }
  }
}

function buildLembrancaContent(meta: LembrancaMeta): string {
  const file = {
    id: meta.id,
    title: meta.title,
    created_at: new Date(meta.createdAt).toISOString(),
    ...(meta.doneAt ? { done_at: new Date(meta.doneAt).toISOString() } : {}),
    history: meta.history.map((entry) => ({
      id: entry.id,
      status: entry.status,
      created_at: new Date(entry.createdAt).toISOString(),
    })),
  }
  return `${JSON.stringify(file, null, 2)}\n`
}

/** Active (not completed) lembranças for the carousel. */
export function useLembrancas(): Lembranca[] | undefined {
  return useLiveQuery(() =>
    db.lembrancas
      .orderBy('createdAt')
      .filter((item) => item.syncStatus !== 'deleted' && !item.doneAt)
      .toArray(),
  )
}

/** Completed lembranças, newest done first. */
export function useDoneLembrancas(): Lembranca[] | undefined {
  return useLiveQuery(() =>
    db.lembrancas
      .orderBy('doneAt')
      .reverse()
      .filter((item) => item.syncStatus !== 'deleted' && Boolean(item.doneAt))
      .toArray(),
  )
}

export async function addLembranca(title: string, initialStatus = ''): Promise<string> {
  const now = new Date()
  const status = initialStatus.trim()
  const meta: LembrancaMeta = {
    id: crypto.randomUUID(),
    title: title.trim() || 'Sem título',
    history: [{ id: crypto.randomUUID(), status, createdAt: now.getTime() }],
    createdAt: now.getTime(),
    doneAt: null,
  }
  const path = `${datedBasePath('lembrancas', now)}.json`
  await db.lembrancas.add({
    path,
    content: buildLembrancaContent(meta),
    sha: null,
    updatedAt: now.getTime(),
    syncStatus: 'dirty',
    ...meta,
  })
  return path
}

async function updateLembranca(path: string, change: (meta: LembrancaMeta) => LembrancaMeta): Promise<void> {
  await db.transaction('rw', db.lembrancas, async () => {
    const item = await db.lembrancas.get(path)
    if (!item || item.syncStatus === 'deleted') return
    const meta = change({
      id: item.id,
      title: item.title,
      history: item.history,
      createdAt: item.createdAt,
      doneAt: item.doneAt ?? null,
    })
    await db.lembrancas.update(path, {
      ...meta,
      content: buildLembrancaContent(meta),
      updatedAt: Date.now(),
      syncStatus: 'dirty',
    })
  })
}

export function renameLembranca(path: string, title: string): Promise<void> {
  return updateLembranca(path, (meta) => ({ ...meta, title: title.trim() || 'Sem título' }))
}

export function appendLembrancaStatus(path: string, status = ''): Promise<void> {
  return updateLembranca(path, (meta) => ({
    ...meta,
    history: [...meta.history, { id: crypto.randomUUID(), status, createdAt: Date.now() }],
  }))
}

export function updateLembrancaStatus(path: string, entryId: string, status: string): Promise<void> {
  return updateLembranca(path, (meta) => ({
    ...meta,
    history: meta.history.map((entry) => (entry.id === entryId ? { ...entry, status } : entry)),
  }))
}

/** Removes one status. If none remain, the whole lembrança is deleted. */
export async function removeLembrancaStatus(path: string, entryId: string): Promise<void> {
  const item = await db.lembrancas.get(path)
  if (!item || item.syncStatus === 'deleted') return
  const history = item.history.filter((entry) => entry.id !== entryId)
  if (history.length === 0) {
    await deleteLembranca(path)
    return
  }
  await updateLembranca(path, (meta) => ({ ...meta, history }))
}

export function completeLembranca(path: string): Promise<void> {
  return updateLembranca(path, (meta) => ({ ...meta, doneAt: Date.now() }))
}

export function reopenLembranca(path: string): Promise<void> {
  return updateLembranca(path, (meta) => ({ ...meta, doneAt: null }))
}

export async function deleteLembranca(path: string): Promise<void> {
  const item = await db.lembrancas.get(path)
  if (!item) return
  if (item.sha === null) await db.lembrancas.delete(path)
  else await db.lembrancas.update(path, { syncStatus: 'deleted', updatedAt: Date.now() })
}

/** Permanently remove a completed lembrança (hard delete if never synced). */
export async function purgeLembranca(path: string): Promise<void> {
  await deleteLembranca(path)
}
