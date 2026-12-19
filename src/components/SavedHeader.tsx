import { NavLink } from 'react-router-dom'

/** The title of "My foods" and the switch between its two views. */
export default function SavedHeader() {
  return (
    <>
      <h1 className="page-title">Saved</h1>
      <nav className="switch switch-tabs" aria-label="Show">
        <NavLink to="/foods">Foods</NavLink>
        <NavLink to="/meals">Meals</NavLink>
      </nav>
    </>
  )
}
