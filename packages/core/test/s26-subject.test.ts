import { describe, expect, it } from 'vitest'
import { createGuard } from '../src/guard.js'
import { definePolicy } from '../src/policy.js'

// A shop chat names the person by role ("คนรับ") or by name ("สมหญิง"), not
// by a pronoun. Every section 26 type reads the subject the same way
// (demo test report, 22 Dec 2026, issue 7).
const guard = createGuard({
  policy: definePolicy({ entitySet: '0.3', onUnmapped: 'redact', entities: {} }),
  hmacKey: 'k'.repeat(48),
  onAudit: () => {},
})
const text = (t: string): string => guard.processSync(t, { sessionId: 's' }).text

describe('a role or a name as the subject: hidden', () => {
  const cases: [string, string][] = [
    ['คนรับเป็นคนตาบอด', 'คนรับเป็น[ความพิการ]'],
    ['คนรับตาบอด', 'คนรับ[ความพิการ]'],
    ['ผู้รับเป็นเบาหวาน', 'ผู้รับเป็น[ข้อมูลสุขภาพ]'],
    ['คนรับของเป็นมุสลิม', 'คนรับของเป็น[ศาสนา]'],
    ['ผู้สั่งเป็นชาวม้ง', 'ผู้สั่งเป็น[เชื้อชาติ]'],
    ['ผู้รับเคยติดคุกคดียาเสพติด', 'ผู้รับ[ประวัติอาชญากรรม]'],
    ['สมหญิงเป็นคนตาบอด', 'สมหญิงเป็น[ความพิการ]'],
    ['ชาติชายเป็นเบาหวานครับ', 'ชาติชายเป็น[ข้อมูลสุขภาพ]ครับ'],
    ['สมชายเคยติดคุก', 'สมชาย[ประวัติอาชญากรรม]'],
    // ชาว with a group the list holds without it (blind test, 23 Dec).
    ['แพรเป็นชาวไทใหญ่ค่ะ ขอเมนูภาษาไทใหญ่ได้ไหม', 'แพรเป็น[เชื้อชาติ]ค่ะ ขอเมนูภาษาไทใหญ่ได้ไหม'],
    ['แพรเป็นเผ่าไทดำค่ะ', 'แพรเป็น[เชื้อชาติ]ค่ะ'],
    ['คนรับชื่อ สมหญิง รักดี เป็นคนตาบอด ฝากโทรก่อนส่ง', 'คนรับชื่อ [ชื่อ] เป็น[ความพิการ] ฝากโทรก่อนส่ง'],
  ]
  for (const [input, expected] of cases) it(input, () => expect(text(input)).toBe(expected))
})

describe('not a person, or not a name: left alone', () => {
  for (const input of [
    'เรานับถือศาสนาพุทธค่ะ',
    'อาหารเป็นฮาลาล',
    'ร้านนี้เป็นของคนจีน',
    'ปัญหาคอร์รัปชันเป็นมะเร็งของสังคม',
    'หนังเรื่องนี้เป็นเรื่องคนตาบอด',
    'ข้าวกล้องเป็นอาหารสำหรับคนเป็นเบาหวาน',
  ])
    it(input, () => expect(text(input)).toBe(input))
})

// Blind test, 23 Dec: a name that holds a known word, and "นับถือ" read with the term.
describe('a bare first name, read from the text', () => {
  it('มาลี, นิด, after a polite ending', () => {
    expect(text('มาลีเป็นมะเร็งเต้านมค่ะ')).toBe('มาลีเป็น[ข้อมูลสุขภาพ]ค่ะ')
    expect(text('นิดนับถือศาสนาคริสต์ค่ะ')).toBe('นิดนับถือ[ศาสนา]ค่ะ')
    expect(text('ขอบคุณค่ะ มาลีเป็นเบาหวานค่ะ')).toBe('ขอบคุณค่ะ มาลีเป็น[ข้อมูลสุขภาพ]ค่ะ')
  })

  it('not the shop, everyone, or most people', () => {
    for (const t of [
      'เรานับถือศาสนาพุทธค่ะ',
      'ทุกคนนับถือศาสนาพุทธ',
      'ร้านนับถือศาสนาพุทธ',
      'ส่วนใหญ่นับถือศาสนาพุทธ',
    ])
      expect(text(t)).toBe(t)
  })
})

