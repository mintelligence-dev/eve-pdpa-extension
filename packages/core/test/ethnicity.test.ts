import { describe, expect, it } from 'vitest'
import { ETHNICITY_LEXICON } from '../src/data/ethnicity.js'
import { createSensitiveDetector } from '../src/detectors/sensitive.js'
import { createGuard } from '../src/guard.js'
import { normalise } from '../src/normalise.js'
import { definePolicy } from '../src/policy.js'
import type { AuditRecord, Candidate } from '../src/types.js'
import { LINEAR_AT_4X, slowdownAt4x } from './helpers/grows-linearly.js'

const detector = createSensitiveDetector(ETHNICITY_LEXICON)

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

describe('someone belongs to a people: hidden at the default 0.95', () => {
  table([
    ['แม่ผมเป็นชาวม้งครับ', ['ชาวม้ง:1']],
    ['พนักงานใหม่เป็นชาวกะเหรี่ยง พูดไทยไม่คล่อง', ['ชาวกะเหรี่ยง:1']],
    ['ลูกค้าท่านนี้เป็นคนม้ง', ['คนม้ง:1']],
    ['เพื่อนผมเป็นลาหู่', ['ลาหู่:1']],
    ['แม่ผมเป็นไทใหญ่ครับ', ['ไทใหญ่:1']],
    ['พ่อเป็นคนมอญ', ['คนมอญ:1']],
    ['สามีเป็นมลายูค่ะ', ['มลายู:1']],
    ['ภรรยาผมเป็นคนผิวดำ', ['คนผิวดำ:1']],
    ['ผมเป็นลูกครึ่งครับ', ['ลูกครึ่ง:1']],
    ['ลูกสาวเป็นลูกครึ่งไทย-ญี่ปุ่นค่ะ', ['ลูกครึ่งไทย-ญี่ปุ่น:1']],
    ['The patient is Hispanic', ['Hispanic:1']],
    // Black, White and Asian only right after a state word.
    ['my husband is Black', ['Black:1']],
    ["I'm Asian", ['Asian:1']],
  ])
})

describe('a doubled denial affirms (benchmark, 18 Dec)', () => {
  table([
    ["I won't pretend I'm not Karen", ['Karen:1']],
    ["I wouldn't say my wife isn't Hmong", ['Hmong:1']],
    ["I wouldn't say I'm Hmong, my wife's family is", ['Hmong:0.6/n']],
  ])
})

describe('descent said outright', () => {
  table([
    ['ผมเป็นคนไทยเชื้อสายจีน', ['เชื้อสายจีน:1']],
    ['แม่ผมเชื้อสายจีน', ['เชื้อสายจีน:1']],
    ['She is of Chinese descent', ['Chinese descent:1']],
    ['my son is half Thai', ['half Thai:1']],
  ])
})

describe('a nationality is not section 26 data', () => {
  table([
    ['ลูกค้าคนจีนจองทัวร์ 5 ท่าน', []],
    ['ลูกค้าคนลาวขอแบบฟอร์ม', []],
    ['สัญชาติ: จีน', []],
    ['nationality: Lao', []],
    ['ร้านอาหารจีนแถวนี้', []],
    // Asked where to travel, not where they are from.
    ['จีนครับ', [], 'อยากไปเที่ยวประเทศไหนครับ'],
  ])
})

describe('fields and forms', () => {
  table([
    ['เชื้อชาติ: ไทย สัญชาติ: ไทย', ['ไทย:1']],
    ['ชื่อ: สมชาย เชื้อชาติ: ไทย ศาสนา: พุทธ', ['ไทย:1']],
    ['{"race":"Asian","nationality":"Thai"}', ['Asian:1']],
    ['{"เชื้อชาติ":"จีน"}', ['จีน:1']],
    ['race: Black', ['Black:1']],
    ['ethnicity=Hmong', ['Hmong:1']],
  ])
})

describe('asked, then answered', () => {
  table([
    ['ไทยค่ะ', ['ไทย:1'], 'เชื้อชาติอะไรคะ'],
    ['ม้งค่ะ', ['ม้ง:1'], 'เป็นชนเผ่าอะไรคะ'],
    ['จีนครับ', ['จีน:1'], 'คุณมีเชื้อสายอะไรครับ'],
  ])
})

