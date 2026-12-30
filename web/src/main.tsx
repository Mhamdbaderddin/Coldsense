import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import './index.css'
import App from './App.tsx'
import { emailLink, supabase } from './lib/supabase'
import { applyTheme, readTheme } from './ui/theme'

applyTheme(readTheme())

// Hash routes work on static hosts (GitHub Pages / CDN) without server rewrites.
const Router = import.meta.env.PROD ? HashRouter : BrowserRouter

async function start() {
  // An email link brings login tokens after the #. Let Supabase use them before
  // the router touches the address, then open the right page.
  if (emailLink) {
    const { data } = await supabase.auth.getSession()
    emailLink.failed ||= !data.session
    const page =
      emailLink.kind === 'reset' ? '/reset-password' : emailLink.failed ? '/login' : '/'
    window.history.replaceState(
      null,
      '',
      import.meta.env.PROD ? `${window.location.pathname}#${page}` : page,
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
