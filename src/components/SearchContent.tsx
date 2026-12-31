import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { ToolArt } from './ToolArt'
import { Icon } from './Icon'
import { toolStyle, type ToolId } from '../data/tools'
import { highlight, queryWords, searchDocs, type SearchDoc, type SearchHit, type SearchKind } from '../utils/search'
import { appDocs, type SearchSources } from '../utils/searchIndex'

interface SearchContentProps extends SearchSources {
  query: string
  onOpen: (hit: SearchHit) => void
}

/** Shown in this order when they match equally well. `art`: the picture beside each result */
const GROUPS: { kind: SearchKind; label: string; art?: ToolId }[] = [
  { kind: 'tool', label: 'เครื่องมือ' },
  { kind: 'room', label: 'ห้อง' },
  { kind: 'case', label: 'เคส' },
  { kind: 'surgeon', label: 'โน้ตหมอ', art: 'surgeons' },
  { kind: 'instruments', label: 'เซ็ตเครื่องมือ', art: 'instruments' },
  { kind: 'suture', label: 'ไหมและเข็ม', art: 'sutures' },
  { kind: 'table', label: 'เครื่องมือผ่าตัด 3 มิติ', art: 'mayo' },
  { kind: 'position', label: 'จัดท่าผู้ป่วย', art: 'positions' },
  { kind: 'anatomy', label: 'กายวิภาค', art: 'anatomy' },
  { kind: 'handover', label: 'ส่งเวร', art: 'handover' },
  { kind: 'experience', label: 'ประสบการณ์', art: 'experience' },
]

const PER_GROUP = 5

/** The built-in guides, once fetched. Kept for the next search */
let guides: SearchDoc[] | null = null

function Marked({ text, words }: { text: string; words: string[] }) {
  return highlight(text, words).map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : p.text))
}

/** Results from the whole app for what is typed in the home search box, grouped by where they are */
export function SearchContent({ query, onOpen, cases, rooms, surgeons, sets, handover, experience }: SearchContentProps) {
  // Typing stays smooth: the results follow a moment later
  const q = useDeferredValue(query)
  const words = useMemo(() => queryWords(q), [q])
  const [guideDocs, setGuideDocs] = useState(guides)
  const [guidesFailed, setGuidesFailed] = useState(false)
  const [open, setOpen] = useState<{ query: string; kinds: SearchKind[] }>({ query: '', kinds: [] })
  const active = queryWords(query).length > 0

  useEffect(() => {
    if (!active || guides) return
    let alive = true
    import('../utils/searchGuides')
      .then((m) => {
        guides = m.guideDocs
        if (alive) setGuideDocs(guides)
      })
      .catch(() => { if (alive) setGuidesFailed(true) }) // offline before the first visit: her own data is still searched
    return () => { alive = false }
  }, [active])

  const own = useMemo(
    () => (active ? appDocs({ cases, rooms, surgeons, sets, handover, experience }) : []),
    [active, cases, rooms, surgeons, sets, handover, experience],
  )
  const groups = useMemo(() => {
    const hits = searchDocs([...own, ...(guideDocs ?? [])], q)
    return GROUPS
      .map((g) => ({ ...g, hits: hits.filter((h) => h.doc.kind === g.kind) }))
      .filter((g) => g.hits.length > 0)
      .sort((a, b) => b.hits[0].score - a.hits[0].score)
  }, [own, guideDocs, q])

  if (!active) return null
  const total = groups.reduce((n, g) => n + g.hits.length, 0)
  const loading = !guideDocs && !guidesFailed
  const shownAll = open.query === q ? open.kinds : []

  return (
    <section className="search-results" aria-label="ผลการค้นหา">
      <p className="search-results__meta" role="status">
        {total > 0 ? `พบ ${total} รายการ` : loading || q !== query ? 'กำลังค้นหา…' : `ไม่พบ "${query.trim()}" ลองใช้คำสั้นลง หรือสะกดเป็นอังกฤษ`}
      </p>
      {groups.map((g) => {
        const all = shownAll.includes(g.kind)
        return (
          <section key={g.kind} className="search-group">
            <h2>{g.label} <span>{g.hits.length}</span></h2>
            <ul className="case-list__ul">
              {(all ? g.hits : g.hits.slice(0, PER_GROUP)).map((hit) => {
                const { doc } = hit
                const art = g.kind === 'tool' ? (doc.id as ToolId) : g.art
                return (
                  <li key={doc.id}>
                    <button type="button" className="case-list__item search-hit" onClick={() => onOpen(hit)}>
                      {art ? (
                        <span className="search-hit__art" style={toolStyle(art)} aria-hidden="true"><ToolArt tool={art} size={28} /></span>
                      ) : g.kind === 'room' ? (
                        <span className="search-hit__art" aria-hidden="true">{rooms.find((r) => r.id === doc.id)?.icon}</span>
                      ) : (
                        <span className="case-list__dot" style={{ background: cases.find((c) => c.id === doc.id)?.color }} />
                      )}
                      <span className="search-hit__text">
                        <strong><Marked text={doc.title} words={words} /></strong>
                        {doc.subtitle && <small><Marked text={doc.subtitle} words={words} /></small>}
                        {hit.snippet && (
                          <small className="search-hit__snippet">
                            <b>{hit.matched.slice(0, 3).join(', ')}</b> <Marked text={hit.snippet} words={words} />
                          </small>
                        )}
                      </span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                  </li>
                )
              })}
            </ul>
            {!all && g.hits.length > PER_GROUP && (
              <button type="button" className="search-group__more" onClick={() => setOpen({ query: q, kinds: [...shownAll, g.kind] })}>
                ดูอีก {g.hits.length - PER_GROUP} รายการ
              </button>
            )}
          </section>
        )
      })}
    </section>
  )
}
