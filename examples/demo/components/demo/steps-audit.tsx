'use client'

import * as React from 'react'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { useT } from '@/lib/i18n'
import { type AuditRecord, DEMO_KEY, guardWith, P, type ProcessResult } from '@/lib/pdpa'
import { AiView, ErrorBox, Hint, Json, Marked, MessageInput, Panel, Step } from './parts'

const Chip = ({ onClick, children }: { onClick: () => void; children: React.ReactNode }) => (
  <Button
    type="button"
    size="sm"
    variant="secondary"
    className="h-7 rounded-full px-3 text-xs"
    onClick={onClick}
  >
    {children}
  </Button>
)

// ===================================================================== 6 · hash
export function StepHash() {
  const t = useT()
  const [text, setText] = React.useState(
    'เบอร์ 091-888-7777\nเบอร์ ๐๙๑๘๘๘๗๗๗๗\nเบอร์ +66 91 888 7777\nเลขบัญชี 0918887777\nเบอร์ 091-888-7778',
  )
  const [key, setKey] = React.useState(DEMO_KEY)
  let body: React.ReactNode
  try {
    const { guard } = guardWith(
      { PHONE: { action: 'hash' }, BANK_ACCOUNT: { action: 'hash' } },
      { hmacKey: key },
    )
    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
    const seen = new Map<string, number>()
    const rows = lines.map((line) => {
      const r = guard.processSync(line)
      for (const x of r.text.match(/\[[A-Z_]+:[a-z]{16}\]/g) ?? [])
        seen.set(x, (seen.get(x) ?? 0) + 1)
      return { line, r }
    })
    const repeats = [...seen.values()].filter((n) => n > 1).length
    body = (
      <Panel>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t({ en: 'The customer typed', th: 'ลูกค้าพิมพ์' })}</TableHead>
              <TableHead>{t({ en: 'The AI sees', th: 'AI เห็น' })}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ line, r }, i) => (
              <TableRow key={`${i}-${line}`}>
                <TableCell className="whitespace-normal align-top">
                  <Marked text={line} />
                </TableCell>
                <TableCell className="whitespace-normal align-top">
                  <AiView original={line} result={r} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Hint>
          {repeats > 0
            ? t({
                en: `${repeats} hash${repeats === 1 ? '' : 'es'} repeat · the same number typed different ways`,
                th: `มี hash ที่ซ้ำกัน ${repeats} ค่า · คือเบอร์เดียวกันที่พิมพ์ต่างรูปแบบ`,
              })
            : t({ en: 'No hash repeats', th: 'ไม่มี hash ซ้ำกัน' })}
        </Hint>
      </Panel>
    )
  } catch (e) {
    body = (
      <Panel title={t({ en: 'The guard could not be created', th: 'สร้าง guard ไม่ได้' })}>
        <ErrorBox error={e} />
        <Hint>
          {t({
            en: 'The guard refuses to start if it cannot hash · it fails when the app starts, not on the first message',
            th: 'guard ไม่ยอมเริ่มทำงานถ้าใช้ hash ไม่ได้ · ล้มตอนเริ่มแอป ไม่ใช่ตอนข้อความแรก',
          })}
        </Hint>
      </Panel>
    )
  }
  return (
    <Step
      eyebrow="hash"
      title={t({
        en: 'The same value always gets the same hash',
        th: 'ค่าเดียวกันได้ hash เดียวกันเสมอ',
      })}
      lede={t({
        en: 'For counting or joining data without seeing the value · the same number typed different ways gets the same hash',
        th: 'ใช้นับหรือเชื่อมข้อมูลโดยไม่เห็นค่าจริง · เบอร์เดียวกันพิมพ์ต่างรูปแบบก็ได้ hash เดียวกัน',
      })}
      foot={t({
        en: 'Whoever holds the key can hash all ~100 million Thai mobile numbers in minutes · so a hash still counts as personal data while the key exists · the key on this page is a sample for the demo only',
        th: 'คนที่มี key ไล่ hash เบอร์มือถือไทยได้ครบ ~100 ล้านเบอร์ในไม่กี่นาที · hash จึงยังนับเป็นข้อมูลส่วนบุคคลตราบที่ key ยังอยู่ · key ในหน้านี้เป็นตัวอย่างสำหรับ demo เท่านั้น',
      })}
      left={
        <>
          <MessageInput
            id="s5-input"
            label={t({ en: 'Messages · one per line', th: 'ข้อความ · บรรทัดละข้อความ' })}
            value={text}
            onChange={setText}
            rows={6}
          />
          <Panel>
            <Label htmlFor="s5-key">
              hmacKey ·{' '}
              {t({
                en: 'change the key and watch the hashes change, or cut it below 32 characters',
                th: 'ลองแก้ key แล้วดู hash เปลี่ยน หรือลบให้สั้นกว่า 32 ตัว',
              })}
            </Label>
            <Input
              id="s5-key"
              className="font-mono text-xs"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <div className="flex flex-wrap gap-1.5">
              <Chip onClick={() => setKey(DEMO_KEY)}>
                {t({ en: 'Sample key', th: 'key ตัวอย่าง' })}
              </Chip>
              <Chip onClick={() => setKey('b'.repeat(64))}>
                {t({ en: 'Another key', th: 'key อื่น' })}
              </Chip>
              <Chip onClick={() => setKey('pdpa2026')}>
                {t({ en: 'Key too short', th: 'key สั้นเกินไป' })}
              </Chip>
            </div>
          </Panel>
        </>
      }
      right={body}
    />
  )
}

