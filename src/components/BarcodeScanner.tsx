import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill'
import { ChevronLeft } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
// Bundle the scanner engine with the app instead of loading it from a CDN,
// so it's cached by the PWA and works on a flaky connection.
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'
import type { MealType } from '../lib/types'
import MealSelect from './MealSelect'

// iPhone Safari has no built-in barcode reader, so we use the same
// WebAssembly reader (ZXing) on both phones. One code path, no surprises.
prepareZXingModule({
  overrides: {
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path),
  },
})

// Supermarket barcodes: EAN-13 / EAN-8 (Europe) and UPC (US products).
const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })

/** Full-screen camera view. Calls onDetected once with the first barcode it reads. */
export default function BarcodeScanner({
  meal,
  onMealChange,
  onDetected,
  onClose,
}: {
  meal: MealType | null
  onMealChange: (meal: MealType) => void
  onDetected: (barcode: string) => void
  onClose: () => void
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [manual, setManual] = useState('')

  // Keep the latest callback without restarting the camera when it changes.
  const onDetectedRef = useRef(onDetected)
  useEffect(() => {
    onDetectedRef.current = onDetected
  }, [onDetected])

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    let timer: ReturnType<typeof setTimeout> | undefined

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
          audio: false,
        })
      } catch {
        setError('Camera not available. Allow camera access in your settings, or type the barcode below.')
        return
      }
      if (stopped) return stopCamera()

      const video = videoRef.current
      if (!video) return stopCamera()
      video.srcObject = stream
      await video.play().catch(() => {})
      scan()
    }

    // Try to read a barcode from the current video frame ~5 times a second.
    async function scan() {
      if (stopped) return
      const video = videoRef.current
      if (!video) return
      try {
        const [barcode] = await detector.detect(video)
        if (barcode && !stopped) {
          stopped = true
          navigator.vibrate?.(60) // little buzz on Android
          stopCamera()
          onDetectedRef.current(barcode.rawValue)
          return
        }
      } catch {
        // The first frames can fail while the camera warms up; just try again.
      }
      timer = setTimeout(scan, 200)
    }

    function stopCamera() {
      stream?.getTracks().forEach((track) => {
        track.stop()
      })
    }

    start()
    return () => {
      stopped = true
      clearTimeout(timer)
      stopCamera()
    }
  }, [])

  function handleManual(event: FormEvent) {
    event.preventDefault()
    const code = manual.replace(/\D/g, '')
    if (code.length >= 8) onDetected(code)
  }

  return (
    <div className="scanner">
      {/* playsInline + muted are required for the camera to show on iPhone */}
      <video ref={videoRef} playsInline muted />

      <div className="scanner-top">
        <header>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close scanner">
            <ChevronLeft size="1.125rem" />
          </button>
          <MealSelect value={meal} onChange={onMealChange} />
        </header>
        <h1>
          Scan a<br />
          barcode
        </h1>
      </div>

      <div className="scanner-frame corner-frame" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </div>
      <p className="scanner-hint">{error ?? 'Point the camera at the barcode'}</p>

      <section className="scanner-bottom">
        <form onSubmit={handleManual} className="scanner-manual">
          <label className="visually-hidden" htmlFor="barcode-manual">
            Barcode number
          </label>
          <input
            id="barcode-manual"
            inputMode="numeric"
            placeholder="Or type the barcode"
            value={manual}
            onChange={(e) => setManual(e.target.value)}
          />
          <button type="submit" className="primary">
            Go
          </button>
        </form>
        <button type="button" className="secondary full" onClick={onClose}>
          Cancel
        </button>
        <p>Checks your own foods first, then Open Food Facts.</p>
      </section>
    </div>
  )
}