describe('a clause before เป็น is no name', () => {
  it('หวานจนจะเป็นเบาหวาน', () => {
    const t = 'หวานจนจะเป็นเบาหวานแล้วนะ ใครซื้อขนมมาฝากกันบ่อยๆ เนี่ย'
    expect(text(t)).toBe(t)
  })
})

// Blind test, 23 Dec, round 2.
describe('a two-letter nickname, a name that holds จน, and a name after ค่ะ', () => {
  it('reads them', () => {
    expect(text('ฝนนับถือศาสนาอิสลามค่ะ ขอเค้กฮาลาลปอนด์นึง')).toBe('ฝนนับถือ[ศาสนา]ค่ะ ขอเค้กฮาลาลปอนด์นึง')
    expect(text('สั่งของขวัญปีใหม่ค่ะ เจนเป็นโรคหอบหืด อย่าใส่ดอกไม้จริงนะคะ')).toBe(
      'สั่งของขวัญปีใหม่ค่ะ เจนเป็น[ข้อมูลสุขภาพ] อย่าใส่ดอกไม้จริงนะคะ',
    )
    expect(text('นี่เป็นเบาหวาน')).toBe('นี่เป็นเบาหวาน')
  })

  it('"…อยู่ใช่ไหมคะ" going out is hidden: it may repeat what it was told', () => {
    const out = (t: string) => guard.processSync(t, { sessionId: 's', boundary: 'outbound' }).text
    expect(out('ผู้รับตั้งครรภ์อยู่ใช่ไหมคะ')).toBe('ผู้รับ[ข้อมูลสุขภาพ]อยู่ใช่ไหมคะ')
  })
})

describe('round 3: what "confirm" covers going out', () => {
  const out = (t: string) => guard.processSync(t, { sessionId: 's', boundary: 'outbound' }).text
  it('confirming the data, before or after the question, repeats it', () => {
    expect(out('คุณลูกค้าเป็นเบาหวานใช่ไหมคะ ขอยืนยันข้อมูลก่อนจัดส่งนะคะ')).toBe(
      'คุณลูกค้าเป็น[ข้อมูลสุขภาพ]ใช่ไหมคะ ขอยืนยันข้อมูลก่อนจัดส่งนะคะ',
    )
    expect(out('confirm นะคะ คุณลูกค้าเป็นโรคหัวใจใช่ไหมคะ')).toBe(
      'confirm นะคะ คุณลูกค้าเป็น[ข้อมูลสุขภาพ]ใช่ไหมคะ',
    )
  })
  it('a question after confirming an order is hidden as well', () => {
    expect(out('ยืนยันออเดอร์แล้วค่ะ ว่าแต่คุณลูกค้าเป็นเบาหวานใช่ไหมคะ')).toBe(
      'ยืนยันออเดอร์แล้วค่ะ ว่าแต่คุณลูกค้าเป็น[ข้อมูลสุขภาพ]ใช่ไหมคะ',
    )
  })
})

describe('pretending is not a name stating it', () => {
  it('"อย่าทำเป็น…" and "แกล้งเป็น…" stay as written', () => {
    for (const t of ['อย่าทำเป็นหูหนวก', 'แกล้งเป็นหูหนวก', 'ทำเป็นตาบอดไปซะ', 'ทำไมเป็นเบาหวาน'])
      expect(text(t)).toBe(t)
  })
  it('a name still is', () => {
    expect(text('มาลีเป็นหูหนวก')).toBe('มาลีเป็น[ความพิการ]')
  })
})
