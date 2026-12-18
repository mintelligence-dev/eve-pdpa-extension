import { describe, expect, it } from 'vitest'
import { DISABILITY_LEXICON } from '../src/data/disability.js'
import { createSensitiveDetector } from '../src/detectors/sensitive.js'
import { createGuard } from '../src/guard.js'
import { normalise } from '../src/normalise.js'
import { definePolicy } from '../src/policy.js'
import type { AuditRecord, Candidate } from '../src/types.js'
import { LINEAR_AT_4X, slowdownAt4x } from './helpers/grows-linearly.js'

const detector = createSensitiveDetector(DISABILITY_LEXICON)

/** Every candidate as `span:confidence`, with `/n` negated or `/h` hypothetical. */
function read(text: string, previous?: string): string[] {
  const n = normalise(text)
  const found = detector.detect(n, {
    sessionId: 'test',
    boundary: 'inbound',
    previous: previous?.toLowerCase(),
  }) as Candidate[]
  return found.map(
    (c) =>
      `${n.text.slice(c.start, c.end)}:${c.confidence}${c.qualifier === undefined ? '' : `/${c.qualifier[0]}`}`,
  )
}

type Case = readonly [text: string, expected: readonly string[], previous?: string]

function table(cases: readonly Case[]): void {
  for (const [text, expected, previous] of cases) {
    it(previous === undefined ? text : `${text} (after: ${previous})`, () => {
      expect(read(text, previous)).toEqual(expected)
    })
  }
}

describe('someone has a disability: hidden at the default 0.95', () => {
  table([
    ['ลูกสาวตาบอดค่ะ', ['ตาบอด:1']],
    ['พี่สาวหูหนวกค่ะ', ['หูหนวก:1']],
    ['แม่หูตึงตามวัยค่ะ', ['หูตึง:1']],
    ['พ่อเป็นอัมพาตครึ่งล่าง', ['อัมพาตครึ่งล่าง:1']],
    ['ลูกเป็นออทิสติกค่ะ', ['ออทิสติก:1']],
    ['ลูกสาวเป็นดาวน์ซินโดรม', ['ดาวน์ซินโดรม:1']],
    ['ลูกเป็นดิสเล็กเซีย', ['ดิสเล็กเซีย:1']],
    ['my son is autistic', ['autistic:1']],
    ['my dad is blind', ['blind:1']],
  ])
})

describe('said outright: a card, a prosthesis, sign language', () => {
  table([
    ['ผมมีบัตรคนพิการครับ', ['บัตรคนพิการ:1']],
    ['พ่อใส่ขาเทียมครับ', ['ใส่ขาเทียม:1']],
    ['พี่สาวหูหนวกเป็นใบ้ ใช้ภาษามือ', ['หูหนวกเป็นใบ้:1', 'ใช้ภาษามือ:1']],
  ])
})

describe('reported, never hidden at 0.95', () => {
  table([
    // A wheelchair may be for a week.
    ['แม่นั่งวีลแชร์ค่ะ', ['นั่งวีลแชร์:0.85']],
    ['ผมไม่ได้พิการนะ', ['พิการ:0.6/n']],
    ['ถ้าเป็นคนพิการลดราคาไหม', ['คนพิการ:0.6/h']],
  ])
})

describe('fields and forms', () => {
  it('a disability field is read whole', () => {
    expect(read('ความพิการ: ทางการเคลื่อนไหว')).toContain('ทางการเคลื่อนไหว:1')
    expect(read('{"disability":"hearing"}')).toEqual(['hearing:1'])
  })
})

describe('not about someone, or not a disability: not hidden', () => {
  table([
    ['ทางลาดสำหรับคนพิการอยู่ไหน', []],
    ['ใบ้หวยงวดนี้หน่อย', []],
    ['หมาตาบอดข้างเดียว', []],
    ['คนพิการในไทยกว่า 2 ล้านคน', []],
    ['your account is disabled', []],
    ['blind spot on the left mirror', []],
    // Conditions that are health data, not a disability.
    ['พ่อเป็นอัมพาตใบหน้า', []],
    ['ลูกเป็นโรคหัวใจพิการแต่กำเนิด', []],
    ['ผมตาบอดสีครับ', []],
  ])
})

