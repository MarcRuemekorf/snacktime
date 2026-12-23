import { ArrowUp, Camera, Plus, Sparkles } from 'lucide-react'
import { type Ref, useEffect, useRef, useState } from 'react'
import PhotoCamera from './PhotoCamera'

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
  const [camera, setCamera] = useState(false)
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
              onClick={() => setCamera(true)}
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
      {/* No `capture` on +: the phone then offers both camera and photo library. */}
      <PhotoInput ref={fileInput} onPick={onPhotoChange} />
      {camera && (
        <MealCamera
          onCapture={(photo) => {
            setCamera(false)
            onPhotoChange(photo)
          }}
          onClose={() => setCamera(false)}
        />
      )}
    </form>
  )
}

/**
 * The camera button's camera. Our own rather than a file input with `capture`:
 * some phones ignore `capture` and show the chooser (camera, files, more) instead.
 */
export function MealCamera({ onCapture, onClose }: { onCapture: (photo: File) => void; onClose: () => void }) {
  return (
    <PhotoCamera
      title={['Snap your', 'meal']}
      hint="Get the whole plate in view"
      note="The AI estimates what's on it. You check it before anything is logged."
      // A shutter photo is a Blob; the AI log works with Files, like a picked photo.
      onCapture={(photo) =>
        onCapture(photo instanceof File ? photo : new File([photo], 'meal.jpg', { type: 'image/jpeg' }))
      }
      onClose={onClose}
    />
  )
}

function PhotoInput({ ref, onPick }: { ref: Ref<HTMLInputElement>; onPick: (photo: File | null) => void }) {
  return (
    <input
      ref={ref}
      type="file"
      accept="image/*"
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
