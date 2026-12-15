// Preview entry. Besides the normal app (with #/ routes) it can show single
// screens that are hard to reach with fake data:
//   ?login           sign-in screen
//   ?screen=amount   amount sheet
//   ?screen=scanner  barcode scanner
//   ?screen=ai       AI result
import { ChevronLeft, LucideProvider } from 'lucide-react'
import type { ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/archivo/wdth.css'
import '../src/index.css'
import App from '../src/App'
import AiResult from '../src/components/AiResult'
import AmountSheet from '../src/components/AmountSheet'
import BarcodeScanner from '../src/components/BarcodeScanner'
import ErrorBoundary from '../src/components/ErrorBoundary'
import MealSelect from '../src/components/MealSelect'
import { oats } from './mockApi'
import { sampleAiItems } from './mockSupabase'

const screen = new URLSearchParams(location.search).get('screen')
const noop = () => {}

const screens: Record<string, () => ReactNode> = {
  amount: () => (
    <AmountSheet
      food={oats}
      initialGrams={60}
      confirmLabel="Add to breakfast"
      onConfirm={noop}
      onClose={noop}
      onEditFood={noop}
    />
  ),
  scanner: () => <BarcodeScanner meal="breakfast" onMealChange={noop} onDetected={noop} onClose={noop} />,
  ai: () => (
    <main className="app">
      <header className="page-header">
        <button type="button" className="icon-button" aria-label="Back">
          <ChevronLeft size="1.125rem" />
        </button>
        <MealSelect value="breakfast" onChange={noop} />
      </header>
      <AiResult
        text="Bowl of oats with a banana and a spoon of peanut butter"
        items={sampleAiItems}
        addLabel="Add 3 items to breakfast"
        canAdd
        busy={false}
        onChangeAmount={noop}
        onAdd={noop}
        onEdit={noop}
      />
    </main>
  ),
}

// Same icon defaults as src/main.tsx
const root = document.getElementById('root')
if (!root) throw new Error('index.html is missing <div id="root">')

createRoot(root).render(
  <LucideProvider size="1rem" strokeWidth={2}>
    <ErrorBoundary>{screen && screens[screen] ? screens[screen]() : <App />}</ErrorBoundary>
  </LucideProvider>,
)
