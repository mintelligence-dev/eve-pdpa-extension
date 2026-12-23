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
    ['ผมนับถือศาสนาพุทธครับ', ['ศาสนาพุทธ:1']],
    ['แม่เป็นมุสลิมค่ะ ขอเมนูฮาลาล', ['มุสลิม:1']],
    ['ลูกค้าเป็นคริสเตียน ไม่สะดวกวันอาทิตย์', ['คริสเตียน:1']],
    ['ภรรยาผมเป็นคาทอลิกครับ', ['คาทอลิก:1']],
    ['ดิฉันเป็นคนพุทธค่ะ', ['พุทธ:1']],
    ['เพื่อนผมเป็นชาวซิกข์', ['ชาวซิกข์:1']],
    ['สมาชิกท่านนี้นับถือศาสนาอิสลาม', ['ศาสนาอิสลาม:1']],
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
    ['ผมไม่ได้นับถือศาสนาพุทธครับ', ['ศาสนาพุทธ:0.6/n']],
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

describe('a doubled or reported denial (benchmark, 18 Dec)', () => {
  table([
    ["I wouldn't say I'm not Sikh", ['Sikh:1']],
    ["I never said I wasn't Hindu", ['Hindu:1']],
    ["Don't tell me my mom isn't Catholic", ['Catholic:1']],
    ["I wouldn't say I'm Jewish, I just like the food", ['Jewish:0.6/n']],
    ["I can't eat pork, not because I'm Muslim, I'm vegetarian", ['Muslim:0.6/n']],
    ["I can't eat pork because I'm Muslim", ['Muslim:1']],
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

describe('round 2: context, spellings, tables, restating', () => {
  table([
    // Holding none, as the answer to a question about it.
    ['ไม่มีค่ะ', ['ไม่มี:1'], 'นับถือศาสนาอะไรคะ'],
    ['ไม่มีค่ะ', []],
    // A yes/no question that names one asked about it.
    ['มุสลิมค่ะ', ['มุสลิม:1'], 'ลูกค้าเป็นมุสลิมหรือเปล่าคะ'],
    // A line broken after "believes in".
    ['ผมนับถือ\nศาสนาอิสลามครับ', ['ศาสนาอิสลาม:1']],
    ['นับถือศาสนาพุธครับ', ['ศาสนาพุธ:1']],
    // "คริส" only right after a state word: also a name.
    ['หนูเป็นคริสค่ะ', ['คริส:1']],
    ['คุณคริสสั่งของค่ะ', []],
    ['ของขวัญวันคริสมาส', []],
    ['id,religion\n1,Buddhist', ['Buddhist:1']],
    // Dialect.
    ['กูเป็นพุทธ', ['พุทธ:1']],
    ['ผมเปลี่ยนจากอิสลามมานับถือพุทธค่ะ', ['อิสลาม:1', 'พุทธ:1']],
    // "We" is left out: "พวกเราชาวพุทธ…" opens sermons.
    ['เรานับถือศาสนาพุทธค่ะ', ['ศาสนาพุทธ:0.75']],
  ])
  table(
    [
      // A reply restating what the customer said.
      ['Noted: you are Buddhist, so we will prepare a vegetarian set.', ['Buddhist:1']],
      // "…ใช่ไหมคะ" going out is the shop checking: it asks (demo test report,
      // 22 Dec, issue 21). From the customer it confirms; see below.
      ['ภรรยาของคุณเป็นคาทอลิก ใช่ไหมคะ', ['คาทอลิก:0.5']],
    ],
    'outbound',
  )
  table([['ภรรยาเป็นคาทอลิก ใช่ไหมคะ', ['คาทอลิก:1']]])
})

describe('the words that narrow a belief are hidden with it', () => {
  table([
    ['ผมนับถือศาสนาคริสต์นิกายคาทอลิกครับ', ['ศาสนาคริสต์นิกายคาทอลิก:1']],
    ['ภรรยาผมนับถือศาสนาบาไฮ', ['ศาสนาบาไฮ:1']],
  ])
})

describe('round 3: dialect, ordination, institutions, forms', () => {
  table([
    ['ข้อยบ่มีศาสนาเด้อ', ['บ่มีศาสนา:1']],
    ['แม่อุ๊ยเป๋นคริสต์เจ้า', ['คริสต์:1']],
    ['Passenger 22B is Hindu', ['Hindu:1']],
    ['my aunt is a nun', ['nun:1']],
    // Ordained or about to be; "บวชเป็น" leaves the name to what follows.
    ['พี่ชายจะบวชวันเสาร์นี้ค่ะ', ['บวช:1']],
    ['ลูกสาวบวชเป็นภิกษุณีค่ะ', ['ภิกษุณี:1']],
    ['บริษัทอนุญาตให้ลาบวชได้ครั้งเดียว', ['ลาบวช:0.75']],
    // Labels: a bilingual one, dot leaders, a chosen option; a list of choices is no answer.
    ['ศาสนา (Religion): อิสลาม', ['อิสลาม:1']],
    ['Religion .......... Buddhist', ['Buddhist:1']],
    [
      '<select name="religion"><option>คริสต์</option><option selected>พุทธ</option></select>',
      ['พุทธ:1', 'คริสต์:0.5'],
    ],
    ['{"religions_offered":["Buddhism","Islam"]}', ['Buddhism:0.5', 'Islam:0.5']],
  ])
})

describe('denials and suppositions, read to the end of their clause (benchmark, 17 Dec)', () => {
  table([
    ['ไม่ใช่ว่าลุงไม่ใช่ซิกข์ครับ', ['ซิกข์:1']],
    ['ถ้าเป็นฮินดูต้องใช้ฟอร์มไหนคะ แต่ภรรยาผมเป็นซิกข์ค่ะ', ['ฮินดู:0.6/h', 'ซิกข์:1']],
    ['ไม่ใช่ซิกข์ เป็นฮินดูค่ะ', ['ซิกข์:0.6/n', 'ฮินดู:1']],
    ['คุณป้าไม่ได้เป็นซิกข์ ป้าอีกคนเป็นซิกข์', ['ซิกข์:0.6/n', 'ซิกข์:1']],
    ['If my wife were Hindu, would that change the visa form?', ['Hindu:0.6/h']],
  ])
})

describe('in a guard', () => {
  const policy = definePolicy({ entitySet: '0.1', entities: {}, onUnmapped: 'redact' })

  it('is read by default, with its own label', () => {
    const guard = createGuard({ policy, onAudit: () => {} })
    expect(guard.processSync('ผมนับถือศาสนาพุทธครับ', { boundary: 'inbound' }).text).toBe(
      'ผมนับถือ[ศาสนา]ครับ',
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
