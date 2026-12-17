import { ArrowUp, Camera, Plus, Sparkles } from 'lucide-react'
import { type Ref, useEffect, useRef, useState } from 'react'

/**
 * "Log with AI": describe a meal (and/or add a photo) and get foods with grams
 * back. The parent keeps the text and photo, so they survive going to the
 * result screen and back.
 */
export default function AiLogCard({
  mealLabel,
  text,
  onTextChange,
  photo,
  onPhotoChange,
  busy,
  onSubmit,
  textareaRef,
}: {
  mealLabel: string | null
  text: string
  onTextChange: (text: string) => void
  photo: File | null
  onPhotoChange: (photo: File | null) => void
  busy: boolean
  onSubmit: () => void
  textareaRef?: Ref<HTMLTextAreaElement>
}) {
  const fileInput = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const thumbnail = usePreviewUrl(photo)
  const canSend = !busy && (text.trim().length > 0 || photo !== null)

  return (
    <form
      className="ai-card"
      onSubmit={(e) => {
        e.preventDefault()
        if (canSend) onSubmit()
      }}
    >
      <label htmlFor="meal-prompt" className="eyebrow">
        <Sparkles size="0.875rem" />
        Log with AI
      </label>
      <textarea
        id="meal-prompt"
        ref={textareaRef}
        rows={4}
        placeholder={mealLabel ? `What did you have for ${mealLabel}?` : 'What did you eat?'}
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        disabled={busy}
      />
      <div className="ai-card-actions">
        {photo ? (
          <button
            type="button"
            className="ai-attach"
            style={{ backgroundImage: `url(${thumbnail})` }}
            aria-label="Remove photo"
            onClick={() => onPhotoChange(null)}
            disabled={busy}
          />
        ) : (
          <span className="ai-attach-group">
            <button
              type="button"
              className="ai-attach"
              aria-label="Add a photo or file"
              onClick={() => fileInput.current?.click()}
              disabled={busy}
            >
              <Plus size="1.25rem" />
            </button>
            <button
              type="button"
              className="ai-attach"
              aria-label="Take a photo"
              onClick={() => cameraInput.current?.click()}
              disabled={busy}
            >
              <Camera size="1.375rem" />
            </button>
          </span>
        )}
        {busy && <span className="ai-status">Reading your meal…</span>}
        <button type="submit" className="ai-send" aria-label="Send" disabled={!canSend}>
          <ArrowUp size="1.25rem" />
        </button>
      </div>
      {/* No `capture` on +: the phone then offers both camera and photo library.
          The camera button opens the camera straight away (a file picker on a computer). */}
      <PhotoInput ref={fileInput} onPick={onPhotoChange} />
      <PhotoInput ref={cameraInput} capture="environment" onPick={onPhotoChange} />
    </form>
  )
}

export function PhotoInput({
  ref,
  capture,
  onPick,
}: {
  ref: Ref<HTMLInputElement>
  capture?: 'environment'
  onPick: (photo: File | null) => void
}) {
  return (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      capture={capture}
      hidden
      onChange={(e) => {
        onPick(e.target.files?.[0] ?? null)
        e.target.value = '' // so picking the same photo again still fires onChange
      }}
    />
  )
}

/** A temporary URL to show a picked photo, cleaned up when it changes. */
function usePreviewUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    if (!file) return setUrl(null)
    const objectUrl = URL.createObjectURL(file)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])
  return url
}
