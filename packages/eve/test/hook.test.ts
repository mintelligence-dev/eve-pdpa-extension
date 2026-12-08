import { definePolicy } from '@mintelligence/eve-pdpa-core'
import { describe, expect, it, vi } from 'vitest'

// Session state outside eve: one slot per name, reset by each test. Inside eve
// this is defineState from eve/context; the probe in NOTES.md (run 2) showed
// an agent hook and an agent tool sharing it.
const slots = new Map<string, unknown>()
vi.mock('eve/context', () => ({
  defineState: (name: string, initial: () => unknown) => ({
    get: () => (slots.has(name) ? slots.get(name) : initial()),
    update: (fn: (v: unknown) => unknown) => {
      slots.set(name, fn(slots.has(name) ? slots.get(name) : initial()))
    },
  }),
}))

const { derivePdpaSessionId, guardContent, pdpaHook } = await import('../extension/lib/guard.js')
const { default: extension } = await import('../extension/extension.js')
const { default: extensionHook } = await import('../extension/hooks/pdpa.js')
const { configSchema } = await import('../extension/lib/config.js')
const { dashed, expectNoLeak, MASK, makeGuard, PHONE, SESSION_KEY, syntheticId, TOKEN } =
  await import('./helpers.js')

const ID = syntheticId(6)
const CARD = '4111 1111 1111 1111'

type Part = { type: 'text'; text: string } | { type: 'file'; mediaType: string; filename?: string }
type Handler = (event: unknown, ctx: unknown) => Promise<void>

/** An event and hook context, shaped as eve 1.5 passes them. */
function event(type: string, data: Record<string, unknown> = {}, token?: string) {
  const ctx = {
    cancel: vi.fn(),
    agent: { name: 'pdpa-agent' },
    channel: token === undefined ? { kind: 'http' } : { kind: 'http', continuationToken: token },
    session: { id: 'wrun_H1' },
  }
  return { event: { type, data, meta: { id: 'evt_1', at: '2026-10-20T00:00:00.000Z' } }, ctx }
}
/**
 * `delivery.consumed` (eve 1.x): what the person sent, as recorded parts. A
 * message alone becomes one text part; explicit parts replace it, as eve
 * records the parts and not a summary.
 */
const received = (message: string, parts?: Part[], token?: string) =>
  event(
    'delivery.consumed',
    {
      deliveryId: 'dlv_1',
      turnId: 'turn_1',
      parts: (parts ?? [{ type: 'text', text: message }]).map(({ type, ...rest }) => ({
        kind: type,
        ...rest,
      })),
    },
    token,
  )
const on = (hook: { events?: Record<string, unknown> }, name: string) =>
  hook.events?.[name] as Handler

