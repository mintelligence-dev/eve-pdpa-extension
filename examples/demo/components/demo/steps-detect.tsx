'use client'

import * as React from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { type Tx, useLang, useT } from '@/lib/i18n'
import { DEFAULT_THRESHOLD, DEMO_KEY, ent, guardWith, P, type Rules, why } from '@/lib/pdpa'
import {
  AiView,
  ErrorBox,
  Fn,
  Hint,
  Marked,
  MessageInput,
  Panel,
  type Preset,
  Stage,
  Step,
} from './parts'

const engine = P.createEngine(P.BUILTIN_DETECTORS)

const FROM_CUSTOMER: Tx = { en: 'Message from the customer', th: 'ข้อความจากลูกค้า' }

// ===================================================================== 1 · overview
export function StepOverview() {
  const t = useT()
  const [text, setText] = React.useState('เลขบัตร ๓-๑๐๐๕-๐๐๑๒๓-๔๕-๘ เบอร์ ๐๙๑-๘๘๘-​๗๗๗๗ ค่ะ')
  const { guard } = React.useMemo(
    () =>
      guardWith({ TH_NATIONAL_ID: { action: 'redact' }, PHONE: { action: 'mask', keep: 'last4' } }),
    [],
  )
  const norm = P.normalise(text)
  const det = engine.runSync(norm, { sessionId: 'demo', boundary: 'inbound' })
  const r = guard.processSync(text)
  const dropped = norm.original.length - norm.text.length
  const fixes: string[] = []
  if (dropped > 0)
    fixes.push(
      t({
        en: `Removed ${dropped} invisible character${dropped === 1 ? '' : 's'}`,
        th: `ลบอักขระที่มองไม่เห็น ${dropped} ตัว`,
      }),
    )
  if (/[๐-๙０-９]/.test(text))
    fixes.push(
      t({
        en: 'Turned Thai and full-width digits into plain digits',
        th: 'เปลี่ยนเลขไทยและเลขตัวกว้างเป็นเลขปกติ',
      }),
    )

  const insertInvisible = () => {
    const ta = document.getElementById('s1-input') as HTMLTextAreaElement | null
    const at = ta?.selectionStart ?? text.length
    setText(`${text.slice(0, at)}​${text.slice(at)}`)
  }

  return (
    <Step
      eyebrow={t({ en: 'Overview', th: 'ภาพรวม' })}
      title={t({
        en: 'Every message takes 3 steps before it reaches the AI',
        th: 'ก่อนถึง AI ทุกข้อความผ่าน 3 ขั้น',
      })}
      lede={t({
        en: 'Clean up → find personal data → cover it by the shop’s policy · Try typing Thai digits, or slip an invisible character into the middle of the number',
        th: 'ทำความสะอาด → หาข้อมูลส่วนบุคคล → ปิดตามกติกาของร้าน · ลองพิมพ์เลขไทย หรือแทรกอักขระที่มองไม่เห็นเข้าไปกลางเบอร์',
      })}
      foot={t({
        en: 'Removing invisible characters shifts every position after them, so the guard maps positions back to the original text before covering anything. Everything that is not personal data stays exactly as the customer typed it.',
        th: 'พอลบอักขระที่มองไม่เห็นออก ตำแหน่งตัวอักษรจะเลื่อน guard จึงคำนวณตำแหน่งกลับไปที่ข้อความต้นฉบับก่อนปิด ส่วนที่ไม่ใช่ข้อมูลส่วนบุคคลจึงเหมือนที่ลูกค้าพิมพ์ทุกตัวอักษร',
      })}
      left={
        <>
          <MessageInput
            id="s1-input"
            label={t(FROM_CUSTOMER)}
            value={text}
            onChange={setText}
            presets={[
              {
                label: { en: 'Thai digits + invisible', th: 'เลขไทย + อักขระล่องหน' },
                text: 'เลขบัตร ๓-๑๐๐๕-๐๐๑๒๓-๔๕-๘ เบอร์ ๐๙๑-๘๘๘-​๗๗๗๗ ค่ะ',
              },
              {
                label: { en: 'Full-width digits', th: 'เลขตัวกว้าง' },
                text: 'เบอร์ ０９１８８８７７７７ ค่ะ',
              },
              {
                label: { en: 'Plain digits', th: 'เลขปกติ' },
                text: 'เลขบัตร 3-1005-00123-45-8 เบอร์ 091-888-7777',
              },
              {
                label: { en: 'Plate + birthday', th: 'ทะเบียนรถ + วันเกิด' },
                text: 'ทะเบียนรถ กข 1234 กรุงเทพมหานคร วันเกิด 12 พ.ค. 2530 ค่ะ',
              },
            ]}
          >
            <div>
              <Button type="button" size="sm" variant="outline" onClick={insertInvisible}>
                {t({
                  en: 'Insert an invisible character at the cursor',
                  th: 'แทรกอักขระที่มองไม่เห็นตรงเคอร์เซอร์',
                })}
              </Button>
            </div>
          </MessageInput>
          <Panel title={t({ en: 'The policy on this page', th: 'กติกาที่ใช้ในหน้านี้' })}>
            <Table>
              <TableBody>
                {(
                  [
                    [
                      { en: 'National ID', th: 'เลขบัตรประชาชน' },
                      { en: 'Removed', th: 'ลบออก' },
                      'redact',
                    ],
                    [
                      { en: 'Phone', th: 'เบอร์โทร' },
                      { en: 'Last 4 digits kept', th: 'เหลือ 4 ตัวท้าย' },
                      'mask · keep: last4',
                    ],
                    [
                      { en: 'Anything else', th: 'ประเภทอื่น' },
                      { en: 'Removed', th: 'ลบออก' },
                      'onUnmapped: redact',
                    ],
                  ] as [Tx, Tx, string][]
                ).map(([whoTx, whatTx, code]) => {
                  const who = t(whoTx)
                  const what = t(whatTx)
                  return (
                    <TableRow key={who}>
                      <TableCell>{who}</TableCell>
                      <TableCell className="font-semibold">{what}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {code}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </Panel>
        </>
      }
      right={
        <>
          <Stage n="·" title={t({ en: 'What the customer typed', th: 'ข้อความที่ลูกค้าพิมพ์' })}>
            <Marked text={text} />
          </Stage>
          <Stage
            n="1"
            title={
              <>
                {t({ en: 'Clean up', th: 'ทำความสะอาด' })} <Fn>normalise()</Fn>
              </>
            }
          >
            <Marked text={norm.text} />
            <Hint>
              {fixes.length ? fixes.join(' · ') : t({ en: 'Nothing to fix', th: 'ไม่มีอะไรต้องแก้' })}
            </Hint>
          </Stage>
          <Stage
            n="2"
            title={
              <>
                {t({ en: 'Find personal data', th: 'หาข้อมูลส่วนบุคคล' })} <Fn>engine.runSync()</Fn>
              </>
            }
          >
            <Marked
              text={norm.text}
              marks={det.candidates.map((c) => ({
                start: c.start,
                end: c.end,
                tone: ent(c.entity).tone,
                tag: `${t(ent(c.entity).label)} · ${c.confidence}`,
              }))}
            />
            <Hint>
              {det.candidates.length === 0
                ? t({ en: 'No personal data found', th: 'ไม่เจอข้อมูลส่วนบุคคล' })
                : t({
                    en: `Found ${det.candidates.length} · the number after each type is the confidence (0–1); the guard acts at ${DEFAULT_THRESHOLD}`,
                    th: `เจอ ${det.candidates.length} รายการ · ตัวเลขหลังชื่อประเภทคือความมั่นใจ (0–1) ลงมือเมื่อถึง ${DEFAULT_THRESHOLD}`,
                  })}
            </Hint>
          </Stage>
          <Stage
            n="3"
            title={
              <>
                {t({ en: 'Cover by policy · what the AI sees', th: 'ปิดตามกติกา · สิ่งที่ AI ได้เห็น' })}{' '}
                <Fn>guard.processSync()</Fn>
              </>
            }
          >
            <AiView original={text} result={r} />
          </Stage>
        </>
      }
    />
  )
}

// ===================================================================== 2 · detectors
const DETECT_PRESETS: Preset[] = [
  {
    label: { en: 'National ID', th: 'บัตรประชาชน' },
    text: 'เลขบัตรประชาชน 3-1005-00123-45-8',
    note: { en: 'Check digit right · confidence 0.99', th: 'หลักตรวจถูก · มั่นใจ 0.99' },
  },
  {
    label: { en: 'Wrong check digit', th: 'หลักตรวจผิด' },
    text: 'เลขบัตรประชาชน 3-1005-00123-45-1',
    note: { en: 'Same shape, wrong check digit · 0.2', th: 'รูปแบบเหมือน แต่หลักตรวจผิด · 0.2' },
  },
  {
    label: { en: 'Visa card', th: 'บัตร Visa' },
    text: 'บัตร 4111 1111 1111 1111',
    note: { en: 'Luhn passes · known issuer · 0.98', th: 'Luhn ผ่าน · ผู้ออกบัตรรู้จัก · 0.98' },
  },
  {
    label: { en: 'Unknown issuer', th: 'ผู้ออกบัตรไม่รู้จัก' },
    text: 'เลขอ้างอิง 9999 9999 9999 9995',
    note: { en: 'Luhn passes by chance · 0.6', th: 'Luhn ผ่านโดยบังเอิญ · 0.6' },
  },
  { label: { en: 'Email', th: 'อีเมล' }, text: 'ส่งใบเสร็จมาที่ somchai@example.com ด้วยค่ะ' },
  {
    label: { en: 'LINE user', th: 'LINE user' },
    text: 'ลูกค้า U0123456789abcdef0123456789abcdef ค่ะ',
  },
  {
    label: { en: 'LINE group', th: 'LINE group' },
    text: 'กลุ่ม C0123456789abcdef0123456789abcdef',
    note: { en: 'Names a room, not a person · not caught', th: 'ระบุห้อง ไม่ใช่คน · ไม่จับ' },
    whyNot: {
      en: 'Starting with C makes it a group chat id. It does not identify a person, so it is not personal data.',
      th: 'ขึ้นต้นด้วย C คือรหัสกลุ่มแชท ไม่ได้ระบุตัวคน จึงไม่ใช่ข้อมูลส่วนบุคคล',
    },
  },
  { label: { en: '+66 number', th: 'เบอร์ +66' }, text: 'โทรหาผมที่ +66 91 888 7777 ครับ' },
  { label: { en: 'Bank account', th: 'เลขบัญชี' }, text: 'โอนมาที่ กสิกร 123-4-56789-0 นะครับ' },
  {
    label: { en: 'Same digits, under “account”', th: 'เลขเดียวกัน ใต้คำว่าบัญชี' },
    text: 'เลขบัญชี 0812345678',
    note: { en: 'Phone steps back, bank account takes it', th: 'เบอร์โทรถอนตัว ให้เลขบัญชีจับแทน' },
  },
  { label: { en: 'Licence plate', th: 'ทะเบียนรถ' }, text: 'ทะเบียนรถ กข 1234 กรุงเทพมหานคร' },
  { label: { en: 'Date of birth', th: 'วันเกิด' }, text: 'วันเกิด 12 พ.ค. 2530 ค่ะ' },
  { label: { en: 'Passport', th: 'พาสปอร์ต' }, text: 'เลขพาสปอร์ต AA1234567' },
  {
    label: { en: 'Passport, no hint', th: 'พาสปอร์ตไม่มีคำบอก' },
    text: 'AA1234567',
    note: { en: 'Confidence 0.6 · below the threshold', th: 'มั่นใจ 0.6 · ไม่ถึงเกณฑ์' },
  },
  {
    label: { en: 'Order number', th: 'เลขออเดอร์' },
    text: 'เลขที่ออเดอร์ 8829301847 ราคา 250 บาท',
    note: { en: 'No “account” nearby · not caught', th: 'ไม่มีคำว่าบัญชี · ไม่จับ' },
    whyNot: {
      en: 'It does not start with 0, so it is not a phone number; and there is no บัญชี (account) or bank name nearby, so it is not an account number.',
      th: 'ไม่ขึ้นต้นด้วย 0 จึงไม่ใช่เบอร์ และไม่มีคำว่า บัญชี หรือชื่อธนาคาร จึงไม่ใช่เลขบัญชี',
    },
  },
]

export function StepDetect() {
  const t = useT()
  const lang = useLang()
  const [text, setText] = React.useState('เลขบัตร 3-1005-00123-45-8 บัตร 4111 1111 1111 1111')
  const norm = P.normalise(text)
  const det = engine.runSync(norm, { sessionId: 'demo', boundary: 'inbound' })
  const preset = DETECT_PRESETS.find((p) => p.text === text)
  return (
    <Step
      eyebrow={t({ en: '9 detectors', th: 'ตัวตรวจ 9 ประเภท' })}
      title={t({
        en: 'What the detectors see, and how sure they are',
        th: 'ตัวตรวจเห็นอะไร และมั่นใจแค่ไหน',
      })}
      lede={t({
        en: `Everything the detectors find, including what falls below the ${DEFAULT_THRESHOLD} threshold, which the guard leaves alone`,
        th: `แสดงทุกอย่างที่ตัวตรวจเจอ รวมถึงรายการที่มั่นใจไม่ถึงเกณฑ์ ${DEFAULT_THRESHOLD} ซึ่ง guard จะปล่อยไว้`,
      })}
      foot={t({
        en: 'National ID and credit card numbers are confirmed by their check digits (mod-11 · Luhn) · email and LINE ID by their shape · phone and bank account numbers have no check digit, so the words around them count · licence plate, date of birth and passport need a hint word such as ทะเบียน (plate), วันเกิด (birthday) or พาสปอร์ต (passport) before the guard acts',
        th: 'เลขบัตรประชาชนกับบัตรเครดิตยืนยันด้วยหลักตรวจ (mod-11 · Luhn) · อีเมลกับ LINE ID ดูจากรูปแบบ · เบอร์โทรกับเลขบัญชีไม่มีหลักตรวจ จึงอ่านคำรอบข้างประกอบ · ทะเบียนรถ วันเกิด และพาสปอร์ต ต้องมีคำบอกใบ้ เช่น ทะเบียน วันเกิด พาสปอร์ต จึงจะลงมือ',
      })}
      left={
        <>
          <MessageInput
            id="s2-input"
            label={t({
              en: 'Message · pick an example below, or type your own',
              th: 'ข้อความ · กดตัวอย่างด้านล่าง หรือพิมพ์เอง',
            })}
            value={text}
            onChange={setText}
            presets={DETECT_PRESETS}
          />
          <Hint>
            {t({
              en: 'Hover over an example to see what it should give',
              th: 'ชี้ที่ปุ่มตัวอย่างค้างไว้เพื่อดูว่าควรได้ผลอะไร',
            })}
          </Hint>
        </>
      }
      right={
        <>
          <Panel title={t({ en: 'Message', th: 'ข้อความ' })}>
            <Marked
              text={norm.text}
              marks={det.candidates.map((c) => ({
                start: c.start,
                end: c.end,
                tone: ent(c.entity).tone,
                tag: t(ent(c.entity).label),
              }))}
            />
          </Panel>
          <Panel
            title={t({
              en: 'What the detectors found · before the policy',
              th: 'สิ่งที่ตัวตรวจเจอ · ก่อนดูกติกา',
            })}
          >
            {det.candidates.length === 0 ? (
              <>
                <Hint>
                  {t({
                    en: 'Nothing found · this message goes through unchanged',
                    th: 'ไม่เจออะไร · ข้อความนี้ผ่านไปโดยไม่แก้',
                  })}
                </Hint>
                {preset?.whyNot ? (
                  <p className="text-sm">
                    {t({ en: 'Why not: ', th: 'ทำไมไม่จับ: ' })}
                    {t(preset.whyNot)}
                  </p>
                ) : null}
              </>
            ) : null}
            {det.candidates.map((c, i) => {
              const meta = ent(c.entity)
              const value = norm.text.slice(c.start, c.end)
              const acts = c.confidence >= DEFAULT_THRESHOLD
              return (
                <div
                  key={`${c.start}-${i}`}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 border-b py-3 last:border-b-0"
                >
                  <mark className={`hl e-${meta.tone}`}>{t(meta.label)}</mark>
                  <span className="truncate font-mono text-sm">{value}</span>
                  <Badge variant={acts ? 'success' : 'secondary'}>
                    {acts
                      ? t({ en: 'Covered', th: 'ปิด' })
                      : t({ en: 'Below threshold, left alone', th: 'ไม่ถึงเกณฑ์ ปล่อยไว้' })}
                  </Badge>
                  <p className="col-span-2 col-start-2 text-sm">
                    {acts
                      ? t({ en: 'Because: ', th: 'เพราะ ' })
                      : t({ en: 'Found, but not sure: ', th: 'เจอแต่ไม่มั่นใจ: ' })}
                    {why(c, value, lang)}
                  </p>
                  <div className="col-span-2 col-start-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                    <span className="tabular-nums">
                      {t({ en: 'Confidence', th: 'ความมั่นใจ' })} {c.confidence.toFixed(2)}
                    </span>
                    <div className="relative w-36">
                      <Progress
                        value={Math.round(c.confidence * 100)}
                        tone={acts ? 'brand' : 'warning'}
                        size="sm"
                        aria-label={t({
                          en: `Confidence ${c.confidence}, threshold ${DEFAULT_THRESHOLD}`,
                          th: `ความมั่นใจ ${c.confidence} จากเกณฑ์ ${DEFAULT_THRESHOLD}`,
                        })}
                      />
                      <span
                        className="absolute -top-1 -bottom-1 w-0.5 bg-foreground"
                        style={{ left: `${DEFAULT_THRESHOLD * 100}%` }}
                        aria-hidden
                      />
                    </div>
                    <span>
                      {t({ en: 'Detector', th: 'ตัวตรวจ' })} {c.detector}
                    </span>
                  </div>
                </div>
              )
            })}
          </Panel>
        </>
      }
    />
  )
}

// ===================================================================== 3 · six actions
const ACTIONS: readonly {
  a: 'redact' | 'mask' | 'tokenise' | 'hash' | 'flag' | 'block'
  when: Tx
}[] = [
  {
    a: 'redact',
    when: {
      en: 'Removes the value and puts the type name in its place · nothing of the value is left',
      th: 'ลบค่าออก ใส่ชื่อประเภทแทน · ไม่เหลือส่วนไหนของค่าเดิม',
    },
  },
  {
    a: 'mask',
    when: {
      en: 'Turns digits into x but keeps dashes and spaces · keep: last4 leaves the last 4',
      th: 'เปลี่ยนตัวเลขเป็น x แต่คงขีดและเว้นวรรค · ใส่ keep: last4 จะเหลือ 4 ตัวท้าย',
    },
  },
  {
    a: 'tokenise',
    when: {
      en: 'A random code instead; the real value stays on the server · the same value in the same chat gets the same code · an allowed tool can swap it back for a limited time',
      th: 'แทนด้วยรหัสสุ่ม ค่าจริงเก็บไว้ฝั่ง server · ค่าเดิมในห้องแชทเดิมได้รหัสเดิม · tool ที่ได้รับอนุญาตแลกคืนได้ภายในเวลาที่กำหนด',
    },
  },
  {
    a: 'hash',
    when: {
      en: 'A fingerprint of the value (HMAC) · the same value always gives the same result, however it is typed · cannot be reversed without the key',
      th: 'แทนด้วยลายนิ้วมือของค่า (HMAC) · ค่าเดียวกันได้ผลเดียวกันเสมอ แม้พิมพ์ต่างรูปแบบ · ถ้าไม่มี key ย้อนกลับไม่ได้',
    },
  },
  {
    a: 'flag',
    when: {
      en: 'Leaves the message as it is · but records what was found, and where',
      th: 'ไม่แก้ข้อความ ส่งต่อตามเดิม · แต่บันทึกว่าเจออะไร ตรงไหน',
    },
  },
  {
    a: 'block',
    when: {
      en: 'Does not send the message at all and returns empty text · blockedBy says which type was found',
      th: 'ไม่ส่งข้อความนี้เลย คืนข้อความว่าง · บอกใน blockedBy ว่าเจอประเภทไหน',
    },
  },
]

export function StepActions() {
  const t = useT()
  const [text, setText] = React.useState('ขอเปลี่ยนเบอร์เป็น 091-888-7777 ค่ะ')
  const [keep, setKeep] = React.useState(true)
  return (
    <Step
      eyebrow={t({ en: '6 actions', th: 'วิธีปิด 6 แบบ' })}
      title={t({ en: 'One message, six ways to cover it', th: 'ข้อความเดียวกัน ปิดได้ 6 แบบ' })}
      lede={t({
        en: 'Only the phone number’s action changes · every other type is removed by default',
        th: 'เปลี่ยนแค่วิธีปิดเบอร์โทร (action) · ข้อมูลประเภทอื่นถูกลบออกตามค่าเริ่มต้น',
      })}
      foot={t({
        en: 'Tokens and hashes are letters only, with no digits, so passing them through the guard again catches nothing · block returns empty text, so even if the app forgets to check the result, nothing gets out',
        th: 'token และ hash เป็นตัวอักษรล้วน ไม่มีตัวเลข ส่งผ่าน guard ซ้ำก็ไม่ถูกจับอีก · block คืนข้อความว่าง ถึงแอปจะลืมเช็คผล ก็ไม่มีอะไรหลุดออกไป',
      })}
      left={
        <MessageInput
          id="s3-input"
          label={t(FROM_CUSTOMER)}
          value={text}
          onChange={setText}
          presets={[
            {
              label: { en: 'Phone only', th: 'เบอร์อย่างเดียว' },
              text: 'ขอเปลี่ยนเบอร์เป็น 091-888-7777 ค่ะ',
            },
            {
              label: { en: 'Phone in Thai digits', th: 'เบอร์เลขไทย' },
              text: 'ขอเปลี่ยนเบอร์เป็น ๐๙๑-๘๘๘-๗๗๗๗ ค่ะ',
            },
            {
              label: { en: 'Phone + email', th: 'เบอร์ + อีเมล' },
              text: 'เบอร์ 091-888-7777 อีเมล somchai@example.com',
            },
          ]}
        >
          <div className="flex items-center gap-2">
            <Switch id="s3-keep" checked={keep} onCheckedChange={setKeep} />
            <Label htmlFor="s3-keep" className="font-normal">
              {t({
                en: 'mask keeps the last 4 (keep: last4)',
                th: 'mask เหลือ 4 ตัวท้าย (keep: last4)',
              })}
            </Label>
          </div>
        </MessageInput>
      }
      right={
        <Panel>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t({ en: 'Action', th: 'วิธี' })}</TableHead>
                <TableHead>{t({ en: 'The AI sees', th: 'AI เห็น' })}</TableHead>
                <TableHead>{t({ en: 'Result', th: 'ผล' })}</TableHead>
                <TableHead className="hidden xl:table-cell">
                  {t({ en: 'How it works', th: 'ทำงานอย่างไร' })}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ACTIONS.map(({ a, when: whenTx }) => {
                const when = t(whenTx)
                const rule: Rules['PHONE'] =
                  a === 'mask'
                    ? keep
                      ? { action: 'mask', keep: 'last4' }
                      : { action: 'mask' }
                    : a === 'tokenise'
                      ? { action: 'tokenise', allowedPurposes: ['otp_send'] }
                      : { action: a }
                let cell: React.ReactNode
                let state: React.ReactNode = null
                try {
                  const { guard } = guardWith(
                    { PHONE: rule },
                    a === 'hash' ? { hmacKey: DEMO_KEY } : {},
                  )
                  const r = guard.processSync(text, { sessionId: 'conv_demo' })
                  cell = <AiView original={text} result={r} />
                  state =
                    r.outcome === 'blocked' ? (
                      <Badge variant="destructive">blocked</Badge>
                    ) : (
                      <Badge variant="success">processed</Badge>
                    )
                } catch (e) {
                  cell = <ErrorBox error={e} />
                }
                return (
                  <TableRow key={a}>
                    <TableCell className="align-top font-mono font-semibold">
                      {a === 'mask' && keep ? 'mask · last4' : a}
                    </TableCell>
                    <TableCell className="whitespace-normal align-top">
                      {cell}
                      <p className="mt-1 text-xs text-muted-foreground xl:hidden">{when}</p>
                    </TableCell>
                    <TableCell className="align-top">{state}</TableCell>
                    <TableCell className="hidden whitespace-normal align-top text-xs text-muted-foreground xl:table-cell">
                      {when}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Panel>
      }
    />
  )
}
