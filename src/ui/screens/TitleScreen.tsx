import { useEffect, useState } from 'react'
import { SCHEMA_VERSION } from '../../game/core/version.ts'
import './TitleScreen.css'

/** Shape of the Worker's `/api/health` response. */
interface HealthResponse {
  ok: boolean
  version: string
}

/**
 * Placeholder title screen for Step 0. It proves the three layers are wired
 * together: React renders, game code imports, and the Worker answers `/api/*`.
 */
function TitleScreen() {
  const [apiStatus, setApiStatus] = useState('checking…')

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json() as Promise<HealthResponse>)
      .then((data) => setApiStatus(data.ok ? `online (v${data.version})` : 'error'))
      .catch(() => setApiStatus('unreachable'))
  }, [])

  return (
    <main className="title-screen">
      <h1>Amcaria</h1>
      <p className="title-screen__subtitle">The Political Campaign</p>
      <p className="title-screen__status">
        Save schema v{SCHEMA_VERSION} · API {apiStatus}
      </p>
    </main>
  )
}

export default TitleScreen
