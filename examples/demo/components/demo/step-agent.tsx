'use client'

import { RotateCcw, Send } from 'lucide-react'
import * as React from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Fn, Hint, Json, MessageInput, Stage, Step } from './parts'

// The one step that leaves the browser: it talks to the eve agent in
// examples/demo-agent, deployed on its own. Its URL is baked in at build time.
const AGENT_URL = process.env.NEXT_PUBLIC_AGENT_URL ?? ''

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

const PRESETS = [
  { label: 'ขอ OTP', text: 'สวัสดีค่ะ ขอ OTP ที่เบอร์ 091-888-7777 ค่ะ' },
  { label: 'เลขบัตร', text: 'เลขบัตรประชาชนฉันคือ 3-1005-00123-45-8 ต้องใช้ทำอะไรไหมคะ' },
  { label: 'อีเมล', text: 'ส่งใบเสร็จไปที่ somchai@example.com ได้ไหมครับ' },
  { label: 'บัตรเครดิต', text: 'จ่ายด้วยบัตร 4111 1111 1111 1111 ได้ไหมคะ' },
]

function Text({ children }: { children: React.ReactNode }) {
  return <p className="whitespace-pre-wrap break-words text-base leading-relaxed">{children}</p>
}

function TurnView({ turn }: { turn: Turn }) {
  return (
    <div className="flex flex-col gap-3">
      <Stage n="1" title="ลูกค้าพิมพ์">
        <Text>{turn.sent}</Text>
      </Stage>
      {turn.error ? (
        <Alert variant="destructive">
          <AlertTitle>ส่งไม่สำเร็จ</AlertTitle>
          <AlertDescription>{turn.error}</AlertDescription>
        </Alert>
      ) : turn.blocked ? (
        <Stage
          n="2"
          title={
            <>
              ถูกหยุดก่อนถึง eve <Fn>withPdpaGuard</Fn>
            </>
          }
        >
          <Text>{turn.blocked}</Text>
          <Hint>ไม่มีอะไรถูกบันทึก และโมเดลไม่ได้อ่านข้อความนี้เลย</Hint>
        </Stage>
      ) : (
        <>
          <Stage
            n="2"
            title={
              <>
                eve บันทึก และโมเดลอ่าน <Fn>withPdpaGuard · guardModel</Fn>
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
                  โมเดลเรียก tool และ tool ได้รับ <Fn>withTokenResolution</Fn>
                </>
              }
            >
              <Hint>โมเดลเขียน</Hint>
              <Json value={turn.calls} />
              <Hint>tool ได้รับจริง (เฉพาะ tool ที่ policy อนุญาต)</Hint>
              <Json value={turn.tool?.received ?? null} />
            </Stage>
          ) : null}
          <Stage n={turn.calls?.length ? '4' : '3'} title="โมเดลตอบ (ตามที่เขียน)">
            <Text>{turn.modelReply}</Text>
          </Stage>
          <Stage
            n={turn.calls?.length ? '5' : '4'}
            title={
              <>
                ลูกค้าเห็น <Fn>withPdpaGuard (ขาออก)</Fn>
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
  const [text, setText] = React.useState(PRESETS[0]?.text ?? '')
  const [turns, setTurns] = React.useState<Turn[]>([])
  const [busy, setBusy] = React.useState(false)
  const conversation = React.useRef(newConversation())

  const send = async () => {
    const message = text.trim()
    if (!message || busy || !AGENT_URL) return
    setBusy(true)
    try {
      const res = await fetch(`${AGENT_URL}/eve/v1/demo/chat`, {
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

  return (
    <Step
      eyebrow="eve agent · ของจริง"
      title="คุยกับ agent ที่ห่อด้วย @eve-pdpa-extension/eve"
      lede="ขั้นนี้ส่งข้อความไปที่ eve agent บนเซิร์ฟเวอร์ ซึ่งคุยกับโมเดลจริง แล้วแสดงว่าแต่ละชั้นเห็นอะไร"
      foot="ใช้ข้อมูลสมมติเท่านั้น ข้อความถูกส่งไปที่เซิร์ฟเวอร์ของ demo และโมเดล AI · ไม่มี SMS ถูกส่งจริง · จำกัด 30 ข้อความต่อชั่วโมง และ 12 ข้อความต่อการสนทนา"
      left={
        <MessageInput
          id="s11-input"
          label="ข้อความถึง agent"
          value={text}
          onChange={setText}
          presets={PRESETS}
          rows={3}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" onClick={send} disabled={busy || !AGENT_URL || !text.trim()}>
              <Send />
              {busy ? 'กำลังส่ง…' : 'ส่ง'}
            </Button>
            <Button type="button" variant="outline" onClick={restart} disabled={busy}>
              <RotateCcw />
              เริ่มบทสนทนาใหม่
            </Button>
            <Badge variant="secondary">{turns.length} ข้อความ</Badge>
          </div>
          {AGENT_URL ? (
            <Hint>
              ลองขอ OTP: โมเดลเห็นเบอร์เป็น token อย่างเดียว tool ส่ง OTP ได้เลขจริง และลูกค้าเห็นเบอร์ที่ปิดแล้ว
            </Hint>
          ) : (
            <Hint>demo นี้ยังไม่ได้ตั้ง NEXT_PUBLIC_AGENT_URL จึงยังคุยกับ agent ไม่ได้</Hint>
          )}
        </MessageInput>
      }
      right={
        turns.length === 0 ? (
          <Hint>ผลของแต่ละข้อความจะแสดงที่นี่ ข้อความล่าสุดอยู่บนสุด</Hint>
        ) : (
          turns.map((turn, i) => <TurnView key={turns.length - i} turn={turn} />)
        )
      }
    />
  )
}
