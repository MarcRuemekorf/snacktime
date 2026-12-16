/** One chip per brand, plus "All". */
export interface BrandChip {
  key: string
  name: string
  count: number
}

/** Filter search results by brand: one row of chips that scrolls sideways. */
export default function BrandChips({
  brands,
  total,
  selected,
  onSelect,
}: {
  brands: BrandChip[]
  total: number
  selected: string | null
  onSelect: (key: string | null) => void
}) {
  return (
    <fieldset className="brand-chips">
      <legend className="visually-hidden">Filter by brand</legend>
      <div className="brand-chips-scroll">
        <Chip name="All" count={total} pressed={selected === null} onClick={() => onSelect(null)} />
        {brands.map((brand) => (
          <Chip
            key={brand.key}
            name={brand.name}
            count={brand.count}
            pressed={selected === brand.key}
            onClick={() => onSelect(brand.key)}
          />
        ))}
      </div>
    </fieldset>
  )
}

function Chip({
  name,
  count,
  pressed,
  onClick,
}: {
  name: string
  count: number
  pressed: boolean
  onClick: () => void
}) {
  return (
    <button type="button" className="brand-chip" aria-pressed={pressed} onClick={onClick}>
      {name}
      <small>{count}</small>
    </button>
  )
}
