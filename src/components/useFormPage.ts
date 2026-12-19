import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { Food, NewFood } from '../lib/types'

/**
 * The food form as a page with its own history entry (?food=edit|new), so Back,
 * the back gesture and the form's own back arrow all close it, back to the same
 * spot on the page underneath. `form` is what the caller passed to openForm,
 * and null while the form is closed.
 */
export function useFormPage<T extends { initial?: NewFood | Food }>() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [form, setForm] = useState<T | null>(null)
  const formOpen = params.has('food')
  const [scrollBack, setScrollBack] = useState(0)

  function openForm(next: T) {
    setScrollBack(window.scrollY)
    setForm(next)
    setParams((current) => {
      const nextParams = new URLSearchParams(current)
      nextParams.set('food', next.initial && 'id' in next.initial ? 'edit' : 'new')
      return nextParams
    })
  }

  function closeForm() {
    if (formOpen)
      navigate(-1) // the effect below then clears the form
    else setForm(null)
  }

  // Back from the form (the address loses ?food=): forget it, and return to the
  // same spot in the list. Only on that change: right after openForm the
  // address may not have ?food= yet.
  const wasOpen = useRef(formOpen)
  useEffect(() => {
    if (wasOpen.current && !formOpen) {
      setForm(null)
      requestAnimationFrame(() => window.scrollTo(0, scrollBack))
    }
    wasOpen.current = formOpen
  }, [formOpen, scrollBack])

  // Opened with ?food= (a reload): the form's data is gone, so drop it quietly.
  const [startedWithForm] = useState(formOpen)
  useEffect(() => {
    if (!startedWithForm) return
    setParams(
      (current) => {
        const nextParams = new URLSearchParams(current)
        nextParams.delete('food')
        return nextParams
      },
      { replace: true },
    )
  }, [startedWithForm, setParams])

  useEffect(() => {
    if (formOpen && form) window.scrollTo(0, 0)
  }, [formOpen, form])

  return { form: formOpen ? form : null, openForm, closeForm }
}
