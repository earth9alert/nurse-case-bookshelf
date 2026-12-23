import { useRef } from 'react'
import { FishTank, type TankHandle } from './FishTank'
import { Icon } from './Icon'
import { fed, tankLine, type AquariumDoc } from '../utils/aquarium'

/** The fish tank on the home screen: it swims by itself, a tap says hello, one button feeds it */
export function AquariumCard({ doc, onChange, onOpen }: {
  doc: AquariumDoc
  onChange: (fn: (prev: AquariumDoc) => AquariumDoc) => void
  onOpen: () => void
}) {
  const tank = useRef<TankHandle>(null)
  const empty = doc.fish.length === 0
  return (
    <section className="aqua-card" aria-label="ตู้ปลา">
      <div className="aqua-glass">
        <FishTank ref={tank} doc={doc} mode="watch" label={`ตู้ปลา มีปลา ${doc.fish.length} ตัว`} onFed={(id) => onChange((prev) => fed(prev, id))} />
      </div>
      <div className="aqua-card__foot">
        <p>{tankLine(doc)}</p>
        <div className="aqua-card__acts">
          {!empty && <button type="button" className="aqua-btn is-main" onClick={() => tank.current?.feed()}>ให้อาหาร</button>}
          <button type="button" className="aqua-btn" onClick={onOpen}>
            {empty ? 'เลือกปลา' : 'เล่นและจัดตู้'}
            <Icon name="chevronRight" size={16} />
          </button>
        </div>
      </div>
    </section>
  )
}
