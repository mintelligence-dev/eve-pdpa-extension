/**
 * The outbound side, for every channel at once. eve's built-in channels post
 * what the model wrote from handlers on their `adapter`, one per session event
 * type (`content.completed`, `call.requested`, ...). withPdpaGuard replaces
 * each of those that carries text in its event with one that masks the text
 * first and then calls the channel's own handler with the masked copy: a token
 * becomes its display form (`xxx-xxx-7777`), a token from another chat or one
 * the guard does not hold becomes `[ข้อมูลที่ปิดไว้]`, and text that holds data
 * the policy blocks is replaced by a notice.
 *
 * Since eve 1.0 some handlers build what they post from the session record
 * (`ctx.view`) rather than from their event: approval and question cards,
 * task cards, a status listing the work in progress. The record holds only
 * what the inbound guard, the tool guards and the model guard let through, so
 * no personal data is there to leak. A token the policy issued is, though, and
 * such a handler would show it as `[tok:…]`: withPdpaGuard refuses a
 * tokenising policy on those channels unless `allowRawTokensInOutput` is set.
 *
 * Streamed fragments (`content.delta`) are dropped: a phone number split across
 * two of them cannot be found in either. The channel posts the reply whole when
 * it completes.
 *
 * Every handler key must be known here, one way or another. A handler for an
 * event this file does not list — one a later eve adds — fails the check, so a
 * new kind of post never goes out unmasked unnoticed.
 *
 * `adapter` is not in eve's documentation (1.5.0). packages/eve/test/outbound-eve.test.ts
 * runs it under the real runtime, and a release of eve that changes it fails there.
 *
 * A handler that throws is logged and dropped by eve: if the guard cannot
 * answer — the token store is down — nothing is posted.
 */
import { createRequire } from 'node:module'
import type { Guard } from '@mintelligence/eve-pdpa-core'
import { PdpaConfigError } from './errors.js'
import { type Language, outboundBlockedReason } from './reason.js'
import { currentPdpaSessionId } from './session-state.js'

export interface OutboundOptions {
  readonly guard: Guard
  readonly sessionKey: string
  readonly language: Language
}

type Mask = (text: string) => Promise<string>
type Rewrite = (data: any, mask: Mask) => Promise<any>
type Handler = (event: any, ctx: any) => unknown

const isObject = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null

/** One at a time, in order: the audit trail reads in the order the person would. */
async function each<T, R>(items: readonly T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = []
  for (const item of items) out.push(await fn(item))
  return out
}

/** Every string inside `value`, masked; the shape stays. */
async function strings(value: unknown, mask: Mask): Promise<unknown> {
  if (typeof value === 'string') return value === '' ? value : mask(value)
  if (Array.isArray(value)) return each(value, (v) => strings(v, mask))
  if (isObject(value)) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = await strings(v, mask)
    return out
  }
  return value
}

/** `data[field]`, masked, when it is text. */
const text =
  (field: string): Rewrite =>
  async (data, mask) =>
    typeof data?.[field] === 'string' && data[field] !== ''
      ? { ...data, [field]: await mask(data[field]) }
      : data

/** What a question or an approval asks: its prompt, title and choices. */
async function request(r: Record<string, any>, mask: Mask): Promise<Record<string, unknown>> {
  const next: Record<string, unknown> = { ...r }
  for (const field of ['prompt', 'title'] as const) {
    if (typeof r[field] === 'string' && r[field] !== '') next[field] = await mask(r[field])
  }
  if (Array.isArray(r.options)) {
    next.options = await each(r.options, async (o) => {
      if (!isObject(o)) return o
      const choice: Record<string, unknown> = { ...o }
      if (typeof o.label === 'string' && o.label !== '') choice.label = await mask(o.label)
      if (typeof o.description === 'string' && o.description !== '') {
        choice.description = await mask(o.description)
      }
      return choice
    })
  }
  return next
}

/** An error's free text: its message and the hint shown with it. */
async function errorInfo(error: unknown, mask: Mask): Promise<unknown> {
  if (!isObject(error)) return error
  const next: Record<string, unknown> = { ...error }
  if (typeof error.message === 'string' && error.message !== '')
    next.message = await mask(error.message)
  if (typeof error.hint === 'string' && error.hint !== '') next.hint = await mask(error.hint)
  return next
}

const withError: Rewrite = async (data, mask) =>
  isObject(data?.error) ? { ...data, error: await errorInfo(data.error, mask) } : data

/** Handlers rewritten before they run: their event carries text a person reads. */
const REWRITES: Readonly<Record<string, Rewrite>> = {
  // The reply, the narration before a tool call (shown as a status), reasoning.
  'content.completed': async (data, mask) => {
    let next = data
    if (typeof data?.value === 'string' && data.value !== '') {
      next = { ...next, value: await mask(data.value) }
    }
    if (typeof data?.fallbackText === 'string' && data.fallbackText !== '') {
      next = { ...next, fallbackText: await mask(data.fallbackText) }
    }
    return next
  },
  // A tool's label is built from its input; the input itself is shown by some.
  'call.requested': async (data, mask) => {
    if (!isObject(data)) return data
    const next: Record<string, unknown> = { ...data }
    const capability = data.capability
    if (isObject(capability) && typeof capability.label === 'string' && capability.label !== '') {
      next.capability = { ...capability, label: await mask(capability.label) }
    }
    if (data.input !== undefined) next.input = await strings(data.input, mask)
    return next
  },
  'call.progress': text('label'),
  // What a question or an approval asks, its choices, and the input of the call
  // it gates. A sign-in's link and code are left alone: they are not personal
  // data, and a masked one would not work.
  'interaction.opened': async (data, mask) => {
    if (!isObject(data)) return data
    const next: Record<string, unknown> = { ...data }
    if (isObject(data.request)) next.request = await request(data.request, mask)
    const call = isObject(data.origin) ? data.origin.call : undefined
    if (isObject(call) && call.input !== undefined) {
      next.origin = { ...data.origin, call: { ...call, input: await strings(call.input, mask) } }
    }
    return next
  },
  // How it ended, with a typed answer shown back on the card.
  'interaction.settled': async (data, mask) =>
    isObject(data?.response) ? { ...data, response: await strings(data.response, mask) } : data,
  'turn.settled': async (data, mask) => {
    const next = await withError(data, mask)
    return Array.isArray(next?.reply) ? { ...next, reply: await strings(next.reply, mask) } : next
  },
  'session.ended': withError,
}

