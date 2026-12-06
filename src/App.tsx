import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { startDeepLinkListener } from './capacitor/deepLinks'
import { AppShell } from './components/AppShell'
import { SetupScreen } from './components/SetupScreen'
import { loadRepoConfig } from './db/settings'
import { quitDesktopApp } from './sync/useLeaveGuard'

export default function App() {
  const config = useLiveQuery(loadRepoConfig, [], 'loading' as const)

  useEffect(() => startDeepLinkListener(), [])

  // While the setup screen is up, AppShell's leave guard isn't mounted — still honor tray "Sair".
  useEffect(() => {
    if (config) return
    function onQuitRequest() {
      void quitDesktopApp()
    }
    window.addEventListener('stormpad-quit-request', onQuitRequest)
    return () => window.removeEventListener('stormpad-quit-request', onQuitRequest)
  }, [config])

  if (config === 'loading') return null
  if (!config) return <SetupScreen />
  return <AppShell config={config} />
}
