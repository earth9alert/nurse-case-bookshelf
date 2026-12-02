import type { SurgicalCase } from '../types/case'
import { BookSpine } from './BookSpine'

interface BookshelfProps {
  cases: SurgicalCase[]
  readCounts: Map<string, number>
  onSelectCase: (surgicalCase: SurgicalCase) => void
}

export function Bookshelf({ cases, readCounts, onSelectCase }: BookshelfProps) {
  return (
    <div className="bookshelf">
      <div className="bookshelf__shelf">
        <div className="bookshelf__books">
          {cases.map((surgicalCase) => (
            <BookSpine
              key={surgicalCase.id}
              surgicalCase={surgicalCase}
              readCount={readCounts.get(surgicalCase.id) ?? 0}
              onClick={() => onSelectCase(surgicalCase)}
            />
          ))}
        </div>
        <div className="bookshelf__board" aria-hidden="true" />
        <div className="bookshelf__board-shadow" aria-hidden="true" />
      </div>
    </div>
  )
}
