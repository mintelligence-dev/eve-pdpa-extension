'use client'

import { RotateCcw, Send } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { type Tx, useLang, useT } from '@/lib/i18n'
import { Fn, Hint, Json, MessageInput, type Preset, Stage, Step } from './parts'

// The one step that leaves the browser: it talks to the eve agent in ./agent,
// which this app serves at /eve/v1/* on the same domain.
const CHAT_URL = '/eve/v1/demo/chat'

interface Turn {
  readonly sent: string
  readonly blocked?: string
  readonly error?: string
  readonly recorded?: string
  readonly calls?: { name: string; input: unknown }[]
  readonly tool?: { tool: string; received: unknown } | null
  readonly modelReply?: string
  readonly reply?: string | null
}

const newConversation = () =>
  `demo-${typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Date.now()}`

// The agent answers in the customer's language, so each language has its own
// messages. Index i is the same example in both.
const LABELS: Tx[] = [
  { en: 'Ask for an OTP', th: 'ขอ OTP' },
  { en: 'National ID', th: 'เลขบัตร' },
  { en: 'Email', th: 'อีเมล' },
  { en: 'Credit card', th: 'บัตรเครดิต' },
]
const MESSAGES: Tx<string[]> = {
  en: [
    'Hi, please send an OTP to 091-888-7777',
    'My national ID number is 3-1005-00123-45-8. Do I need it for anything?',
    'Please send the receipt to somchai@example.com',
    'Can I pay with card 4111 1111 1111 1111?',
  ],
  th: [
    'สวัสดีค่ะ ขอ OTP ที่เบอร์ 091-888-7777 ค่ะ',
    'เลขบัตรประชาชนฉันคือ 3-1005-00123-45-8 ต้องใช้ทำอะไรไหมคะ',
    'ส่งใบเสร็จไปที่ somchai@example.com ได้ไหมครับ',
    'จ่ายด้วยบัตร 4111 1111 1111 1111 ได้ไหมคะ',
  ],
}
const presetsIn = (lang: keyof Tx): Preset[] =>
  LABELS.map((label, i) => ({ label, text: MESSAGES[lang][i] ?? '' }))

function Text({ children }: { children: React.ReactNode }) {
  return <p className="whitespace-pre-wrap break-words text-base leading-relaxed">{children}</p>
}

function TurnView({ turn }: { turn: Turn }) {
  const t = useT()
  return (
    <div className="flex flex-col gap-3">
      <Stage n="1" title={t({ en: 'The customer types', th: 'ลูกค้าพิมพ์' })}>
        <Text>{turn.sent}</Text>
      </Stage>
      {turn.error ? (
        <Alert variant="destructive">
          <AlertTitle>{t({ en: 'Could not send', th: 'ส่งไม่สำเร็จ' })}</AlertTitle>
          <AlertDescription>{turn.error}</AlertDescription>
        </Alert>
      ) : turn.blocked ? (
        <Stage
          n="2"
          title={
            <>
              {t({ en: 'Stopped before reaching eve', th: 'ถูกหยุดก่อนถึง eve' })}{' '}
              <Fn>withPdpaGuard</Fn>
            </>
          }
        >
          <Text>{turn.blocked}</Text>
          <Hint>
            {t({
              en: 'Nothing was recorded, and the model never read this message',
              th: 'ไม่มีอะไรถูกบันทึก และโมเดลไม่ได้อ่านข้อความนี้เลย',
            })}
          </Hint>
        </Stage>
      ) : (
        <>
          <Stage
            n="2"
            title={
              <>
                {t({ en: 'eve records, and the model reads', th: 'eve บันทึก และโมเดลอ่าน' })}{' '}
                <Fn>withPdpaGuard · guardModel</Fn>
              </>
            }
          >
            <Text>{turn.recorded}</Text>
          </Stage>
          {turn.calls?.length ? (
            <Stage
              n="3"
              title={
                <>
                  {t({
                    en: 'The model calls a tool, and the tool receives',
                    th: 'โมเดลเรียก tool และ tool ได้รับ',
                  })}{' '}
                  <Fn>withTokenResolution</Fn>
                </>
              }
            >
              <Hint>{t({ en: 'The model wrote', th: 'โมเดลเขียน' })}</Hint>
              <Json value={turn.calls} />
              <Hint>
                {t({
                  en: 'What the tool really received (only tools the policy allows)',
                  th: 'tool ได้รับจริง (เฉพาะ tool ที่ policy อนุญาต)',
                })}
              </Hint>
              <Json value={turn.tool?.received ?? null} />
            </Stage>
          ) : null}
          <Stage
            n={turn.calls?.length ? '4' : '3'}
            title={t({ en: 'The model replies (as written)', th: 'โมเดลตอบ (ตามที่เขียน)' })}
          >
            <Text>{turn.modelReply}</Text>
          </Stage>
          <Stage
            n={turn.calls?.length ? '5' : '4'}
            title={
              <>
                {t({ en: 'The customer sees', th: 'ลูกค้าเห็น' })}{' '}
                <Fn>withPdpaGuard ({t({ en: 'outbound', th: 'ขาออก' })})</Fn>
              </>
            }
          >
            <Text>{turn.reply ?? turn.modelReply}</Text>
          </Stage>
        </>
      )}
    </div>
  )
}

