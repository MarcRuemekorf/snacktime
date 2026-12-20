import { Search, X } from 'lucide-react'
import type { Ref } from 'react'

/** The search box of Add food and My foods: a magnifier, the input and an × while there's text. */
export default function SearchField({
  label,
  placeholder,
  value,
  onChange,
  inputRef,
}: {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  inputRef?: Ref<HTMLInputElement>
}) {
  return (
    <label className="search-field">
      <Search size="1.125rem" />
      <span className="visually-hidden">{label}</span>
      <input
        ref={inputRef}
        type="search"
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value.trim() && (
        <button type="button" className="clear" onClick={() => onChange('')} aria-label="Clear search">
          <X />
        </button>
      )}
    </label>
  )
}
