// The outbound side: withPdpaGuard masks what a channel posts. The channels here
// are real defineChannel values whose handlers record what they were given, the
// way a built-in channel's handlers post it.
import { describe, expect, it, vi } from 'vitest'

const slots = new Map<string, unknown>()
vi.mock('eve/context', () => ({
  defineState: (name: string, initial: () => unknown) => ({
    get: () => (slots.has(name) ? slots.get(name) : initial()),
    update: (fn: (v: unknown) => unknown) => {
      slots.set(name, fn(slots.has(name) ? slots.get(name) : initial()))
    },
  }),
}))

const { defineTool } = await import('eve/tools')
const { slackChannel } = await import('eve/channels/slack')
const { telegramChannel } = await import('eve/channels/telegram')
const { teamsChannel } = await import('eve/channels/teams')
const { discordChannel } = await import('eve/channels/discord')
const { githubChannel } = await import('eve/channels/github')
const { linearChannel } = await import('eve/channels/linear')
const { derivePdpaSessionId, guardContent, pdpaHook, withPdpaGuard, withTokenResolution } =
  await import('../extension/lib/guard.js')
const { fakeArgs, post } = await import('./fakes.js')
const { expectNoLeak, makeGuard, PHONE, SESSION_KEY, thaiDigits, TOKEN, TOKENISE } = await import(
  './helpers.js'
)

const ctx = { session: { id: 'wrun_S1' } }
const CARD = '4111 1111 1111 1111'

type Posted = Record<string, unknown>[]

/**
 * A channel that posts like eve's built-ins: one handler per session event
 * type on its adapter, called with the event and a context. A plain object:
 * handlers built by defineChannel need eve's runtime (outbound-eve.test.ts
 * runs those).
 */
function channelThatPosts() {
  const posted: Record<string, Posted> = {}
  const record =
    (type: string) =>
    (event: { data: Record<string, unknown> }): void => {
      ;(posted[type] ??= []).push(event.data)
    }
  const channel = {
    routes: [
      {
        method: 'POST' as const,
        path: '/in',
        handler: async (request: Request, a: ReturnType<typeof fakeArgs>['args']) => {
          const { text } = (await request.json()) as { text: string }
          await a.from('C1:1800.1').send(text, { auth: null })
          return new Response('ok')
        },
      },
    ],
    adapter: {
      kind: 'fake',
      'content.completed': record('content.completed'),
      'content.delta': record('content.delta'),
      'interaction.opened': record('interaction.opened'),
      'call.requested': record('call.requested'),
      'call.progress': record('call.progress'),
      'turn.settled': record('turn.settled'),
      'session.ended': record('session.ended'),
      'turn.started': record('turn.started'),
    },
  }
  return { channel, posted }
}

/** The wrapped channel's handler for one event type, called as eve 1.5 calls it. */
function handler(channel: { adapter?: object }, type: string) {
  const fn = (channel.adapter as Record<string, unknown> | undefined)?.[type]
  if (typeof fn !== 'function') throw new Error(`no handler for ${type}`)
  return (data: Record<string, unknown>) =>
    fn({ type, data, scope: { turnId: 't' } }, ctx) as Promise<void>
}

/** A reply as `content.completed` carries it. */
const reply = (value: string | undefined, phase: 'reply' | 'narration' = 'reply') => ({
  partId: 'p1',
  kind: 'text',
  phase,
  ...(value === undefined ? {} : { value }),
})

const fresh = (extra: Record<string, unknown> = {}) => {
  slots.clear()
  const t = makeGuard(TOKENISE)
  const { channel, posted } = channelThatPosts()
  const wrapped = withPdpaGuard(channel, {
    guard: t.guard,
    sessionKey: SESSION_KEY,
    channelName: 'slack',
    ...extra,
  })
  return { ...t, wrapped, posted }
}

/** A token issued in `conversation`, by the guard the test channel was wrapped with. */
async function tokenIn(guard: Parameters<typeof guardContent>[1]['guard'], conversation: string) {
  const sessionId = await derivePdpaSessionId(SESSION_KEY, conversation)
  const out = await guardContent(`เบอร์ ${PHONE}`, { guard, sessionId })
  return (out.blocked ? '' : out.content).match(TOKEN)?.[0] ?? ''
}