describe('rounds 1 and 2: forms, answers, lists, replies', () => {
  table([
    // A label in a log line, a card field, an answer to "what kind?".
    ['ความพิการ=ทางการเห็น', ['ทางการเห็น:1']],
    ['บัตรคนพิการ: มี', ['มี:1']],
    ['ทางการเห็นค่ะ', ['ทางการเห็น:1'], 'ผู้เดินทางมีความพิการประเภทไหนคะ'],
    // After another list's term: "และ", or a space between traits.
    ['คุณยายเป็นชาวม้งและตาบอดค่ะ', ['ตาบอด:1']],
    ['ยายเป็นชาวมอญ หูตึง ไม่ค่อยเข้าใจภาษาไทยด้วยค่ะ', ['หูตึง:1']],
    // A reply: "ของคุณ" is "your", not a title before a name.
    ['รับทราบค่ะ ขอบคุณที่แจ้งว่าลูกสาวของคุณตาบอด', ['ตาบอด:1']],
    ['ใช้บัตรคนพิการของคุณพ่อลดค่าโดยสารได้ค่ะ', ['บัตรคนพิการ:1']],
    // A bot checking what it heard asks.
    ['รบกวนยืนยันอีกครั้งนะคะ ว่าน้องชายของคุณเป็นดาวน์ซินโดรมใช่ไหมคะ', ['ดาวน์ซินโดรม:0.5']],
    ['Her brother is intellectually disabled', ['intellectually disabled:1']],
    ['My uncle is a wheelchair user', ['wheelchair user:0.85']],
    ['หอผู้ป่วยอัมพาตและฟื้นฟู อยู่ชั้น 5', []],
  ])
})

describe('denials and suppositions, read to the end of their clause (benchmark, 17 Dec)', () => {
  table([
    ['ไม่ใช่ว่าน้องไม่ได้หูหนวกค่ะ', ['หูหนวก:1']],
    ['ถ้าเป็นออทิสติกต้องทำยังไงคะ แต่ลูกผมเป็นหูหนวกค่ะ', ['ออทิสติก:0.6/h', 'หูหนวก:1']],
    ['ลูกไม่ได้ตาบอด แต่หูหนวกค่ะ', ['ตาบอด:0.6/n', 'หูหนวก:1']],
    // "never" before a disability denies it; in health it may mean "never treated".
    ['พี่สาวไม่เคยหูหนวกค่ะ', ['หูหนวก:0.6/n']],
    ['ลุงเดินไม่ได้ ท่านเป็นอัมพาตทั้งตัวมาสิบปี', ['อัมพาตทั้งตัว:1']],
  ])
})

describe('an inability is the condition, not a denial (benchmark, 18 Dec)', () => {
  table([
    // The "ไม่" inside is part of what is said: someone, or a lasting cue, ties it.
    ['ป้าเดินไม่ได้ค่ะ', ['เดินไม่ได้:1']],
    ['น้าชายมองไม่เห็นตั้งแต่เกิดค่ะ', ['มองไม่เห็นตั้งแต่เกิด:1']],
    ['หลานฟังไม่ได้ยินมาห้าปีแล้ว', ['ฟังไม่ได้ยิน:1']],
    ['ผมยกแขนซ้ายไม่ได้ครับ', ['ยกแขนซ้ายไม่ได้:1']],
    ['คุณปู่ลุกนั่งเองไม่ได้ค่ะ', ['ลุกนั่งเองไม่ได้:1']],
    ['ลูกพูดไม่ชัดตั้งแต่เด็กค่ะ', ['พูดไม่ชัด:1']],
    // Tone marks typed loosely.
    ['พี่ชายมองไม้เห้นแล้วค่ะ', ['มองไม้เห้น:1']],
    ['ตาข้างขวาไม่เห็นค่ะ', ['ตาข้างขวาไม่เห็น:1']],
    // Not "disagree", and not "did not hear": the act or the organ comes first.
    ['ผมไม่เห็นด้วยครับ', []],
    ['แม่ไม่ได้ยินเสียงเรียกค่ะ', []],
  ])

  it('the words before a polite ending belong to another condition', () => {
    expect(read("แม่หูหนวกตั้งแต่เกิดค่ะ can't hear anything")).toEqual(['หูหนวกตั้งแต่เกิด:1'])
  })
})

describe("an inability with an object, a measure or a passing cause is no one's condition", () => {
  table([
    ['ป้าเดินไม่ได้ไกลค่ะ', ['เดินไม่ได้:0.5']],
    ['ผมมองไม่เห็นป้ายเลยครับ', ['มองไม่เห็น:0.5']],
    ['ผมพูดไม่ได้ว่าชอบหรือไม่ชอบ', ['พูดไม่ได้:0.5']],
    ['ตอนนี้ผมพูดไม่ได้ครับ ขอเข้าประชุมก่อน', ['พูดไม่ได้:0.5']],
    ['ผมฟังไม่ได้ยินเลยครับ สัญญาณขาด', ['ฟังไม่ได้ยิน:0.5']],
    ['พ่อเดินไม่ได้ชั่วคราว ขาแพลง', ['เดินไม่ได้:0.5']],
    // Without a person, a body part or a lasting cue, it is no one\'s.
    ['เดินไม่ได้ค่ะ', ['เดินไม่ได้:0.5']],
    // A lasting cue outweighs "now".
    ['ตอนนี้แม่เดินไม่ได้แล้ว ต้องใช้วีลแชร์', ['เดินไม่ได้:1', 'ใช้วีลแชร์:0.85']],
  ])
})

