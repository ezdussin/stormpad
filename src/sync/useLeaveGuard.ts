import { invoke } from '@tauri-apps/api/core'
import { useEffect, useRef, useState } from 'react'

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

const QUIT_EVENT = 'stormpad-quit-request'

export async function quitDesktopApp(): Promise<void> {
  if (!isTauri) return
  await invoke('quit_app')
}

/**
 * Warns before leaving when local changes still need sync (or a sync is in flight).
 * Web/desktop: `beforeunload`. Desktop tray "Sair": custom event → confirm → `quit_app`.
 */
export function useLeaveGuard(shouldBlock: boolean): {
  confirmQuit: boolean
  cancelQuit: () => void
  confirmQuitAndExit: () => void
} {
  const shouldBlockRef = useRef(shouldBlock)
  shouldBlockRef.current = shouldBlock
  const [confirmQuit, setConfirmQuit] = useState(false)

  useEffect(() => {
    if (!shouldBlock) return
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [shouldBlock])

  useEffect(() => {
    if (!isTauri) return
    function onQuitRequest() {
      if (shouldBlockRef.current) setConfirmQuit(true)
      else void quitDesktopApp()
    }
    window.addEventListener(QUIT_EVENT, onQuitRequest)
    return () => window.removeEventListener(QUIT_EVENT, onQuitRequest)
  }, [])

  return {
    confirmQuit,
    cancelQuit: () => setConfirmQuit(false),
    confirmQuitAndExit: () => {
      setConfirmQuit(false)
      void quitDesktopApp()
    },
  }
}
