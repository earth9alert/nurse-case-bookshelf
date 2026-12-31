import { BODY_PARTS, SYSTEM_BY_ID } from '../data/anatomy'
import { LOOP_SCENARIOS } from '../data/colon'
import { KNOTS, THROW_COUNTS } from '../data/knots'
import { NEEDLE_CODES, NEEDLE_POINTS, NEEDLE_SHAPES, SUTURES, SUTURE_SIZES } from '../data/sutures'
import { POSITIONS } from '../data/positions'
import { TRAY } from '../data/tray'
import { searchDoc, type SearchDoc } from './search'

/** The result that opens the needle tab of the suture guide */
export const NEEDLES_ID = 'needles'
/** The one that opens the knots */
export const KNOTS_ID = 'knots'

/**
 * The built-in guides for the home search box. Their texts are large, so this file is fetched
 * on the first search (see SearchContent) and stays out of the first screen's code.
 */
export const guideDocs: SearchDoc[] = [
  ...SUTURES.map((s) => searchDoc({
    kind: 'suture', id: s.id, title: `${s.brands} (${s.name})`, subtitle: s.absorbable ? 'ไหมละลาย' : 'ไหมไม่ละลาย', words: s.keywords.join(' '),
    fields: [
      { label: 'ใช้ทำอะไร', text: s.uses.join(', ') },
      { label: 'ข้อควรรู้', text: s.tips.join(' · ') },
      { label: 'แรงดึง', text: s.strength },
      { label: 'ชนิดเส้น', text: `${s.structure} ${s.origin}` },
    ],
  })),
  searchDoc({
    kind: 'suture', id: NEEDLES_ID, title: 'เข็มและเบอร์ไหม', words: 'needle size',
    fields: [
      { label: 'ความโค้ง', facts: NEEDLE_SHAPES }, { label: 'ปลายเข็ม', facts: NEEDLE_POINTS },
      { label: 'รหัสเข็ม', facts: NEEDLE_CODES }, { label: 'เบอร์ไหม', facts: SUTURE_SIZES },
    ].flatMap(({ label, facts }) => facts.map((f) => ({ label, text: `${f.name} · ${f.detail}` }))),
  }),
  searchDoc({
    kind: 'suture', id: KNOTS_ID, title: 'ผูกปมไหม 3 มิติ', subtitle: KNOTS.map((k) => k.name).join(' · '), words: 'knot tie ผูกไหม ผูกปม instrument tie throw',
    fields: [
      ...KNOTS.map((k) => ({ label: `${k.thai} (${k.name})`, text: k.about })),
      { label: 'ผูกกี่ครั้ง', text: THROW_COUNTS.map((c) => `${c.what} ${c.count}`).join(' · ') },
    ],
  }),
  ...TRAY.map((t) => searchDoc({
    kind: 'table', id: t.id, title: t.name, subtitle: t.call ?? t.use, words: 'instrument เครื่องมือ',
    fields: [{ label: 'ใช้ทำอะไร', text: t.use }, { label: 'ดูตรงไหน', text: t.mark }],
  })),
  ...POSITIONS.map((p) => searchDoc({
    kind: 'position', id: p.id, title: p.name, subtitle: p.en, words: `${p.short} position ท่า`,
    fields: [
      { label: 'ใช้กับ', text: p.use },
      ...p.points.map((x) => ({ label: x.name, text: `${x.name} · ${x.how}` })),
      { label: 'ลำดับการจัดท่า', text: p.steps.join(' · ') },
    ],
  })),
  ...BODY_PARTS.map((p) => searchDoc({
    kind: 'anatomy', id: p.id, title: p.th, subtitle: `${p.en} · ${SYSTEM_BY_ID.get(p.system)?.label ?? ''}`,
    fields: [
      { label: 'หน้าที่', text: p.info },
      { label: 'ในห้องผ่าตัด', text: p.note ?? '' },
      ...(p.facts ?? []),
    ],
  })),
  ...LOOP_SCENARIOS.map((s) => searchDoc({
    kind: 'anatomy', id: s.id, title: s.title, subtitle: 'ช่วยหมอเมื่อกล้องขด', words: s.short,
    fields: [{ label: 'อาการ', text: s.signs }, { label: 'พยาบาลช่วย', text: s.nurse.join(' · ') }, { label: 'ท่า', text: s.position }],
  })),
]
