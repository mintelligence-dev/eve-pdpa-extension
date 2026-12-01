import { PdpaBlockedError } from '@eve-pdpa-extension/eve/guard'
import { defineChannel, POST } from 'eve/channels'
import { count, put, take } from '../lib/demo-store.js'
import { pdpa } from '../lib/pdpa.js'

// The live demo's chat. The page sends what the visitor typed and gets back
// what each layer saw: the message as eve recorded it (the model reads the
// same), the tool calls as the model wrote them, what the tool received, the
// reply as the model wrote it, and the reply this channel posts, which
// withPdpaGuard masks on the way out.

const ORIGINS = (process.env.DEMO_ORIGINS ?? 'https://eve-pdpa-extension.vercel.app')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

const MAX_MESSAGE = 500
const PER_IP_PER_HOUR = 30
const PER_CONVERSATION = 12
const CONVERSATION_ID = /^[A-Za-z0-9-]{8,64}$/

interface Call {
  readonly name: string
  readonly input: unknown
}

const answer = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

const channel = defineChannel({
  cors: { origin: ORIGINS, methods: ['POST'], allowHeaders: ['content-type'] },
  events: {
    // The reply this channel would post. withPdpaGuard hands this handler a
    // copy with every token in its display form, so it is kept for the page.
    async 'content.completed'(event, ctx) {
      const { kind, phase, value } = event.data
      if (kind !== 'text' || phase === 'narration' || typeof value !== 'string') return
      const turnId = event.scope?.turnId
      if (turnId) await put(`reply:${ctx.session.id}:${turnId}`, value)
    },
  },
  routes: [
    POST('/eve/v1/demo/chat', async (request, { from, requestIp }) => {
      const body = (await request.json().catch(() => null)) as {
        conversationId?: unknown
        message?: unknown
      } | null
      const conversationId = body?.conversationId
      const message = body?.message
      if (typeof conversationId !== 'string' || !CONVERSATION_ID.test(conversationId)) {
        return answer(400, { error: 'conversationId: 8 to 64 letters, digits or dashes' })
      }
      if (typeof message !== 'string' || message.trim() === '' || message.length > MAX_MESSAGE) {
        return answer(400, { error: `message: 1 to ${MAX_MESSAGE} characters` })
      }
      const hour = Math.floor(Date.now() / 3_600_000)
      if ((await count(`ip:${requestIp ?? 'unknown'}:${hour}`, 3600)) > PER_IP_PER_HOUR) {
        return answer(429, { error: 'Too many messages. Try again in an hour.' })
      }
      if ((await count(`conversation:${conversationId}`, 3600)) > PER_CONVERSATION) {
        return answer(429, { error: 'This conversation is full. Start a new one.' })
      }

      let delivery: Awaited<ReturnType<ReturnType<typeof from>['send']>>
      try {
        delivery = await from(conversationId).send(message, { auth: null })
      } catch (error) {
        // The guard stopped it before eve recorded anything.
        if (error instanceof PdpaBlockedError) return answer(200, { blocked: error.reason })
        throw error
      }

      let recorded = ''
      let modelReply = ''
      let turnId: string | undefined
      const calls: Call[] = []
      for await (const event of delivery.stream()) {
        if (event.type === 'delivery.consumed' && event.data.deliveryId === delivery.deliveryId) {
          turnId = event.data.turnId
          recorded = event.data.parts.map((p) => (p.kind === 'text' ? p.text : '')).join('')
        } else if (event.type === 'call.requested') {
          calls.push({ name: event.data.capability.name, input: event.data.input })
        } else if (
          event.type === 'content.completed' &&
          event.data.kind === 'text' &&
          event.data.phase !== 'narration' &&
          typeof event.data.value === 'string'
        ) {
          modelReply = event.data.value
        }
      }
      const result = await delivery.result()
      const sessionId = delivery.sessionId
      return answer(200, {
        recorded,
        calls,
        tool: (await take(`tool:${sessionId}`)) ?? null,
        modelReply,
        reply: (turnId && (await take<string>(`reply:${sessionId}:${turnId}`))) ?? null,
        status: result.status,
      })
    }),
  ],
})

// Replies are posted from content.completed, which the guard masks. The policy
// tokenises phone numbers, and this channel shows no card built from the
// session record, so no raw token reaches the page as the customer's reply.
export default pdpa.channel(channel, 'demo')