describe('pdpaHook', () => {
  it('cancels the turn once when the message holds data the policy blocks', async () => {
    slots.clear()
    const { guard } = makeGuard()
    const { event: e, ctx } = received(`บัตร ${CARD} ครับ`)
    await on(pdpaHook({ guard, sessionKey: SESSION_KEY }), 'delivery.consumed')(e, ctx)
    expect(ctx.cancel).toHaveBeenCalledOnce()
  })

  it('lets a clean or masked message run, and cancels on a type listed in blockOn', async () => {
    slots.clear()
    const { guard } = makeGuard(MASK)
    const hook = on(
      pdpaHook({ guard, sessionKey: SESSION_KEY, blockOn: ['TH_NATIONAL_ID'] }),
      'delivery.consumed',
    )
    const clean = received('สวัสดีค่ะ')
    await hook(clean.event, clean.ctx)
    expect(clean.ctx.cancel).not.toHaveBeenCalled()
    const id = received(`เลขบัตร ${dashed(ID)}`)
    await hook(id.event, id.ctx)
    expect(id.ctx.cancel).toHaveBeenCalledOnce()
  })

  it('reads text parts, and cancels a file under files: "block"', async () => {
    slots.clear()
    const { guard } = makeGuard()
    const parts = on(pdpaHook({ guard, sessionKey: SESSION_KEY }), 'delivery.consumed')
    const card = received('[file: a.png (image/png)]', [
      { type: 'text', text: `บัตร ${CARD}` },
      { type: 'file', mediaType: 'image/png', filename: 'a.png' },
    ])
    await parts(card.event, card.ctx)
    expect(card.ctx.cancel).toHaveBeenCalledOnce()
    const files = on(
      pdpaHook({ guard, sessionKey: SESSION_KEY, files: 'block' }),
      'delivery.consumed',
    )
    const pdf = received('ดูไฟล์', [{ type: 'file', mediaType: 'application/pdf' }])
    await files(pdf.event, pdf.ctx)
    expect(pdf.ctx.cancel).toHaveBeenCalledOnce()
  })

  it('stores the pdpa id from the continuation token, and keeps the first one', async () => {
    slots.clear()
    const { guard, audit } = makeGuard(MASK)
    const hook = on(pdpaHook({ guard, sessionKey: SESSION_KEY }), 'delivery.consumed')
    const first = received('สวัสดี', undefined, 'slack:C1:1800.1')
    await hook(first.event, first.ctx)
    const expected = await derivePdpaSessionId(SESSION_KEY, 'slack:C1:1800.1')
    expect(slots.get('eve-pdpa-extension.session')).toEqual({ id: expected })
    const aliased = received('อีกครั้ง', undefined, 'slack:C1:1800.2')
    await hook(aliased.event, aliased.ctx)
    expect(slots.get('eve-pdpa-extension.session')).toEqual({ id: expected })
    expect(audit.filter((e) => e.type === 'scan').map((e) => e.sessionId)).toEqual([
      expected,
      expected,
    ])
  })

  it('without an address, uses the eve session id — as the HTTP channel wrapper does', async () => {
    slots.clear()
    const { guard } = makeGuard(MASK)
    const { event: e, ctx } = received('สวัสดี')
    await on(pdpaHook({ guard, sessionKey: SESSION_KEY }), 'delivery.consumed')(e, ctx)
    expect(slots.get('eve-pdpa-extension.session')).toEqual({
      id: await derivePdpaSessionId(SESSION_KEY, 'session:wrun_H1'),
    })
  })

  it('ends the pdpa session when eve ends the session: its tokens stop resolving', async () => {
    for (const end of ['session.ended']) {
      slots.clear()
      const { guard } = makeGuard()
      const hook = pdpaHook({ guard, sessionKey: SESSION_KEY })
      const first = received('สวัสดี', undefined, 'slack:C1:1800.1')
      await on(hook, 'delivery.consumed')(first.event, first.ctx)
      const sessionId = await derivePdpaSessionId(SESSION_KEY, 'slack:C1:1800.1')
      const out = await guardContent(`โทร ${PHONE}`, { guard, sessionId })
      if (out.blocked) throw new Error('unexpected block')
      const token = out.content.match(TOKEN)?.[0] ?? ''
      expect(await guard.resolve(token, { purpose: 'otp_send', sessionId })).toMatchObject({
        ok: true,
      })
      const done = event(end, {}, 'slack:C1:1800.1')
      await on(hook, end)(done.event, done.ctx)
      expect(await guard.resolve(token, { purpose: 'otp_send', sessionId })).toEqual({
        ok: false,
        reason: 'not_found',
      })
    }
  })

  it('audits every scan without a value or the key', async () => {
    slots.clear()
    const { guard, audit } = makeGuard()
    const { event: e, ctx } = received(`เลขบัตร ${dashed(ID)} โทร ${PHONE} บัตร ${CARD}`)
    await on(pdpaHook({ guard, sessionKey: SESSION_KEY }), 'delivery.consumed')(e, ctx)
    expect(audit.at(-1)).toMatchObject({ type: 'scan', outcome: 'blocked', boundary: 'inbound' })
    expectNoLeak(audit, [ID, PHONE, CARD, SESSION_KEY])
  })
})

describe('pdpaHook — options', () => {
  it('checks options given as an object when it is created, naming no value', () => {
    const { guard } = makeGuard()
    expect(() => pdpaHook({} as never)).toThrow(/createGuard/)
    expect(() => pdpaHook({ guard, sessionKey: '' })).toThrow(TypeError)
    expect(() => pdpaHook({ guard, sessionKey: SESSION_KEY, files: 'drop' as never })).toThrow(
      /files/,
    )
    const short = SESSION_KEY.slice(0, 20)
    let thrown: unknown
    try {
      pdpaHook({ guard, sessionKey: short })
    } catch (error) {
      thrown = error
    }
    expect(thrown).toBeInstanceOf(TypeError)
    expectNoLeak([thrown], [short])
  })

  it('checks options given as a function on the first event, not when it is created', async () => {
    const options = vi.fn(() => ({}) as never)
    const hook = pdpaHook(options)
    expect(options).not.toHaveBeenCalled()
    const { event: e, ctx } = received('สวัสดี')
    await expect(on(hook, 'delivery.consumed')(e, ctx)).rejects.toThrow(/createGuard/)
  })
})