/** Step 11: a real eve agent, with the guard on every layer. */
export function StepAgent() {
  const t = useT()
  const lang = useLang()
  const presets = presetsIn(lang)
  const [text, setText] = React.useState(presets[0]?.text ?? '')
  const [turns, setTurns] = React.useState<Turn[]>([])
  const [busy, setBusy] = React.useState(false)
  const conversation = React.useRef(newConversation())

  const send = async () => {
    const message = text.trim()
    if (!message || busy) return
    setBusy(true)
    try {
      const res = await fetch(CHAT_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ conversationId: conversation.current, message }),
      })
      const body = (await res.json().catch(() => ({}))) as Omit<Turn, 'sent'> & { error?: string }
      const turn: Turn = res.ok
        ? { sent: message, ...body }
        : { sent: message, error: body.error ?? `HTTP ${res.status}` }
      setTurns((all) => [turn, ...all])
    } catch (e) {
      setTurns((all) => [{ sent: message, error: (e as Error).message }, ...all])
    } finally {
      setBusy(false)
    }
  }

  const restart = () => {
    conversation.current = newConversation()
    setTurns([])
  }

  // An example starts a conversation of its own, so the agent answers it
  // without what came before and the page shows only that example. Typing
  // continues the current conversation.
  const choose = (next: string) => {
    if (next !== text && presets.some((p) => p.text === next)) restart()
    setText(next)
  }

  // Switching language swaps an untouched example for the same one in the
  // other language; anything typed stays as it is.
  React.useEffect(() => {
    setText((now) => {
      const i = MESSAGES[lang === 'en' ? 'th' : 'en'].indexOf(now)
      return i === -1 ? now : (MESSAGES[lang][i] ?? now)
    })
  }, [lang])

  const [latest, ...earlier] = turns

  return (
    <Step
      eyebrow={t({ en: 'eve agent · the real thing', th: 'eve agent · ของจริง' })}
      title={t({
        en: 'Talk to an agent wrapped in @mintelligence/eve-pdpa',
        th: 'คุยกับ agent ที่ห่อด้วย @mintelligence/eve-pdpa',
      })}
      lede={t({
        en: 'This step sends your message to an eve agent on the server, which talks to a real model, and shows what each layer sees',
        th: 'ขั้นนี้ส่งข้อความไปที่ eve agent บนเซิร์ฟเวอร์ ซึ่งคุยกับโมเดลจริง แล้วแสดงว่าแต่ละชั้นเห็นอะไร',
      })}
      foot={t({
        en: 'Use made-up data only: messages go to the demo’s server and an AI model · no SMS is really sent · limited to 30 messages an hour and 12 per conversation',
        th: 'ใช้ข้อมูลสมมติเท่านั้น ข้อความถูกส่งไปที่เซิร์ฟเวอร์ของ demo และโมเดล AI · ไม่มี SMS ถูกส่งจริง · จำกัด 30 ข้อความต่อชั่วโมง และ 12 ข้อความต่อการสนทนา',
      })}
      left={
        <MessageInput
          id="s11-input"
          label={t({ en: 'Message to the agent', th: 'ข้อความถึง agent' })}
          value={text}
          onChange={choose}
          presets={presets}
          rows={3}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={send} disabled={busy || !text.trim()}>
              <Send />
              {busy ? t({ en: 'Sending…', th: 'กำลังส่ง…' }) : t({ en: 'Send', th: 'ส่ง' })}
            </Button>
            <Button type="button" variant="outline" onClick={restart} disabled={busy}>
              <RotateCcw />
              {t({ en: 'New conversation', th: 'เริ่มบทสนทนาใหม่' })}
            </Button>
            <Badge variant="secondary">
              {t({
                en: `${turns.length} message${turns.length === 1 ? '' : 's'} in this conversation`,
                th: `${turns.length} ข้อความในบทสนทนานี้`,
              })}
            </Badge>
          </div>
          <Hint>
            {t({
              en: 'Try asking for an OTP: the model sees only a token for the number, the OTP tool gets the real number, and the customer sees it covered · picking another example starts a new conversation; typing your own continues this one',
              th: 'ลองขอ OTP: โมเดลเห็นเบอร์เป็น token อย่างเดียว tool ส่ง OTP ได้เลขจริง และลูกค้าเห็นเบอร์ที่ปิดแล้ว · กดตัวอย่างอื่นจะเริ่มบทสนทนาใหม่ ส่วนพิมพ์ต่อเองจะคุยต่อในบทสนทนาเดิม',
            })}
          </Hint>
        </MessageInput>
      }
      right={
        latest === undefined ? (
          <Hint>{t({ en: 'The result shows up here', th: 'ผลของข้อความจะแสดงที่นี่' })}</Hint>
        ) : (
          <>
            <TurnView turn={latest} />
            {earlier.length > 0 ? (
              <details className="rounded-xl border bg-card px-5 py-3">
                <summary className="cursor-pointer text-sm font-semibold text-muted-foreground">
                  {t({ en: 'Earlier in this conversation', th: 'ข้อความก่อนหน้าในบทสนทนานี้' })} (
                  {earlier.length})
                </summary>
                <div className="mt-3 flex flex-col gap-6">
                  {earlier.map((turn, i) => (
                    <TurnView key={earlier.length - i} turn={turn} />
                  ))}
                </div>
              </details>
            ) : null}
          </>
        )
      }
    />
  )
}
