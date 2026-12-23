import { ChevronLeft, Image, Zap, ZapOff } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

/**
 * A full-screen camera, for "Scan nutrition label" (with a frame for the table)
 * and for photos of a meal. The shutter takes a still from the live camera;
 * "Choose a photo" uses one you already took. Either way the photo goes to onCapture.
 * Render it only while open: the camera starts on mount and stops on unmount.
 */
export default function PhotoCamera({
  title,
  hint,
  note,
  frame = false,
  onCapture,
  onClose,
}: {
  /** Two lines, such as ['Scan the', 'label'] */
  title: [string, string]
  /** Under the title; the error replaces it when there's no camera */
  hint: string
  /** The small print under the shutter */
  note: string
  /** The tall frame for a nutrition table */
  frame?: boolean
  onCapture: (photo: Blob) => void
  onClose: () => void
}) {
  const titleId = useId()
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [track, setTrack] = useState<MediaStreamTrack | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [torch, setTorch] = useState(false)

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null

    async function start() {
      try {
        // Sharper than the barcode scanner: small print has to be readable.
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } },
          audio: false,
        })
      } catch {
        setError('Camera not available. Allow camera access in your settings, or choose a photo below.')
        return
      }
      const video = videoRef.current
      if (stopped || !video) return stopCamera()
      video.srcObject = stream
      await video.play().catch(() => {})
      setTrack(stream.getVideoTracks()[0] ?? null)
    }

    function stopCamera() {
      stream?.getTracks().forEach((t) => {
        t.stop()
      })
    }

    start()
    return () => {
      stopped = true
      stopCamera()
    }
  }, [])

  // The flash (torch) only exists on some phones, mostly Android.
  const canTorch = Boolean(track && 'torch' in (track.getCapabilities?.() ?? {}))

  async function toggleTorch() {
    if (!track) return
    const next = !torch
    // `torch` isn't in TypeScript's list of constraints yet.
    await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] }).catch(() => {})
    setTorch(next)
  }

  function takePhoto() {
    const video = videoRef.current
    if (!video?.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext('2d')?.drawImage(video, 0, 0)
    canvas.toBlob((blob) => blob && onCapture(blob), 'image/jpeg', 0.92)
  }

  return (
    <div className="scanner label-camera" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      {/* playsInline + muted are required for the camera to show on iPhone */}
      <video ref={videoRef} playsInline muted />

      <div className="scanner-top">
        <header>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close camera">
            <ChevronLeft size="1.125rem" />
          </button>
          {canTorch && (
            <button
              type="button"
              className="icon-button"
              onClick={toggleTorch}
              aria-label={torch ? 'Flash off' : 'Flash on'}
              aria-pressed={torch}
            >
              {torch ? <ZapOff size="1.125rem" /> : <Zap size="1.125rem" />}
            </button>
          )}
        </header>
        <h1 id={titleId}>
          {title[0]}
          <br />
          {title[1]}
        </h1>
      </div>

      {frame && (
        <div className="label-frame corner-frame" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
      )}
      <p className="scanner-hint">{error ?? hint}</p>

      <section className="scanner-bottom">
        <div className="label-camera-controls">
          <button
            type="button"
            className="icon-button"
            onClick={() => fileInput.current?.click()}
            aria-label="Choose a photo"
            title="Choose a photo"
          >
            <Image size="1.25rem" />
          </button>
          <button type="button" className="shutter" onClick={takePhoto} disabled={!track} aria-label="Take photo">
            <span />
          </button>
        </div>
        <p>{note}</p>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onCapture(file)
            e.target.value = '' // so picking the same photo again still fires onChange
          }}
        />
      </section>
    </div>
  )
}