describe('the extension', () => {
  const validate = (value: unknown) => configSchema['~standard'].validate(value)

  it('takes a guard and a session key, and names a wrong field without its value', () => {
    const { guard } = makeGuard()
    expect(validate({ guard, sessionKey: SESSION_KEY })).toEqual({
      value: { guard, sessionKey: SESSION_KEY },
    })
    const bad = validate({ guard: {}, sessionKey: 'short-secret', files: 'drop', polcy: 1 }) as {
      issues: { path: string[]; message: string }[]
    }
    expect(bad.issues.map((i) => i.path[0])).toEqual(['polcy', 'guard', 'sessionKey', 'files'])
    expectNoLeak(bad, ['short-secret'])
  })

  it('binds the mount config, and its hook reads it on the first message', async () => {
    slots.clear()
    const { guard, audit } = makeGuard()
    expect(() => extension({ guard: {} as never, sessionKey: SESSION_KEY })).toThrow(
      /^Invalid extension config: guard/,
    )
    extension({ guard, sessionKey: SESSION_KEY })
    const { event: e, ctx } = received(`บัตร ${CARD}`)
    await on(extensionHook, 'delivery.consumed')(e, ctx)
    expect(ctx.cancel).toHaveBeenCalledOnce()
    expect(audit.at(-1)).toMatchObject({ type: 'scan', outcome: 'blocked' })
  })
})

describe('pdpaHook — a channel nobody wrapped', () => {
  const flagPhones = () =>
    makeGuard(
      definePolicy({
        entitySet: '0.1',
        entities: { PHONE: { action: 'flag' }, EMAIL: { action: 'redact' } },
      }),
    )

  it('reports raw personal data in a recorded message, with the channel and kinds only', async () => {
    slots.clear()
    const { guard } = makeGuard(MASK)
    const reports: unknown[] = []
    const hook = on(
      pdpaHook({ guard, sessionKey: SESSION_KEY, onUnmasked: (i) => void reports.push(i) }),
      'delivery.consumed',
    )
    const { event: e, ctx } = received(
      `โทร ${PHONE} เลขบัตร ${dashed(ID)}`,
      undefined,
      'telegram:12345',
    )
    await hook(e, ctx)
    expect(reports).toEqual([{ channel: 'telegram', entities: ['PHONE', 'TH_NATIONAL_ID'] }])
    expect(ctx.cancel).not.toHaveBeenCalled()
    expectNoLeak(reports, [PHONE, ID])
  })

  it('stays quiet for what a wrapped channel hands eve', async () => {
    slots.clear()
    const { guard } = makeGuard()
    const onUnmasked = vi.fn()
    const sessionId = await derivePdpaSessionId(SESSION_KEY, 'slack:C1:1800.1')
    const out = await guardContent(`โทร ${PHONE} เลขบัตร ${dashed(ID)}`, { guard, sessionId })
    if (out.blocked) throw new Error('unexpected block')
    const { event: e, ctx } = received(out.content, undefined, 'slack:C1:1800.1')
    await on(pdpaHook({ guard, sessionKey: SESSION_KEY, onUnmasked }), 'delivery.consumed')(e, ctx)
    expect(onUnmasked).not.toHaveBeenCalled()
  })

  it('cancels the turn under strict, and names eve’s HTTP channel when there is no address', async () => {
    slots.clear()
    const { guard } = makeGuard(MASK)
    const onUnmasked = vi.fn()
    const { event: e, ctx } = received(`โทร ${PHONE}`)
    await on(
      pdpaHook({ guard, sessionKey: SESSION_KEY, strict: true, onUnmasked }),
      'delivery.consumed',
    )(e, ctx)
    expect(onUnmasked).toHaveBeenCalledWith({ channel: 'eve', entities: ['PHONE'] })
    expect(ctx.cancel).toHaveBeenCalledOnce()
  })

  it('does not count values the policy flags: they pass on purpose', async () => {
    slots.clear()
    const { guard } = flagPhones()
    const onUnmasked = vi.fn()
    const { event: e, ctx } = received(`โทร ${PHONE}`, undefined, 'teams:T1')
    await on(pdpaHook({ guard, sessionKey: SESSION_KEY, onUnmasked }), 'delivery.consumed')(e, ctx)
    expect(onUnmasked).not.toHaveBeenCalled()
  })

  it('without onUnmasked, warns once per channel, with no value in the warning', async () => {
    slots.clear()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { guard } = makeGuard(MASK)
    const hook = on(pdpaHook({ guard, sessionKey: SESSION_KEY }), 'delivery.consumed')
    for (const token of ['discord:A', 'discord:B', 'linear:C']) {
      const { event: e, ctx } = received(`โทร ${PHONE}`, undefined, token)
      await hook(e, ctx)
    }
    const channels = warn.mock.calls.map((c) => String(c[0]).match(/channel "(\w+)"/)?.[1])
    expect(channels).toEqual(['discord', 'linear'])
    expect(String(warn.mock.calls[0]?.[0])).toContain('agent/channels/discord.ts')
    expectNoLeak(warn.mock.calls, [PHONE])
    warn.mockRestore()
  })
})