// ===================================================================== 7 · allowlist
export function StepAllowlist() {
  const t = useT()
  const [text, setText] = React.useState(
    'ติดต่อร้านได้ที่ support@myshop.co.th หรือโทร 021234567 ค่ะ · ส่งใบเสร็จไปที่ somchai@example.com แล้วนะคะ',
  )
  const [exact, setExact] = React.useState('support@myshop.co.th\n02-123-4567')
  const [pattern, setPattern] = React.useState('')
  let body: React.ReactNode
  try {
    const policy = P.definePolicy({
      entitySet: '0.2',
      entities: { EMAIL: { action: 'redact' }, PHONE: { action: 'redact' } },
      allowlist: {
        exact: exact
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        pattern: pattern.trim() ? [pattern.trim()] : [],
      },
    })
    const guard = P.createGuard({ policy, onAudit: () => {} })
    const r = guard.processSync(text, { boundary: 'outbound' })
    body = (
      <>
        <Panel title={t({ en: 'The customer gets', th: 'ลูกค้าได้รับ' })}>
          <AiView original={text} result={r} />
        </Panel>
        <Panel
          title={t({
            en: 'What was found, as recorded (findings)',
            th: 'สิ่งที่เจอ ตามที่บันทึกไว้ (findings)',
          })}
        >
          <Json value={r.findings} />
        </Panel>
      </>
    )
  } catch (e) {
    body = (
      <Panel title={t({ en: 'The policy does not load', th: 'โหลดกติกาไม่ผ่าน' })}>
        <ErrorBox error={e} />
      </Panel>
    )
  }
  return (
    <Step
      eyebrow={t({ en: 'Shop data (allowlist)', th: 'ข้อมูลของร้าน (allowlist)' })}
      title={t({
        en: 'The shop can share its own details; the customer’s stay covered',
        th: 'ร้านส่งข้อมูลของร้านเองได้ ข้อมูลลูกค้ายังถูกปิด',
      })}
      lede={t({
        en: 'Values are compared with formatting stripped: the shop writes 02-123-4567, the customer types ๐๒๑๒๓๔๕๖๗, and they match',
        th: 'เทียบค่าหลังตัดรูปแบบออก ร้านเขียน 02-123-4567 ไว้ ลูกค้าพิมพ์ ๐๒๑๒๓๔๕๖๗ ก็ตรงกัน',
      })}
      foot={t({
        en: 'A pattern must match the whole value; it is wrapped in ^(?:…)$ for you · a value let through is still recorded as allowlisted: true, without the value itself',
        th: 'pattern ต้องตรงทั้งค่า ระบบครอบ ^(?:…)$ ให้เอง · ค่าที่ปล่อยผ่านยังถูกบันทึกว่า allowlisted: true แต่ไม่มีค่าจริงอยู่ในบันทึก',
      })}
      left={
        <>
          <MessageInput
            id="s6-input"
            label={t({
              en: 'The AI’s reply to the customer (outbound)',
              th: 'ข้อความที่ AI ตอบลูกค้า (ขาออก)',
            })}
            value={text}
            onChange={setText}
          />
          <Panel>
            <Label htmlFor="s6-exact">
              allowlist.exact · {t({ en: 'one value per line', th: 'บรรทัดละค่า' })}
            </Label>
            <Textarea
              id="s6-exact"
              rows={3}
              className="font-mono text-xs"
              value={exact}
              onChange={(e) => setExact(e.target.value)}
            />
            <Label htmlFor="s6-pattern">
              allowlist.pattern ({t({ en: 'optional', th: 'ไม่บังคับ' })})
            </Label>
            <Input
              id="s6-pattern"
              className="font-mono text-xs"
              placeholder={t({ en: 'e.g. .*@myshop\\.co\\.th', th: 'เช่น .*@myshop\\.co\\.th' })}
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
            />
            <div className="flex flex-wrap gap-1.5">
              <Chip onClick={() => setPattern('.*@myshop\\.co\\.th')}>
                {t({ en: 'Every shop email', th: 'ทุกอีเมลของร้าน' })}
              </Chip>
              <Chip onClick={() => setPattern('0')}>pattern "0"</Chip>
              <Chip onClick={() => setPattern('a)|(b')}>
                {t({ en: 'A pattern that escapes the wrap', th: 'pattern ที่หลุดการครอบ' })}
              </Chip>
              <Chip
                onClick={() => {
                  setExact('')
                  setPattern('')
                }}
              >
                {t({ en: 'No allowlist', th: 'ไม่มี allowlist' })}
              </Chip>
            </div>
          </Panel>
        </>
      }
      right={body}
    />
  )
}

