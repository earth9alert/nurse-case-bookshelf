import { describe, expect, test } from 'vitest'
import { highlight, matchesWords, plainText, queryWords, searchDoc, searchDocs, type SearchDoc } from './search'

const doc = (id: string, title: string, fields: SearchDoc['fields'] = [], extra: Partial<SearchDoc> = {}): SearchDoc =>
  searchDoc({ kind: 'case', id, title, fields, ...extra })
const found = (docs: SearchDoc[], q: string) => searchDocs(docs, q).map((h) => h.doc.id)

describe('finding by words', () => {
  const docs = [
    doc('tkr', 'Total Knee Replacement', [{ label: 'อุปกรณ์', text: 'Retractor, Saw' }], { subtitle: 'เปลี่ยนข้อเข่า' }),
    doc('appy', 'Appendectomy', [{ label: 'Step', text: 'ผูก base ด้วย Vicryl 2-0', target: 'steps' }]),
  ]

  test('in any order, whatever the case', () => {
    expect(found(docs, 'knee total')).toEqual(['tkr'])
    expect(found(docs, 'TOTAL   knee')).toEqual(['tkr'])
  })

  test('spread over the title and the text', () => {
    expect(found(docs, 'vicryl append')).toEqual(['appy'])
    expect(found(docs, 'retractor เข่า')).toEqual(['tkr'])
  })

  test('needs every word', () => {
    expect(found(docs, 'knee vicryl')).toEqual([])
  })

  test('nothing typed finds nothing', () => {
    for (const q of ['', '   ', '\n\t', '\u00a0']) expect(searchDocs(docs, q)).toEqual([])
  })

  test('hidden words count but are not shown', () => {
    const tool = searchDoc({ kind: 'tool', id: 'count', title: 'นับของ', words: 'gauze swab', fields: [] })
    expect(searchDocs([tool], 'swab')[0]).toMatchObject({ snippet: '', matched: [] })
  })
})

describe('the order of results', () => {
  test('a title beats a subtitle, which beats the text', () => {
    const docs = [
      doc('text', 'A', [{ label: 'Dx', text: 'hernia' }]),
      doc('sub', 'B', [], { subtitle: 'hernia' }),
      doc('title', 'Inguinal hernia'),
      doc('start', 'Hernia repair'),
      doc('exact', 'Hernia'),
    ]
    expect(found(docs, 'hernia')).toEqual(['exact', 'start', 'title', 'sub', 'text'])
  })
})

test('the start of a word beats the middle of one ("cement" in "Replacement")', () => {
  const docs = [
    doc('knee', 'Knee Replacement', [{ label: 'อุปกรณ์', text: 'Bone cement', target: 'equipment' }]),
    doc('hip', 'Hip Replacement'),
    doc('kypho', 'Cement augmentation'),
  ]
  expect(found(docs, 'cement')).toEqual(['kypho', 'knee', 'hip'])
  expect(searchDocs(docs, 'cement')[1].target).toBe('equipment')
})

describe('where it was found', () => {
  test('names the part, points at it and shows the words around it', () => {
    const long = `${'ก่อนหน้านี้ '.repeat(20)}ใช้ Maryland จับ duct${' ต่อจากนี้'.repeat(30)}`
    const [hit] = searchDocs([doc('c', 'Chole', [{ label: 'Dx', text: 'gallstone' }, { label: 'Step', text: long, target: 'steps' }])], 'maryland')
    expect(hit).toMatchObject({ matched: ['Step'], target: 'steps' })
    expect(hit.snippet).toContain('ใช้ Maryland จับ duct')
    expect(hit.snippet.length).toBeLessThan(140)
    expect(hit.snippet.startsWith('…') && hit.snippet.endsWith('…')).toBe(true)
  })

  test('the part with the most of the words is the one opened', () => {
    const [hit] = searchDocs([doc('c', 'Chole', [
      { label: 'Dx', text: 'clip', target: 'dx' },
      { label: 'Step', text: 'clip duct', target: 'steps' },
    ])], 'duct clip')
    expect(hit).toMatchObject({ target: 'steps', matched: ['Step'] })
  })

  test('found by its name alone: opens at the start', () => {
    const [hit] = searchDocs([doc('c', 'Clip', [{ label: 'Step', text: 'clip duct', target: 'steps' }])], 'clip')
    expect(hit.target).toBeUndefined()
  })
})

describe('text', () => {
  test('markup is never matched, and does not split a word', () => {
    const d = [doc('c', 'T', [{ label: 'Dx', text: plainText('<p>Mary<span style="background-color:red">land</span></p><p>A&amp;B&nbsp;C</p>') }])]
    expect(found(d, 'maryland')).toEqual(['c'])
    expect(found(d, 'a&b c')).toEqual(['c'])
    for (const q of ['span', '<p>', 'background', 'nbsp']) expect(found(d, q), q).toEqual([])
  })

  test('signs like < and > in a note are kept', () => {
    expect(plainText('ความดัน <90 หรือ >160')).toBe('ความดัน <90 หรือ >160')
  })

  test('the same Thai typed another way is found', () => {
    const d = [doc('c', 'แผลผ่าตัด น้ำเกลือ')]
    expect(found(d, 'เเผล')).toEqual(['c'])
    expect(found(d, 'นํ้าเกลือ')).toEqual(['c'])
    expect(found([doc('c', 'เเผล')], 'แผล')).toEqual(['c'])
  })

  test('matchesWords for a plain list', () => {
    expect(matchesWords('Total Knee', queryWords('knee tot'))).toBe(true)
    expect(matchesWords('Total Knee', queryWords(''))).toBe(true)
    expect(matchesWords('Total Knee', queryWords('hip'))).toBe(false)
  })
})

describe('highlighting', () => {
  const marked = (text: string, q: string) => highlight(text, queryWords(q)).map((p) => (p.hit ? `[${p.text}]` : p.text)).join('')

  test('marks every word, and joins those that touch', () => {
    expect(marked('Total Knee', 'knee total')).toBe('[Total] [Knee]')
    expect(marked('abcd', 'ab bc')).toBe('[abc]d')
    expect(marked('Total', '')).toBe('Total')
  })

  test('never parts a Thai letter from its vowel or tone mark', () => {
    expect(marked('ผู้ป่วย', 'ผ')).toBe('[ผู้]ป่วย')
  })
})