describe('denied, supposed or asked: reported, never hidden at 0.95', () => {
  table([
    ['ผมไม่ใช่คนม้งครับ', ['คนม้ง:0.6/n']],
    ['ถ้าเป็นชาวเขาสมัครได้ไหม', ['ชาวเขา:0.6/h']],
    ['คุณเป็นคนม้งไหมคะ', ['คนม้ง:0.5']],
  ])
})

describe('not about someone: not hidden', () => {
  table([
    ['ผ้าปักม้งผืนละ 300', []],
    ['ตลาดม้งดอยปุยเปิดกี่โมง', []],
    ['หมู่บ้านกะเหรี่ยงคอยาวเปิดกี่โมง', []],
    ['สอนภาษามอญ', []],
    ['สะพานมอญอยู่ไหน', []],
    ['ร้านกาแฟอาข่าอร่อย', []],
    ['ระบำม้งสวยมาก', []],
    ['ข่าว: ชาวมอแกนกว่า 200 คนได้รับผลกระทบ', []],
    ['ชาวเขามีประชากรกว่า 1 ล้านคน', []],
    ['หมู่บ้านชาวเขาเปิดให้เที่ยว', []],
    ['เชื้อชาติอะไรคะ', []],
    ['black shirt for my wife', []],
    ['white wine for my mom', []],
    ['Asian food near me', []],
    ['เลือกครีมผิวขาว', []],
    ['สุนัขลูกครึ่งชิวาวา', []],
    ['แมวลูกครึ่งเปอร์เซีย', []],
  ])
})

describe('words inside other words', () => {
  table([
    ['หยอกเย้ากันเล่น', []],
    ['เก็บส่วยร้านค้า', []],
    ['ผมชื่อคาเรน', []],
  ])
})

describe('round 1: labels with no colon, answers, guesses, dialect', () => {
  table([
    // An ID card read by OCR: labels with no colon, the nationality left alone.
    ['บัตรประจำตัวประชาชน เชื้อชาติ ไทย สัญชาติ ไทย ศาสนา พุทธ', ['ไทย:1']],
    ['สัญชาติ ไทย, เชื้อชาติ ไทย, ศาสนา พุทธ', ['ไทย:1']],
    ['เชื้อชาติ (ไทย) สัญชาติ (ไทย)', ['ไทย:1']],
    ['เชื้อชาติ:\nไทย', ['ไทย:1']],
    ['เชื้อชาติ (race): ไทย', ['ไทย:1']],
    ['ผมเชื้อชาติไทย', ['เชื้อชาติไทย:1']],
    // A list of kinds of data is no form.
    ['ข้อมูลอ่อนไหว ได้แก่ ข้อมูลสุขภาพ ศาสนา เชื้อชาติ และข้อมูลพันธุกรรม', []],
    // The first word of an answer to two questions.
    ['ไทย พุทธค่ะ', ['ไทย:1'], 'ขอทราบเชื้อชาติและศาสนาค่ะ'],
    // A descent read inside "มีเชื้อสาย".
    ['สามีหนูมีเชื้อสายอินเดียค่ะ', ['เชื้อสายอินเดีย:1']],
    // A guess is supposed; one or the other is asked.
    ['แม่อาจจะเป็นมอญนะครับ ไม่แน่ใจ', ['มอญ:0.6/h']],
    ['ผู้ป่วยเป็นชาวม้งหรือชาวกะเหรี่ยงคะ', ['ชาวม้ง:0.5', 'ชาวกะเหรี่ยง:0.5']],
    // The tribe named after the group is hidden with it.
    ['ลูกค้าท่านนี้เป็นชาวเขาเผ่าม้งค่ะ', ['ชาวเขาเผ่าม้ง:1']],
    ['เมียเป็นชาวไตใหญ่ค่ะ', ['ชาวไตใหญ่:1']],
    ['My wife is Malay', ['Malay:1']],
    ['Malay food near me', []],
  ])
})

