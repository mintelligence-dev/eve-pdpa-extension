// What the demo needs on top of @mintelligence/eve-pdpa-core: labels for each data
// type, the guard set-up every step uses, and a way to line the guard's output
// up with the original text so each replacement can be marked.
import {
  type AuditFinding,
  type AuditRecord,
  type Candidate,
  createGuard,
  definePolicy,
  type EntityRule,
  type EntityType,
  type GuardOptions,
  type ProcessResult,
} from '@mintelligence/eve-pdpa-core'
import type { Lang, Tx } from './i18n'

export * as P from '@mintelligence/eve-pdpa-core'

/** For hash: a sample key, public on purpose. Never use it outside the demo. */
export const DEMO_KEY = 'a3f1c9e07b2d4f6a8c1e3b5d7f9a0c2e4b6d8f1a3c5e7b9d0f2a4c6e8b1d3f5a'

/** The threshold a policy uses unless it sets minConfidence. */
export const DEFAULT_THRESHOLD = 0.95

type Tone =
  | 'id'
  | 'phone'
  | 'email'
  | 'bank'
  | 'card'
  | 'line'
  | 'plate'
  | 'dob'
  | 'passport'
  | 'kept'

export const ENTITY: Record<string, { label: Tx; tone: Tone }> = {
  TH_NATIONAL_ID: { label: { en: 'National ID', th: 'เลขบัตรประชาชน' }, tone: 'id' },
  PHONE: { label: { en: 'Phone', th: 'เบอร์โทร' }, tone: 'phone' },
  EMAIL: { label: { en: 'Email', th: 'อีเมล' }, tone: 'email' },
  BANK_ACCOUNT: { label: { en: 'Bank account', th: 'เลขบัญชี' }, tone: 'bank' },
  CREDIT_CARD: { label: { en: 'Credit card', th: 'บัตรเครดิต' }, tone: 'card' },
  LINE_USER_ID: { label: { en: 'LINE ID', th: 'LINE ID' }, tone: 'line' },
  LICENSE_PLATE: { label: { en: 'Licence plate', th: 'ทะเบียนรถ' }, tone: 'plate' },
  DATE_OF_BIRTH: { label: { en: 'Date of birth', th: 'วันเกิด' }, tone: 'dob' },
  PASSPORT: { label: { en: 'Passport', th: 'พาสปอร์ต' }, tone: 'passport' },
}

/** A type this page does not know yet still renders, under its own name. */
export const ent = (entity: string) =>
  ENTITY[entity] ?? { label: { en: entity, th: entity }, tone: 'kept' as Tone }

export type Rules = Partial<Record<EntityType, EntityRule>>

/** A guard with these rules, everything else redacted, and its audit events kept in order. */
export function guardWith(entities: Rules, extra?: Partial<GuardOptions>) {
  const events: AuditRecord[] = []
  const guard = createGuard({
    policy: definePolicy({ entitySet: '0.2', onUnmapped: 'redact', entities }),
    onAudit: (e) => {
      events.push(e)
    },
    ...extra,
  })
  return { guard, events }
}

export type Part = { same: string } | { rep: string; finding: AuditFinding; was: string }

/**
 * Splits the guard's output back into unchanged and replaced stretches, using
 * the findings' offsets into the original. Returns null if it cannot line them
 * up; the caller then shows the text unmarked.
 */
export function splitOutput(
  original: string,
  out: string,
  findings: readonly AuditFinding[],
): Part[] | null {
  const fs = [...findings].sort((a, b) => a.start - b.start)
  const parts: Part[] = []
  let pos = 0
  let prev = 0
  for (let i = 0; i < fs.length; i++) {
    const f = fs[i] as AuditFinding
    const same = original.slice(prev, f.start)
    if (out.slice(pos, pos + same.length) !== same) return null
    if (same) parts.push({ same })
    pos += same.length
    const next = fs[i + 1]
    const nextStart = next ? next.start : original.length
    const after = original.slice(f.end, nextStart)
    let end: number
    if (i === fs.length - 1) end = out.length - after.length
    else if (after === '') end = pos
    else end = out.indexOf(after, pos)
    if (end < pos) return null
    parts.push({ rep: out.slice(pos, end), finding: f, was: original.slice(f.start, f.end) })
    pos = end
    prev = f.end
  }
  const tail = original.slice(prev)
  if (out.slice(pos) !== tail) return null
  if (tail) parts.push({ same: tail })
  return parts
}

/**
 * Why a detector reported what it did. Mirrors the confidence constants in
 * packages/core/src/detectors/*.ts — each confidence value has one cause.
 */
