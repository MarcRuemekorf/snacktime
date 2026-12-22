import { Check } from 'lucide-react'
import type { ReactNode } from 'react'

export interface RadioListOption<T extends string> {
  value: T
  title: string
  description: string
  /** Shown on the right, such as the kcal of a pace. */
  aside?: ReactNode
}

/** A card of choices, one per row, each with a description: "Mostly sitting / Desk job, studying, driving". */
export function RadioList<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: RadioListOption<T>[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="radio-list" role="radiogroup" aria-label={label}>
      {options.map((option) => {
        const checked = option.value === value
        return (
          // biome-ignore lint/a11y/useSemanticElements: a button styled as a row; a radio input can't look like this
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            className="radio-row"
            onClick={() => onChange(option.value)}
          >
            <span className="radio-dot" aria-hidden="true">
              {checked && <Check size="0.875rem" />}
            </span>
            <span className="radio-text">
              <span className="radio-title">{option.title}</span>
              <span className="radio-description">{option.description}</span>
            </span>
            {option.aside != null && <span className="radio-aside">{option.aside}</span>}
          </button>
        )
      })}
    </div>
  )
}