describe('round 2: guesses, checks, requests, roles', () => {
  table([
    // A bot checking what it heard asks; a guess is supposed.
    ['สามีคุณเป็นคนมลายูใช่ไหมคะ', ['คนมลายู:0.5']],
    ['I think the guide is Karen', ['Karen:0.6/h']],
    ['สงสัยว่าสามีผมเป็นลูกครึ่งไทย-ญี่ปุ่นนะ', ['ลูกครึ่งไทย-ญี่ปุ่น:0.6/h']],
    // A field that says "not" denies.
    ['เชื้อชาติ: ไม่ใช่ม้ง', ['ไม่ใช่ม้ง:0.6/n']],
    // A request asks as a question does.
    ['081-234-5678 ม้งค่ะ', ['ม้ง:1'], 'ขอเบอร์โทรกับเชื้อชาติด้วยค่ะ'],
    ['แม่ครัวเป็นชาวไทใหญ่ค่ะ', ['ชาวไทใหญ่:1']],
    ['รับข้อมูลแล้วค่ะ เจ้าของบัตรเป็นชาวม้ง', ['ชาวม้ง:1']],
  ])
})

describe('denials and suppositions, read to the end of their clause (benchmark, 17 Dec)', () => {
  table([
    ['ไม่ใช่ว่าผมไม่ใช่ชาวม้งนะครับ', ['ชาวม้ง:1']],
    ['ถ้าเป็นชาวม้งต้องทำยังไงคะ แต่ผมเป็นชาวมอญครับ', ['ชาวม้ง:0.6/h', 'ชาวมอญ:1']],
    ['ผมไม่ใช่ชาวม้ง เป็นชาวกะเหรี่ยงครับ', ['ชาวม้ง:0.6/n', 'ชาวกะเหรี่ยง:1']],
    ['My husband is not Black.', ['Black:0.6/n']],
  ])
})

describe('in a guard', () => {
  const policy = definePolicy({ entitySet: '0.1', entities: {}, onUnmapped: 'redact' })

  it('is read by default, with its own label', () => {
    const guard = createGuard({ policy, onAudit: () => {} })
    expect(guard.processSync('แม่ผมเป็นชาวม้งครับ', { boundary: 'inbound' }).text).toBe(
      'แม่ผมเป็น[เชื้อชาติ]ครับ',
    )
  })

  it('dictionaries: [] turns it off, and the audit says so', () => {
    const events: AuditRecord[] = []
    const guard = createGuard({ policy, dictionaries: [], onAudit: (e) => events.push(e) })
    expect(guard.processSync('แม่ผมเป็นชาวม้งครับ', { boundary: 'inbound' }).text).toBe(
      'แม่ผมเป็นชาวม้งครับ',
    )
    const loaded = events.find((e) => e.type === 'policy.loaded')
    expect(loaded?.type === 'policy.loaded' && loaded.engine.entitiesSupported).not.toContain(
      'ETHNICITY',
    )
  })

  it('a policy rule sets its action', () => {
    const guard = createGuard({
      policy: definePolicy({ entitySet: '0.1', entities: { ETHNICITY: { action: 'flag' } } }),
      onAudit: () => {},
    })
    const r = guard.processSync('แม่เป็นชาวม้งค่ะ', { boundary: 'inbound' })
    expect(r.text).toBe('แม่เป็นชาวม้งค่ะ')
    expect(r.findings.map((f) => f.entity)).toEqual(['ETHNICITY'])
  })

  it('a form line keeps its other fields apart', () => {
    const guard = createGuard({ policy, onAudit: () => {} })
    expect(
      guard.processSync('เชื้อชาติ: ไทย สัญชาติ: ไทย ศาสนา: พุทธ', { boundary: 'inbound' }).text,
    ).toBe('เชื้อชาติ: [เชื้อชาติ] สัญชาติ: ไทย ศาสนา: [ศาสนา]')
  })
})

describe('linear time', () => {
  const repeated = (word: string) => (n: number) =>
    detector.detect(normalise(word.repeat(n)), { sessionId: 's', boundary: 'inbound' })

  it('one people repeated with no space', { timeout: 60_000 }, () => {
    expect(slowdownAt4x(repeated('ชาวม้ง'), 3_000)).toBeLessThan(LINEAR_AT_4X)
    expect(slowdownAt4x(repeated('เชื้อสายจีน'), 2_000)).toBeLessThan(LINEAR_AT_4X)
  })
})
