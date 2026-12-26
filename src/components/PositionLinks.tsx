import { POSITION_SHORT, positionsIn, type PositionId } from '../data/positionNames'
import { Icon } from './Icon'

/** Ways into the 3D positions a case's text speaks of; nothing when it names none */
export function PositionLinks({ text, onOpen }: { text: string; onOpen: (id: PositionId) => void }) {
  const found = positionsIn(text)
  if (found.length === 0) return null
  return (
    <div className="pose-links">
      {found.map((id) => (
        <button key={id} type="button" onClick={() => onOpen(id)}>
          <Icon name="body" size={17} /> ดูท่า{POSITION_SHORT[id]}แบบ 3 มิติ
        </button>
      ))}
    </div>
  )
}
