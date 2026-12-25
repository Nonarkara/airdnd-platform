import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorBoundary'
import { LanguageProvider } from './context/LanguageContext'
import './index.css'
import App from './App.jsx'

// A failed chunk download (a network blip, or a release that replaced the file)
// reloads the page once instead of showing an error.
let reloadingForChunkFailure = false;
window.addEventListener('vite:preloadError', (event) => {
  if (reloadingForChunkFailure) return;
  reloadingForChunkFailure = true;
  // Use a microtask delay so the current render can finish cleanly
  // before the reload tears the page down.
  setTimeout(() => {
    try {
      window.location.reload();
    } catch {
      reloadingForChunkFailure = false;
    }
  }, 50);
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary fallback={
      <main style={{ padding: 24 }}>
        <h1>The page stopped working</h1>
        <p>Reload it to carry on.</p>
        <button type="button" className="act act--first" style={{ marginTop: 16 }} onClick={() => window.location.reload()}>Reload</button>
      </main>
    }>
      <BrowserRouter>
        <LanguageProvider>
          <App />
        </LanguageProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
