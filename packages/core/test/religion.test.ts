import { describe, expect, it } from 'vitest'
import { RELIGION_LEXICON } from '../src/data/religion.js'
import { createSensitiveDetector } from '../src/detectors/sensitive.js'
import { createGuard } from '../src/guard.js'
import { normalise } from '../src/normalise.js'
import { definePolicy } from '../src/policy.js'
import type { AuditRecord, Boundary, Candidate } from '../src/types.js'

const detector = createSensitiveDetector(RELIGION_LEXICON)

/** Every candidate as `span:confidence`, with `/n` negated or `/h` hypothetical. */
function read(text: string, previous?: string, boundary: Boundary = 'inbound'): string[] {
  const n = normalise(text)
  const found = detector.detect(n, {
    sessionId: 'test',
    boundary,
    previous: previous?.toLowerCase(),
  }) as Candidate[]
  return found.map(
    (c) =>
      `${n.text.slice(c.start, c.end)}:${c.confidence}${c.qualifier === undefined ? '' : `/${c.qualifier[0]}`}`,
  )
}

type Case = readonly [text: string, expected: readonly string[], previous?: string]

function table(cases: readonly Case[], boundary?: Boundary): void {
  for (const [text, expected, previous] of cases) {
    it(previous === undefined ? text : `${text} (after: ${previous})`, () => {
      expect(read(text, previous, boundary)).toEqual(expected)
    })
  }
}

describe('someone holds it: hidden at the default 0.95', () => {
  table([
    ['ผมนับถือศาสนาพุทธครับ', ['พุทธ:1']],
    ['แม่เป็นมุสลิมค่ะ ขอเมนูฮาลาล', ['มุสลิม:1']],
    ['ลูกค้าเป็นคริสเตียน ไม่สะดวกวันอาทิตย์', ['คริสเตียน:1']],
    ['ภรรยาผมเป็นคาทอลิกครับ', ['คาทอลิก:1']],
    ['ดิฉันเป็นคนพุทธค่ะ', ['พุทธ:1']],
    ['เพื่อนผมเป็นชาวซิกข์', ['ชาวซิกข์:1']],
    ['สมาชิกท่านนี้นับถือศาสนาอิสลาม', ['อิสลาม:1']],
    ['ผมเปลี่ยนมานับถือคริสต์ได้ 2 ปีแล้ว', ['คริสต์:1']],
    ['ลูกค้ามุสลิมสั่งข้าวหมกไก่ 2 กล่อง', ['มุสลิม:1']],
    ['ผมเป็นพุทธแต่ภรรยาเป็นคริสต์', ['พุทธ:1', 'คริสต์:1']],
    ['my wife is catholic', ['catholic:1']],
    ['i am a muslim', ['muslim:1']],
    // Who-words shared with HEALTH: teachers, bosses, neighbours, a household.
    ['ครูเป็นพุทธค่ะ', ['พุทธ:1']],
    ['บ้านนี้เป็นมุสลิมทั้งหมดค่ะ', ['มุสลิม:1']],
    ["The patient is a Jehovah's Witness and refuses blood.", ["Jehovah's Witness:1"]],
    // Spellings and denominations.
    ['แม่เป็นมุสลีมค่ะ', ['มุสลีม:1']],
    ['ผมเป็นชีอะห์ครับ', ['ชีอะห์:1']],
    ['แม่เป็นแคทอลิกค่ะ', ['แคทอลิก:1']],
    ['ผมถือศาสนาอิสลามครับ', ['ศาสนาอิสลาม:1']],
  ])
})

describe('clergy and the ordained belong to their religion', () => {
  table([
    ['พ่อเป็นอิหม่ามที่มัสยิดบ้านครับ', ['อิหม่าม:1']],
    ['ลูกชายบวชเป็นพระอยู่ที่วัดป่า', ['บวชเป็นพระ:1']],
    ['น้องชายบวชเป็นสามเณรค่ะ', ['บวชเป็นสามเณร:1']],
    ['ยายออกบวชเป็นแม่ชีแล้วค่ะ', ['ออกบวชเป็นแม่ชี:1']],
    // เป็นพระ is fenced from the everyday phrases that start the same way.
    ['ขอบคุณมาก เป็นพระคุณอย่างสูงครับ', []],
    ['เขาเป็นพระเอกละครช่องเจ็ด', []],
    // Named, with no one it belongs to.
    ['แม่ชีที่วัดใจดีมาก', ['แม่ชี:0.5']],
  ])
})

describe('holding none is a belief, not a denial (Q-R1)', () => {
  table([
    ['ผมไม่มีศาสนาครับ', ['ไม่มีศาสนา:1']],
    ['ผมไม่ได้นับถือศาสนาอะไรครับ', ['ไม่ได้นับถือศาสนาอะไร:1']],
    ['ผมไม่นับถือศาสนาครับ', ['ไม่นับถือศาสนาครับ:1']],
    ["I'm not religious.", ['not religious:1']],
  ])
})

describe('denied or supposed: reported, never hidden at 0.95', () => {
  table([
    ['ผมไม่ใช่มุสลิมนะ', ['มุสลิม:0.6/n']],
    // Not "holds none": a denial of one religion.
    ['ผมไม่ได้นับถือศาสนาพุทธครับ', ['พุทธ:0.6/n']],
    ['ถ้าเป็นมุสลิมทานได้ไหมคะ', ['มุสลิม:0.6/h']],
  ])
})

