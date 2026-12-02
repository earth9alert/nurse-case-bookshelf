import type { Category, SurgicalCase } from '../types/case'
import { Icon } from './Icon'

interface FavoriteCasesPanelProps {
  cases: SurgicalCase[]
  categories: Category[]
  onSelectCase: (c: SurgicalCase) => void
}

export function FavoriteCasesPanel({ cases, categories, onSelectCase }: FavoriteCasesPanelProps) {
  if (cases.length === 0) return null

  return (
    <section className="favorites" aria-labelledby="favorites-title">
      <h3 id="favorites-title"><Icon name="star" size={18} filled /> เคสโปรด</h3>
      <ul className="favorites__list">
        {cases.map((c) => {
          const cat = categories.find((x) => x.id === c.categoryId)
          return (
            <li key={c.id}>
              <button
                type="button"
                className="favorites__item"
                style={{ '--book-color': c.color } as React.CSSProperties}
                onClick={() => onSelectCase(c)}
              >
                <span className="favorites__spine" aria-hidden="true" />
                <span className="favorites__title">{c.title}</span>
                <span className="favorites__meta">{cat ? `${cat.icon} ${cat.name}` : c.subtitle}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
