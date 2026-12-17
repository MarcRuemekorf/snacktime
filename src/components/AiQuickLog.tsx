import { ArrowUp, Camera, Sparkles } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { today } from '../lib/dates'
import { PhotoInput } from './AiLogCard'
import type { AiStart } from './useAiLog'

/**
 * "What did you eat?" on the diary: type it or take a photo, and Add food asks
 * the AI straight away. You pick the meal there, on the result.
 */
export default function AiQuickLog({ day }: { day: string }) {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const cameraInput = useRef<HTMLInputElement>(null)
  const textInput = useRef<HTMLInputElement>(null)

  function send(photo: File | null) {
    const ai: AiStart = { text: text.trim(), photo }
    navigate(day === today() ? '/add' : `/add?day=${day}`, { state: { ai } })
  }

  return (
    <form
      className="ai-quick"
      aria-label="Log with AI"
      onSubmit={(e) => {
        e.preventDefault()
        // Send stays bright, as in the design: without text it takes you to the field.
        if (text.trim()) send(null)
        else textInput.current?.focus()
      }}
    >
      <Sparkles size="1.125rem" />
      <label>
        <span className="visually-hidden">Describe what you ate</span>
        <input
          ref={textInput}
          type="text"
          placeholder="What did you eat?"
          enterKeyHint="send"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <button
        type="button"
        className="ai-quick-camera"
        aria-label="Take a photo"
        title="Take a photo"
        onClick={() => cameraInput.current?.click()}
      >
        <Camera size="1.25rem" />
      </button>
      <button type="submit" className="ai-quick-send" aria-label="Send" title="Send">
        <ArrowUp size="1.125rem" />
      </button>
      {/* A photo goes straight to the AI, with whatever you typed. */}
      <PhotoInput ref={cameraInput} capture="environment" onPick={(photo) => photo && send(photo)} />
    </form>
  )
}