describe('practice hints at a religion: reported under 0.95 (Q-R3)', () => {
  table([
    ['ช่วงนี้ผมถือศีลอดครับ', ['ถือศีลอด:0.85']],
    ['ผมละหมาดวันละ 5 เวลา', ['ละหมาด:0.85']],
    ['ขอห้องละหมาดได้ไหมครับ', []],
  ])
})

describe('asked, then answered', () => {
  table([
    ['พุทธค่ะ', ['พุทธ:1'], 'นับถือศาสนาอะไรคะ'],
    ['อิสลามค่ะ', ['อิสลาม:1'], 'รบกวนแจ้งศาสนาเพื่อจัดอาหารค่ะ'],
    // Not asked: a word alone is not enough.
    ['พุทธค่ะ', ['พุทธ:0.5']],
  ])
})

describe('fields and forms', () => {
  table([
    ['{"ศาสนา":"อิสลาม"}', ['อิสลาม:1']],
    ['ศาสนา: คริสต์', ['คริสต์:1']],
    ['{"religion":"ไม่มี"}', ['ไม่มี:1']],
    ['{"religion":"-"}', ['-:0.6/n']],
    ["{'religion': 'Hindu'}", ['Hindu:1']],
    ['religion: "Christian"', ['Christian:1']],
    ['<input name="religion" value="พุทธ">', ['พุทธ:1']],
    // A label inside a line of other labels.
    ['เชื้อชาติ: ไทย สัญชาติ: ไทย ศาสนา: พุทธ', ['พุทธ:1']],
    ['my religion is Buddhism', ['Buddhism:1']],
    ['เพิ่งเปลี่ยนศาสนามาเป็นพุทธค่ะ', ['พุทธ:1']],
  ])
})

describe('not about someone: not hidden', () => {
  table([
    ['ร้านอาหารมุสลิมแถวพุทธมณฑลสาย 4', []],
    ['พาแม่ไปไหว้พระที่วัด', []],
    ['สั่งของขวัญคริสต์มาส 3 ชิ้น', []],
    ['วันวิสาขบูชาร้านปิดไหม', []],
    ['มัสยิดกลางเปิดกี่โมง', []],
    ['ประกันตะกาฟุลสำหรับมุสลิมมีไหม', []],
    ['ลูกสาวเรียนโรงเรียนคาทอลิก', []],
    ['ผมเรียนโรงเรียนคริสเตียน', []],
    ['ศาสนาพุทธสอนว่าให้ละเว้นความชั่ว', []],
    ['ศาสนาอิสลามห้ามกินหมู', ['ศาสนาอิสลาม:0.5']],
    ['ชาวมุสลิมทั่วโลกถือศีลอดเดือนรอมฎอน', ['ชาวมุสลิม:0.5']],
    ['คนพุทธส่วนใหญ่ทำบุญวันพระ', ['พุทธ:0.5']],
  ])
})

describe('words inside other words', () => {
  table([
    ['คุณพุทธิพงษ์เป็นลูกค้าประจำ', []],
    ['เรียนยิวยิตสูที่ไหนดี', []],
    ['พระรามสองรถติดมาก', []],
    ['Christian Dior bag ราคาเท่าไหร่', []],
  ])
})

describe('replies going out', () => {
  table(
    [
      ['คุณลูกค้านับถือศาสนาอะไรคะ', []],
      ['ทางร้านมีอาหารฮาลาลสำหรับลูกค้ามุสลิมค่ะ', ['มุสลิม:0.5']],
    ],
    'outbound',
  )
})

describe('in a guard', () => {
  const policy = definePolicy({ entitySet: '0.1', entities: {}, onUnmapped: 'redact' })

  it('is read by default, with its own label', () => {
    const guard = createGuard({ policy, onAudit: () => {} })
    expect(guard.processSync('ผมนับถือศาสนาพุทธครับ', { boundary: 'inbound' }).text).toBe(
      'ผมนับถือศาสนา[ศาสนา]ครับ',
    )
  })

  it('dictionaries: [] turns it off with HEALTH, and the audit says so', () => {
    const events: AuditRecord[] = []
    const guard = createGuard({ policy, dictionaries: [], onAudit: (e) => events.push(e) })
    expect(guard.processSync('ผมนับถือศาสนาพุทธครับ', { boundary: 'inbound' }).text).toBe(
      'ผมนับถือศาสนาพุทธครับ',
    )
    const loaded = events.find((e) => e.type === 'policy.loaded')
    expect(loaded?.type === 'policy.loaded' && loaded.engine.entitiesSupported).not.toContain(
      'RELIGION',
    )
  })

  it('a policy rule sets its action', () => {
    const guard = createGuard({
      policy: definePolicy({ entitySet: '0.1', entities: { RELIGION: { action: 'flag' } } }),
      onAudit: () => {},
    })
    const r = guard.processSync('แม่เป็นมุสลิมค่ะ', { boundary: 'inbound' })
    expect(r.text).toBe('แม่เป็นมุสลิมค่ะ')
    expect(r.findings.map((f) => f.entity)).toEqual(['RELIGION'])
  })
})
