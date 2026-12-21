import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { supabase } from './lib/supabase'
import { applyTheme, readTheme } from './ui/theme'

applyTheme(readTheme())

// Hash routes work on static hosts (GitHub Pages / CDN) without server rewrites.
const Router = import.meta.env.PROD ? HashRouter : BrowserRouter

async function start() {
  // A password reset email links to the site root with ?reset=1 and the login
  // tokens after it. Let Supabase read those tokens before the router touches
  // the URL, then open the reset page.
  if (new URLSearchParams(window.location.search).has('reset')) {
    await supabase.auth.getSession()
    const path = window.location.pathname
    window.history.replaceState(
      null,
      '',
      import.meta.env.PROD ? `${path}#/reset-password` : '/reset-password',
    )
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Router>
        <App />
      </Router>
    </StrictMode>,
  )
}

void start()
