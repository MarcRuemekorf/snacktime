import { LucideProvider } from 'lucide-react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
// Archivo with its width axis (wdth.css): the design sets it 112% wide.
import '@fontsource-variable/archivo/wdth.css'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* Icon defaults: 16 px (1rem), Lucide's standard 2 px line (on its 24 px grid,
        so it scales along with the icon). Lucide icons are outlines: don't fill them. */}
    <LucideProvider size="1rem" strokeWidth={2}>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </LucideProvider>
  </StrictMode>,
)