// ===================================================================== 8 · audit
export function StepAudit() {
  const t = useT()
  const [text, setText] = React.useState('เลขบัตร 3-1005-00123-45-8 เบอร์ 091-888-7777 ค่ะ')
  const [broken, setBroken] = React.useState(false)
  const ok = React.useMemo(
    () =>
      guardWith({ PHONE: { action: 'mask', keep: 'last4' }, TH_NATIONAL_ID: { action: 'redact' } }),
    [],
  )
  const errors = React.useRef(0)
  const brokenGuard = React.useMemo(
    () =>
      P.createGuard({
        policy: P.definePolicy({
          entitySet: '0.2',
          entities: {
            PHONE: { action: 'mask', keep: 'last4' },
            TH_NATIONAL_ID: { action: 'redact' },
          },
        }),
        onAudit: () => {
          throw new Error('log pipeline down')
        },
        onError: () => {
          errors.current++
        },
      }),
    [],
  )
  const [shown, setShown] = React.useState<{
    text: string
    r: ProcessResult
    ev: AuditRecord | undefined
    broken: boolean
  } | null>(null)
  const run = React.useCallback(() => {
    if (broken) {
      setShown({ text, r: brokenGuard.processSync(text), ev: undefined, broken: true })
      return
    }
    const before = ok.events.length
    const r = ok.guard.processSync(text, {
      sessionId: 'conv_8f2a',
      ref: `msg_${10300 + ok.events.length}`,
    })
    setShown({ text, r, ev: ok.events[before], broken: false })
  }, [broken, brokenGuard, ok, text])
  React.useEffect(() => run(), [broken])

  let body: React.ReactNode = null
  if (shown?.broken) {
    body = (
      <>
        <Panel title={t({ en: 'The message still goes through', th: 'ข้อความยังผ่าน' })}>
          <AiView original={shown.text} result={shown.r} />
        </Panel>
        <Panel title={t({ en: 'But it is counted, not lost silently', th: 'แต่ถูกนับ ไม่หายเงียบ' })}>
          <p>
            guard.stats.auditSinkErrors ={' '}
            <b className="tabular-nums">{brokenGuard.stats.auditSinkErrors}</b>
          </p>
          <p>
            {t({ en: 'onError called', th: 'onError ถูกเรียก' })}{' '}
            <b className="tabular-nums">{errors.current}</b> {t({ en: 'times', th: 'ครั้ง' })}
          </p>
          <Hint>
            {t({
              en: 'Includes the one policy.loaded lost when the guard was created',
              th: 'นับรวม policy.loaded ที่หายไปตอนสร้าง guard 1 ครั้ง',
            })}
          </Hint>
        </Panel>
      </>
    )
  } else if (shown?.ev) {
    const ev = shown.ev
    const blob = JSON.stringify(ev)
    const findings = (ev as { findings?: { start: number; end: number }[] }).findings ?? []
    const values = findings.map((f) => shown.text.slice(f.start, f.end))
    const leaked = values.filter((v) => blob.includes(v) || blob.includes(v.replace(/[\s-]/g, '')))
    const loaded = ok.events[0]
    body = (
      <>
        <Panel title={t({ en: 'Are the real values in the record?', th: 'ค่าจริงอยู่ในบันทึกไหม' })}>
          {values.length === 0 ? (
            <Hint>
              {t({ en: 'This message has no personal data', th: 'ข้อความนี้ไม่มีข้อมูลส่วนบุคคล' })}
            </Hint>
          ) : leaked.length === 0 ? (
            <p className="flex flex-wrap items-center gap-2">
              <Badge variant="success">{t({ en: 'No', th: 'ไม่มี' })}</Badge>{' '}
              {t({
                en: `Searched the record for all ${values.length} values; none found`,
                th: `ค้นหาทั้ง ${values.length} ค่าในบันทึกแล้ว ไม่เจอสักค่า`,
              })}
            </p>
          ) : (
            <p className="flex items-center gap-2">
              <Badge variant="destructive">{t({ en: 'Found', th: 'เจอ' })}</Badge>{' '}
              {leaked.join(', ')}
            </p>
          )}
        </Panel>
        <Panel title={t({ en: 'The record onAudit receives', th: 'บันทึกที่ onAudit ได้รับ' })}>
          <Json value={ev} />
        </Panel>
        {loaded ? (
          <Panel
            title={t({
              en: 'The first record, when the guard is created · policy.loaded',
              th: 'บันทึกแรกตอนสร้าง guard · policy.loaded',
            })}
          >
            <Hint>
              {t({
                en: 'Says which rules the policy.hash above stands for · once per guard',
                th: 'บอกว่า policy.hash ข้างบนคือกฎอะไร · เกิดครั้งเดียวต่อ guard',
              })}
            </Hint>
            <Accordion type="single" collapsible>
              <AccordionItem value="loaded">
                <AccordionTrigger>policy.loaded</AccordionTrigger>
                <AccordionContent>
                  <Json value={loaded} />
                </AccordionContent>
              </AccordionItem>
            </Accordion>
          </Panel>
        ) : null}
      </>
    )
  }

  return (
    <Step
      eyebrow={t({ en: 'Audit', th: 'บันทึกตรวจสอบ (audit)' })}
      title={t({
        en: 'A record every time, with no real values inside',
        th: 'บันทึกทุกครั้ง โดยไม่มีค่าจริงอยู่ข้างใน',
      })}
      lede={t({
        en: 'This page searches live to show that the values found in the message are nowhere in the record (audit event)',
        th: 'หน้านี้ค้นให้ดูสด ๆ ว่าค่าที่เจอในข้อความไม่อยู่ในบันทึก (audit event) เลย',
      })}
      foot={t({
        en: 'ref is the message id in the app: the record holds no values but points back to the source · if the audit sink breaks, messages still go through, but not silently: guard.stats counts it and onError is told · keep records apart from the original messages, because positions plus the original text rebuild the values',
        th: 'ref คือ id ข้อความในระบบของแอป บันทึกไม่มีค่าจริง แต่ชี้กลับไปหาข้อความต้นทางได้ · ถ้าระบบบันทึกพัง ข้อความยังผ่าน แต่ไม่หายเงียบ ระบบนับไว้ใน guard.stats และแจ้ง onError · บันทึกต้องเก็บแยกจากข้อความต้นฉบับ เพราะตำแหน่งบวกข้อความเดิมประกอบกลับเป็นค่าจริงได้',
      })}
      left={
        <MessageInput
          id="s8-input"
          label={t({ en: 'Message from the customer', th: 'ข้อความจากลูกค้า' })}
          value={text}
          onChange={setText}
        >
          <div className="flex items-center gap-2">
            <Switch id="s8-broken" checked={broken} onCheckedChange={setBroken} />
            <Label htmlFor="s8-broken" className="font-normal">
              {t({ en: 'Pretend the audit sink is down', th: 'จำลองว่าระบบบันทึกพัง' })} (onAudit throw)
            </Label>
          </div>
          <div>
            <Button type="button" onClick={run}>
              {t({ en: 'Send', th: 'ส่งข้อความ' })}
            </Button>
          </div>
        </MessageInput>
      }
      right={body}
    />
  )
}