export function why(c: Candidate, value: string, lang: Lang): string {
  const digits = value.replace(/\D/g, '')
  const acts = c.confidence >= DEFAULT_THRESHOLD
  const say = (x: Tx) => x[lang]
  switch (c.detector) {
    case 'th-national-id':
      return acts
        ? say({
            en: '13 digits, and the last one matches the mod-11 check',
            th: 'เลข 13 หลัก และหลักสุดท้ายคำนวณ mod-11 ได้ตรง',
          })
        : say({
            en: '13 digits as well, but the last one fails the mod-11 check, so it is not a real ID number',
            th: 'เลข 13 หลักเหมือนกัน แต่หลักสุดท้ายคำนวณ mod-11 ไม่ตรง จึงไม่ใช่เลขบัตรจริง',
          })
    case 'credit-card':
      return acts
        ? say({
            en: 'Passes the Luhn check and starts like a known issuer, e.g. 4 = Visa, 5 = Mastercard',
            th: 'ผ่านสูตร Luhn และเลขขึ้นต้นตรงกับผู้ออกบัตรที่รู้จัก เช่น 4 = Visa, 5 = Mastercard',
          })
        : say({
            en: 'Passes the Luhn check, but starts like no known issuer; it may pass by chance',
            th: 'ผ่านสูตร Luhn แต่เลขขึ้นต้นไม่ตรงกับผู้ออกบัตรรายไหนเลย อาจผ่านโดยบังเอิญ',
          })
    case 'email':
      return say({ en: 'Shaped like name@domain.tld', th: 'มีรูปแบบ ชื่อ@โดเมน.นามสกุล' })
    case 'line-user-id':
      return say({
        en: 'U followed by 32 characters 0–9 a–f: the shape of a LINE userId',
        th: 'ขึ้นต้นด้วย U ตามด้วยอักษร 0–9 a–f 32 ตัว ซึ่งเป็นรูปแบบ userId ของ LINE',
      })
    case 'phone':
      if (c.confidence >= 0.99)
        return say({
          en: 'A Thai number, with a word such as เบอร์ (number) / โทร (call) / มือถือ (mobile) close by',
          th: 'รูปแบบเบอร์ไทย และมีคำอย่าง เบอร์ / โทร / มือถือ อยู่ใกล้ ๆ',
        })
      if (c.confidence >= 0.97)
        return say({
          en: 'A mobile number: 0 then 6 / 8 / 9, 10 digits in all',
          th: 'รูปแบบเบอร์มือถือ: 0 ตามด้วย 6 / 8 / 9 รวม 10 หลัก',
        })
      return say({
        en: 'A landline: 0 then area code 2–7, 9 digits in all',
        th: 'รูปแบบเบอร์บ้าน: 0 ตามด้วยรหัสพื้นที่ 2–7 รวม 9 หลัก',
      })
    case 'bank-account':
      return /^0[689]\d{8}$/.test(digits)
        ? say({
            en: 'Looks like a mobile number, but บัญชี (account) is close by, so the phone detector steps back',
            th: 'หน้าตาเหมือนเบอร์มือถือ แต่มีคำว่า บัญชี อยู่ใกล้ ๆ ตัวตรวจเบอร์จึงถอยให้',
          })
        : say({
            en: 'Digits grouped like an account number, with บัญชี (account) / โอน (transfer) or a bank name close by',
            th: 'เป็นชุดตัวเลขแบบเลขบัญชี และมีคำว่า บัญชี / โอน หรือชื่อธนาคารอยู่ใกล้ ๆ',
          })
    case 'license-plate':
      return acts
        ? say({
            en: 'Shaped like a plate (letters, then digits), with ทะเบียน (plate) or a province name close by',
            th: 'รูปแบบทะเบียนรถ (ตัวอักษร ตามด้วยตัวเลข) และมีคำว่า ทะเบียน หรือชื่อจังหวัดอยู่ใกล้ ๆ',
          })
        : say({
            en: 'Shaped like a plate, but with no clear enough hint',
            th: 'รูปแบบเหมือนทะเบียนรถ แต่ไม่มีคำบอกใบ้ที่ชัดพอ',
          })
    case 'date-of-birth':
      return acts
        ? say({
            en: 'A real date, next to วันเกิด / เกิด (born) / DOB',
            th: 'เป็นวันที่จริง และมีคำว่า วันเกิด / เกิด / DOB ติดอยู่',
          })
        : say({
            en: 'A date, but nothing says it is a birthday',
            th: 'เป็นวันที่ แต่ไม่มีคำบอกว่าเป็นวันเกิด',
          })
    case 'passport':
      return acts
        ? say({
            en: 'Shaped like a passport number, with พาสปอร์ต / หนังสือเดินทาง / passport close by',
            th: 'รูปแบบเลขพาสปอร์ต และมีคำว่า พาสปอร์ต / หนังสือเดินทาง / passport อยู่ใกล้ ๆ',
          })
        : say({
            en: 'Shaped like a Thai passport (2 letters + 7 digits), but with no hint',
            th: 'รูปแบบเหมือนพาสปอร์ตไทย (อักษร 2 ตัว + เลข 7 หลัก) แต่ไม่มีคำบอกใบ้',
          })
    default:
      return ''
  }
}

export type { AuditFinding, AuditRecord, Candidate, ProcessResult }