describe('tokenise end to end: a channel in, a tool, the same channel out', () => {
  it('the model reads a token, the tool the number, the customer the masked display', async () => {
    slots.clear()
    const { guard, audit } = makeGuard(TOKENISE)
    const opts = { guard, sessionKey: SESSION_KEY }

    // 1. Inbound through a wrapped channel that also posts.
    const { channel, posted } = channelThatPosts()
    const { args, calls } = fakeArgs()
    const slack = withPdpaGuard(channel, { ...opts, channelName: 'slack' })
    await (slack.routes[0]?.handler as never as Function)(
      post({ text: `ขอ OTP ที่เบอร์ ${thaiDigits(PHONE)} ค่ะ` }, '/in'),
      args,
    )
    const recorded = calls[0]?.message as string
    const token = recorded.match(TOKEN)?.[0] ?? ''
    expect(token).not.toBe('')

    // 2. eve records it and runs the agent's hook in the session.
    await (pdpaHook(opts).events?.['delivery.consumed'] as Function)(
      {
        type: 'delivery.consumed',
        data: { deliveryId: 'd', turnId: 't', parts: [{ kind: 'text', text: recorded }] },
      },
      {
        cancel: vi.fn(),
        channel: { kind: 'http', continuationToken: 'slack:C1:1800.1' },
        session: ctx.session,
      },
    )

    // 3. The model calls otp_send with the token.
    const seenByTool: string[] = []
    const otp = withTokenResolution(
      defineTool({
        description: 'Send an OTP',
        inputSchema: { type: 'object', properties: { phone: { type: 'string' } } },
        async execute(input: { phone: string }) {
          seenByTool.push(input.phone)
          return { sent: true, to: input.phone }
        },
      }),
      { ...opts, purpose: 'otp_send' },
    )
    const result = await otp.execute({ phone: token }, {
      ...ctx,
      callId: 'c',
      toolName: 'otp_send',
      messages: [],
    } as never)
    expect(seenByTool).toEqual(['0918887777'])

    // 4. The model answers with the token; the channel posts the masked display.
    await handler(slack, 'content.completed')(reply(`ส่ง OTP ไปที่ ${token} แล้วค่ะ`))
    expect(posted['content.completed']).toEqual([
      expect.objectContaining({ value: 'ส่ง OTP ไปที่ xxx-xxx-๗๗๗๗ แล้วค่ะ' }),
    ])

    expectNoLeak([recorded, result, posted, audit], [PHONE, SESSION_KEY])
    expect(
      audit.filter((e) => e.type === 'scan').map((e) => (e as { boundary: string }).boundary),
    ).toEqual(['inbound', 'inbound', 'tool_output', 'outbound'])
  })
})

describe('withPdpaGuard — the reply', () => {
  it('turns a token from another chat into the placeholder', async () => {
    const t = fresh()
    const token = await tokenIn(t.guard, 'slack:C2:1800.2')
    await handler(t.wrapped, 'content.completed')(reply(`เบอร์คือ ${token}`))
    expect(t.posted['content.completed']).toEqual([
      expect.objectContaining({ value: 'เบอร์คือ [ข้อมูลที่ปิดไว้]' }),
    ])
  })

  it('rewrites the narration before a tool call too, and replaces a blocked reply', async () => {
    const t = fresh()
    await handler(t.wrapped, 'content.completed')(reply(`โทรหา ${PHONE} ก่อน`, 'narration'))
    await handler(t.wrapped, 'content.completed')(reply(`บัตร ${CARD}`))
    const [narration, blocked] = t.posted['content.completed'] ?? []
    expectNoLeak([narration, blocked], [PHONE, CARD])
    expect(blocked).toMatchObject({ value: expect.stringContaining('ส่งในแชตไม่ได้') })
  })

  it('leaves an event with no text as it is, and keeps the rest of the event', async () => {
    const t = fresh()
    await handler(t.wrapped, 'content.completed')(reply(undefined))
    expect(t.posted['content.completed']).toEqual([reply(undefined)])
    expect(t.audit.filter((e) => e.type === 'scan')).toEqual([])
  })

  it('masks under the session id the channel issued its tokens with', async () => {
    const t = fresh()
    const token = await tokenIn(t.guard, 'session:wrun_S1')
    await handler(t.wrapped, 'content.completed')(reply(`เบอร์ ${token}`))
    expect(t.posted['content.completed']).toEqual([
      expect.objectContaining({ value: expect.stringContaining('xxx-xxx-7777') }),
    ])
  })

  it('masks finished reasoning and its fallback text', async () => {
    const t = fresh()
    await handler(
      t.wrapped,
      'content.completed',
    )({
      partId: 'p2',
      kind: 'reasoning',
      phase: 'reply',
      value: `ลูกค้าให้ ${PHONE} มา`,
      fallbackText: `โทร ${PHONE}`,
    })
    expectNoLeak(t.posted, [PHONE])
  })

  it('drops streamed fragments: the reply is posted whole when it completes', () => {
    const t = fresh()
    expect((t.wrapped.adapter as Record<string, unknown>)['content.delta']).toBeUndefined()
  })
})

