interface SearchBarProps {
  query: string
  onChange: (q: string) => void
  placeholder?: string
  id: string
  onKeyDown?: (e: React.KeyboardEvent) => void
}

export function SearchBar({ query, onChange, placeholder = 'ค้นหา...', id, onKeyDown }: SearchBarProps) {
  return (
    <div className="search-bar" role="search">
      <label htmlFor={id} className="search-bar__label">
        <span className="search-bar__icon" aria-hidden="true"><Icon name="search" size={18} /></span>
      </label>
      <input
        id={id}
        type="search"
        enterKeyHint="search"
        className="search-bar__input"
        value={query}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
      />
      {query && (
        <button
          type="button"
          className="search-bar__clear"
          onClick={() => onChange('')}
          aria-label="ล้างการค้นหา"
        >
          <Icon name="x" size={16} />
        </button>
      )}
    </div>
  )
}

import { Icon } from './Icon'