/** Handlers left out: what they post cannot be scanned whole. */
const DROPPED: ReadonlySet<string> = new Set(['content.delta'])

/**
 * Handlers that post nothing from their event, or only what they read from the
 * session record (`ctx.view`): cards for approvals, questions and tasks, and
 * statuses naming the work in progress. Run as they are.
 * `interaction.opened` and `interaction.settled` are rewritten above, for a
 * channel that posts from their events, and also read the record.
 */
const FROM_RECORD: ReadonlySet<string> = new Set([
  'interaction.opened',
  'interaction.settled',
  'response.admitted',
  'response.settled',
  'committed',
  'turn.started',
  'turn.paused',
  'model.started',
  'model.settled',
  'call.settled',
])

/** Adapter keys that are not outbound handlers. `deliver` is inbound and runs after withPdpaGuard's own masking. */
const NOT_HANDLERS: ReadonlySet<string> = new Set([
  'kind',
  'state',
  'fetchFile',
  'uploadPolicy',
  'instrumentation',
  'createAdapterContext',
  'deliver',
])

function eveVersion(): string {
  try {
    return (createRequire(import.meta.url)('eve/package.json') as { version: string }).version
  } catch {
    return 'unknown'
  }
}

function handlerKeys(adapter: object): string[] {
  return Object.entries(adapter)
    .filter(([k, v]) => typeof v === 'function' && !NOT_HANDLERS.has(k))
    .map(([k]) => k)
}

export interface AdapterCheck {
  /** The policy issues tokens. */
  readonly tokenises: boolean
  /** The owner accepts that cards built from the session record show tokens as they are. */
  readonly allowRawTokensInOutput: boolean
}

/**
 * Refuses an adapter this package cannot vouch for:
 *
 * - one with a handler for an event not listed here — a later eve's — whose
 *   posts would leave unmasked;
 * - one that builds posts from the session record, under a policy that
 *   tokenises, unless the owner allowed raw tokens in its output.
 */
export function checkAdapter(adapter: object, check: AdapterCheck): void {
  const handlers = handlerKeys(adapter)
  const unknown = handlers.filter((k) => !(k in REWRITES) && !DROPPED.has(k) && !FROM_RECORD.has(k))
  if (unknown.length > 0) {
    throw new PdpaConfigError(
      'ERR_PDPA_EVE_ADAPTER',
      `withPdpaGuard: this channel posts through events this package cannot mask (${unknown.join(', ')}), so its replies would leave unmasked. Found eve ${eveVersion()}; @mintelligence/eve-pdpa supports eve 1.5 and later 1.x releases with the same events.`,
    )
  }
  const fromRecord = handlers.filter((k) => FROM_RECORD.has(k))
  if (check.tokenises && !check.allowRawTokensInOutput && fromRecord.length > 0) {
    throw new PdpaConfigError(
      'ERR_PDPA_EVE_ADAPTER',
      `withPdpaGuard: this policy tokenises, and this channel builds some posts from the session record (${fromRecord.join(', ')}): approval, question and task cards would show a token such as [tok:…] as it is. Use a policy that masks instead, or pass allowRawTokensInOutput: true to accept it.`,
    )
  }
}

/**
 * The adapter with a masking handler in place of each handler of an event
 * that carries text, and no handler for streamed fragments. Every other key
 * is copied as it is.
 */
export function guardAdapter<A extends object>(adapter: A, options: OutboundOptions): A {
  const { guard, sessionKey, language } = options
  const source = adapter as Record<string, unknown>
  const guarded: Record<string, unknown> = { ...source }
  let changed = false
  for (const type of DROPPED) {
    if (typeof source[type] !== 'function') continue
    changed = true
    delete guarded[type]
  }
  for (const [type, rewrite] of Object.entries(REWRITES)) {
    const original = source[type]
    if (typeof original !== 'function') continue
    changed = true
    guarded[type] = async (event: any, ctx: any) => {
      const sessionId = await currentPdpaSessionId(sessionKey, ctx.session.id)
      const mask: Mask = async (value) => {
        const out = await guard.process(value, { sessionId, boundary: 'outbound' })
        return out.outcome === 'blocked' ? outboundBlockedReason(language) : out.text
      }
      const data = await rewrite(event?.data, mask)
      return (original as Handler).call(
        adapter,
        data === event?.data ? event : { ...event, data },
        ctx,
      )
    }
  }
  // Nothing here posts text: hand back the channel's own adapter.
  return changed ? (guarded as A) : adapter
}
