import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import Login, { isLoggedIn, savedPassword } from './Login.jsx'
import { hydrateFromFile, setSyncPassword, syncNow } from './lib/db.js'

/** Load the saved database (file locally, shared storage on Vercel) into localStorage. */
async function loadData(password) {
  setSyncPassword(password)
  await hydrateFromFile().catch(() => {})
}

function Root() {
  const [loggedIn, setLoggedIn] = useState(isLoggedIn)
  // Bumped after a sync: remounting App makes every panel re-read the latest data
  // (and the prices reload too), without reloading the page.
  const [dataVersion, setDataVersion] = useState(0)
  const [syncStatus, setSyncStatus] = useState('idle')

  const onLogin = async (password) => {
    await loadData(password)
    setLoggedIn(true)
  }

  const onSync = async () => {
    setSyncStatus('syncing')
    const ok = await syncNow().catch(() => false)
    setDataVersion((v) => v + 1)
    setSyncStatus(ok ? 'done' : 'failed')
    setTimeout(() => setSyncStatus('idle'), 3000)
  }

  return loggedIn ? (
    <App key={dataVersion} onSync={onSync} syncStatus={syncStatus} />
  ) : (
    <Login onLogin={onLogin} />
  )
}

// Already logged in: load the data before the app renders, so it starts from it.
const ready = isLoggedIn() ? loadData(savedPassword()) : Promise.resolve()
ready.finally(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  )
})