describe('withPdpaGuard — questions, approvals, tool labels and errors', () => {
  it('masks what an approval asks, its choices and the input of the call it gates, not a sign-in link', async () => {
    const t = fresh()
    const token = await tokenIn(t.guard, 'session:wrun_S1')
    await handler(
      t.wrapped,
      'interaction.opened',
    )({
      interactionId: 'int_1',
      subject: { callId: 'c1' },
      request: {
        kind: 'approval',
        prompt: `ส่ง OTP ไปที่ ${token}?`,
        options: [
          { id: 'approve', label: 'อนุมัติ' },
          { id: 'other', label: `ส่งไป ${token}`, description: `ใช้ ${token}` },
        ],
        link: { url: 'https://example.com/sign-in?code=0918887777' },
      },
      origin: {
        sessionId: 'wrun_S1',
        interactionId: 'int_1',
        call: { callId: 'c1', name: 'otp_send', input: { phone: token, nested: [{ to: token }] } },
      },
    })
    const [event] = t.posted['interaction.opened'] ?? []
    const request = event?.request as Record<string, any>
    expect(request.prompt).toBe('ส่ง OTP ไปที่ xxx-xxx-7777?')
    expect(request.options[0]).toEqual({ id: 'approve', label: 'อนุมัติ' })
    expect(request.options[1]).toEqual({
      id: 'other',
      label: 'ส่งไป xxx-xxx-7777',
      description: 'ใช้ xxx-xxx-7777',
    })
    expect((event?.origin as Record<string, any>).call.input).toEqual({
      phone: 'xxx-xxx-7777',
      nested: [{ to: 'xxx-xxx-7777' }],
    })
    expect(event?.interactionId).toBe('int_1')
    expect(request.link).toEqual({ url: 'https://example.com/sign-in?code=0918887777' })
    expectNoLeak({ ...event, request: { ...request, link: null } }, [token])
  })

  it("masks a tool's label and input when it is called, and its label while it runs", async () => {
    const t = fresh()
    const token = await tokenIn(t.guard, 'session:wrun_S1')
    await handler(
      t.wrapped,
      'call.requested',
    )({
      callId: 'c1',
      owner: { turnId: 't' },
      capability: { kind: 'tool', name: 'otp_send', label: `ส่ง OTP ไป ${token}` },
      input: { phone: token },
    })
    await handler(
      t.wrapped,
      'call.progress',
    )({
      callId: 'c1',
      output: null,
      label: `กำลังส่งไป ${token}`,
    })
    expect(t.posted['call.requested']?.[0]).toMatchObject({
      capability: { kind: 'tool', name: 'otp_send', label: 'ส่ง OTP ไป xxx-xxx-7777' },
      input: { phone: 'xxx-xxx-7777' },
    })
    expect(t.posted['call.progress']?.[0]).toMatchObject({ label: 'กำลังส่งไป xxx-xxx-7777' })
    expectNoLeak(t.posted, [token])
  })

  it('masks the text of an error a turn or a session ends with', async () => {
    const t = fresh()
    await handler(
      t.wrapped,
      'turn.settled',
    )({
      turnId: 't',
      outcome: 'failed',
      reply: [`โทร ${PHONE}`],
      error: { code: 'tool_failed', message: `ส่งไป ${PHONE} ไม่ได้`, hint: `ลอง ${PHONE}` },
    })
    await handler(
      t.wrapped,
      'session.ended',
    )({
      outcome: 'failed',
      error: { code: 'x', message: `ค้างที่ ${PHONE}` },
    })
    expect(t.posted['turn.settled']?.[0]).toMatchObject({ outcome: 'failed', turnId: 't' })
    expect(t.posted['session.ended']?.[0]).toMatchObject({ outcome: 'failed' })
    expectNoLeak(t.posted, [PHONE])
  })
})

