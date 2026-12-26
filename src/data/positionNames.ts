/** The surgical positions by name only, so a case can link to one without loading the whole guide */

export type PositionId =
  | 'supine' | 'trendelenburg' | 'reverse' | 'lithotomy' | 'lateral' | 'prone' | 'sitting'
  | 'neck' | 'lloyd' | 'cesarean' | 'kidney' | 'jackknife' | 'fracture'

export const POSITION_SHORT: Record<PositionId, string> = {
  supine: 'หงาย',
  trendelenburg: 'หัวต่ำ',
  reverse: 'หัวสูง',
  lithotomy: 'ขาหยั่ง',
  lateral: 'ตะแคง',
  prone: 'คว่ำ',
  sitting: 'นั่ง',
  neck: 'แหงนคอ',
  lloyd: 'ขาหยั่งต่ำ',
  cesarean: 'ผ่าคลอด',
  kidney: 'ตะแคงหักเตียง',
  jackknife: 'คว่ำหักเตียง',
  fracture: 'เตียงดึงขา',
}

/** Words that mean each position in a case's own text; the first that fits a stretch of text takes it */
const NAMES: [PositionId, RegExp][] = [
  ['fracture', /\b(?:fracture|(?:orthop\w+\s+)?traction)\s+table\b|เตียงดึงขา/gi],
  ['kidney', /\bkidney\s+(?:position|rest)\b|\b(?:flexed|flank)\s+(?:lateral|position)(?:\s+decubitus)?\b|\blateral(?:\s+decubitus)?\s+(?:with\s+)?(?:table\s+)?(?:flex\w*|break\w*)\b|ตะแคงหักเตียง/gi],
  ['jackknife', /\b(?:prone\s+)?jack[\s-]*knife\b|\bkraske\b|คว่ำหักเตียง/gi],
  ['lloyd', /\blloyd[\s-]*davies\b|\blow\s+lithotomy\b|ขาหยั่งต่ำ/gi],
  ['neck', /\b(?:supine\s*(?:with|,)?\s*)?(?:neck|head)\s+(?:hyper[\s-]*)?exten\w+|\bshoulder\s+roll\b|(?:นอนหงาย\s*)?แหงนคอ/gi],
  // The table tilted for a caesarean is a position of its own; the patient still lies on the back
  ['cesarean', /\b(?:supine\s*(?:with|,)?\s*)?left\s+(?:lateral\s+|uterine\s+)?(?:tilt|displacement)\b|(?:นอนหงาย\s*)?เอียงซ้าย/gi],
  ['reverse', /reverse[\s-]*trend\w*|(?:หัว|ศีรษะ)สูง/gi],
  ['trendelenburg', /trend[ae]l\w*|(?:หัว|ศีรษะ)ต่ำ/gi],
  ['sitting', /beach[\s-]*chair|\b(?:semi[\s-]*)?(?:sitting|fowler\w*)|(?:กึ่ง|ท่า)นั่ง/gi],
  ['lithotomy', /lithotomy|ขาหยั่ง/gi],
  // "Lateral" alone is also a side of the body, so it counts only where a position is being named
  ['lateral', /\blateral\s+(?:decubitus|position)\b|\bdecubitus|(?:^|\bposition\s*:?|ท่า)\s*(?:(?:left|right|lt\.?|rt\.?)\s+)?lateral\b(?!\s+(?:tilt|side))|ตะแคง/gim],
  ['prone', /\bprone\b|นอนคว่ำ|ท่าคว่ำ/gi],
  ['supine', /\bsupine\b|นอนหงาย|ท่าหงาย/gi],
]

/** The positions a case's positioning text speaks of, in the order it names them */
export function positionsIn(text: string): PositionId[] {
  let rest = text.replace(/<(?:br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ')
  const found: { id: PositionId; at: number }[] = []
  for (const [id, words] of NAMES) {
    rest = rest.replace(words, (m, ...args) => {
      const at = args.find((a) => typeof a === 'number') as number
      found.push({ id, at })
      return ' '.repeat(m.length)
    })
  }
  return [...new Set(found.sort((a, b) => a.at - b.at).map((f) => f.id))]
}
