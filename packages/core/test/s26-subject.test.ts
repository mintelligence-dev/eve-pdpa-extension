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