describe("withPdpaGuard — eve's built-in channels", () => {
  // The handlers are built by eve and need its runtime to run: outbound-eve.test.ts
  // runs one. Here: each channel's reply handler is replaced, its streamed
  // fragments dropped, and its other handlers kept.
  it.each([
    ['slack', () => slackChannel()],
    ['telegram', () => telegramChannel()],
    ['teams', () => teamsChannel()],
    ['discord', () => discordChannel()],
    ['github', () => githubChannel()],
    ['linear', () => linearChannel()],
  ])('%s: its reply is masked before it posts it', (name, build) => {
    const channel = build() as { adapter: Record<string, unknown>; routes: never[] }
    const wrapped = withPdpaGuard(channel as never, {
      guard: makeGuard(TOKENISE).guard,
      sessionKey: SESSION_KEY,
      channelName: name,
    }) as unknown as { adapter: Record<string, unknown> }
    expect(typeof channel.adapter['content.completed']).toBe('function')
    expect(wrapped.adapter['content.completed']).not.toBe(channel.adapter['content.completed'])
    expect(wrapped.adapter['turn.started']).toBe(channel.adapter['turn.started'])
    expect(wrapped.adapter['content.delta']).toBeUndefined()
    expect(Object.keys(wrapped.adapter).sort()).toEqual(
      Object.keys(channel.adapter)
        .filter((k) => k !== 'content.delta')
        .sort(),
    )
  })
})

describe('withPdpaGuard — what it leaves alone', () => {
  it('keeps handlers for events that carry no personal text, and adds none the channel lacks', () => {
    const { channel } = channelThatPosts()
    const wrapped = withPdpaGuard(channel, {
      guard: makeGuard(TOKENISE).guard,
      sessionKey: SESSION_KEY,
      channelName: 'slack',
    })
    const before = channel.adapter as Record<string, unknown>
    const after = wrapped.adapter as Record<string, unknown>
    expect(after['turn.started']).toBe(before['turn.started'])
    expect(after['content.completed']).not.toBe(before['content.completed'])
    expect(after.kind).toBe('fake')
    expect(after['response.settled']).toBeUndefined()
    expect(Object.keys(after).sort()).toEqual(
      Object.keys(before)
        .filter((k) => k !== 'content.delta')
        .sort(),
    )
  })

  it('hands back the adapter itself when nothing in it posts text', () => {
    const channel = { routes: [], adapter: { kind: 'fake', 'turn.started': () => {} } }
    const wrapped = withPdpaGuard(channel, {
      guard: makeGuard(TOKENISE).guard,
      sessionKey: SESSION_KEY,
      channelName: 'slack',
    })
    expect(wrapped.adapter).toBe(channel.adapter)
  })

  it('leaves the channel as it is under outbound: false', () => {
    const { channel } = channelThatPosts()
    const wrapped = withPdpaGuard(channel, {
      guard: makeGuard(TOKENISE).guard,
      sessionKey: SESSION_KEY,
      channelName: 'slack',
      outbound: false,
    })
    expect(wrapped.adapter).toBe(channel.adapter)
  })

  it('posts nothing when the guard cannot answer', async () => {
    slots.clear()
    const { channel, posted } = channelThatPosts()
    const broken = {
      ...makeGuard(TOKENISE).guard,
      process: async () => {
        throw new Error('token store is down')
      },
    }
    const wrapped = withPdpaGuard(channel, {
      guard: broken as never,
      sessionKey: SESSION_KEY,
      channelName: 'slack',
    })
    await expect(handler(wrapped, 'content.completed')(reply(`เบอร์ ${PHONE}`))).rejects.toThrow(
      'token store is down',
    )
    expect(posted['content.completed']).toBeUndefined()
  })
})