describe('an inability in English (benchmark, 18 Dec)', () => {
  table([
    ["My aunt can't walk without help", ["can't walk:1"]],
    ['My nephew cannot hear since birth', ['cannot hear:1']],
    ['She is unable to stand up on her own', ['unable to stand up:1']],
    // The writer\'s own "can\'t" is the call or the screen until something says it lasts.
    ["I can't hear you, the line is bad", ["can't hear:0.5"]],
    ["I can't see anything on this page", ["can't see:0.5"]],
    ["I can't walk anymore, not since the accident", ["can't walk:1"]],
    ["He can't stand it when people talk loudly", ["can't stand:0.5"]],
    ["My boss can't talk right now", ["can't talk:0.5"]],
  ])
})

describe('an inability and its denial, supposition and company', () => {
  table([
    ['ป้าไม่ได้เดินไม่ได้นะคะ แค่เจ็บเข่า', ['เดินไม่ได้:0.6/n']],
    ['ถ้าน้าเดินไม่ได้ต้องซื้อรถเข็นแบบไหน', ['เดินไม่ได้:0.6/h']],
    // The denial is of the clause before "but"; the inability is still said.
    ['ผมไม่ได้เป็นเบาหวาน แต่ป้าพูดไม่ได้', ['พูดไม่ได้:1']],
    ['พ่อไม่ได้เป็นไตวายค่ะ แต่ยืนเองไม่ได้', ['ยืนเองไม่ได้:1']],
    // The person is the clause\'s before it, or a relative named after.
    ['เดินไม่ได้ค่ะ คุณยาย', ['เดินไม่ได้:1']],
    // A named condition beside it is the one reported.
    ['คุณลุงพิการเดินไม่ได้ค่ะ', ['พิการ:1']],
    ['ลูกไม่ได้หูหนวกนะคะ แต่พ่อได้ยินไม่ชัด', ['หูหนวก:0.6/n', 'ได้ยินไม่ชัด:1']],
  ])

  it('is hidden in a guard', () => {
    const guard = createGuard({
      policy: definePolicy({ entitySet: '0.1', entities: {}, onUnmapped: 'redact' }),
      onAudit: () => {},
    })
    expect(guard.processSync('ป้าเดินไม่ได้ค่ะ', { boundary: 'inbound' }).text).toBe('ป้า[ความพิการ]ค่ะ')
  })

  it('a reply to "any care to take?" is read as an answer', () => {
    expect(read('หูไม่ได้ยินค่ะ', 'มีข้อจำกัดอะไรที่เราต้องดูแลไหมคะ')).toEqual(['หูไม่ได้ยิน:1'])
  })
})

describe('"paralysed" with a person is a disability; with fear it is not', () => {
  table([
    ['My uncle is paralyzed', ['paralyzed:1']],
    ['I was paralysed with fear on stage', []],
  ])
})

describe('in a guard', () => {
  const policy = definePolicy({ entitySet: '0.1', entities: {}, onUnmapped: 'redact' })

  it('is read by default, with its own label', () => {
    const guard = createGuard({ policy, onAudit: () => {} })
    expect(guard.processSync('ลูกสาวตาบอดค่ะ', { boundary: 'inbound' }).text).toBe(
      'ลูกสาว[ความพิการ]ค่ะ',
    )
  })

  it('dictionaries: [] turns it off, and the audit says so', () => {
    const events: AuditRecord[] = []
    const guard = createGuard({ policy, dictionaries: [], onAudit: (e) => events.push(e) })
    expect(guard.processSync('ลูกสาวตาบอดค่ะ', { boundary: 'inbound' }).text).toBe('ลูกสาวตาบอดค่ะ')
    const loaded = events.find((e) => e.type === 'policy.loaded')
    expect(loaded?.type === 'policy.loaded' && loaded.engine.entitiesSupported).not.toContain(
      'DISABILITY',
    )
  })

  it('a HEALTH rule no longer covers it', () => {
    const guard = createGuard({
      policy: definePolicy({
        entitySet: '0.1',
        entities: { HEALTH: { action: 'flag' }, DISABILITY: { action: 'redact' } },
      }),
      onAudit: () => {},
    })
    const r = guard.processSync('ลูกสาวตาบอดค่ะ', { boundary: 'inbound' })
    expect(r.text).toBe('ลูกสาว[ความพิการ]ค่ะ')
    expect(r.findings.map((f) => f.entity)).toEqual(['DISABILITY'])
  })
})

describe('linear time', () => {
  const repeated = (word: string) => (n: number) =>
    detector.detect(normalise(word.repeat(n)), { sessionId: 's', boundary: 'inbound' })

  it('one disability repeated with no space', { timeout: 60_000 }, () => {
    expect(slowdownAt4x(repeated('ตาบอด'), 3_000)).toBeLessThan(LINEAR_AT_4X)
    expect(slowdownAt4x(repeated('คนพิการ'), 3_000)).toBeLessThan(LINEAR_AT_4X)
  })
})
