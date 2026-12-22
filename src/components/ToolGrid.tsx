import { ToolArt } from './ToolArt'
import { toolStyle, type ToolId, type ToolInfo } from '../data/tools'

/** The tools as tiles: on the home screen and in the phone's "เครื่องมือ" sheet */
export function ToolGrid({ tools, onOpen }: { tools: ToolInfo[]; onOpen: (id: ToolId) => void }) {
  return (
    <nav className="tool-row" aria-label="เครื่องมือ">
      {tools.map((t) => (
        <button key={t.id} type="button" style={toolStyle(t.id)} onClick={() => onOpen(t.id)} aria-label={t.name === t.label ? undefined : t.name}>
          <span className="tool-row__art"><ToolArt tool={t.id} size={46} /></span><span>{t.label}</span>
        </button>
      ))}
    </nav>
  )
}
