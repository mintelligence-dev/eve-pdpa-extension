import { canonicalValue } from './actions/canonical.js'
import { HASH_ID_PATTERN, hashValue, resolveHmac } from './actions/hash.js'
import { maskValue } from './actions/mask.js'
import {
  createTokeniser,
  DEFAULT_TTL_SEC,
  judge,
  parseTokenId,
  type StoreStep,
} from './actions/tokenise.js'
import { allowlistDigestForm, compileAllowlist } from './allowlist.js'
import type { Hmac } from './crypto/hmac.js'
import { sha256 } from './crypto/sha256.js'
import { CRIMINAL_RECORD_LEXICON } from './data/criminal-record.js'
import { DISABILITY_LEXICON } from './data/disability.js'
import { ETHNICITY_LEXICON } from './data/ethnicity.js'
import { HEALTH_LEXICON } from './data/health.js'
import { RELIGION_LEXICON } from './data/religion.js'
import { BUILTIN_DETECTORS } from './detectors/index.js'
import { createSensitiveDetector, QUALIFIED_CONFIDENCE } from './detectors/sensitive.js'
import { createEngine, type EngineResult } from './engine.js'
import { PdpaError } from './errors.js'
import { normalise, toOriginalSpan } from './normalise.js'
import { actionFor, definePolicy, isCompiledPolicy } from './policy.js'
import { resolveRandomSource, TOKEN_ID_PATTERN, tokenId } from './random.js'
import { type Claim, settleOverlaps } from './settle.js'
import { createMemoryTokenStore } from './tokens/memory-store.js'
import type {
  AuditEvent,
  AuditFinding,
  AuditRecord,
  Boundary,
  DetectContext,
  Guard,
  GuardErrorContext,
  GuardOptions,
  GuardStats,
  NormalisedText,
  PolicyLoadedEvent,
  ProcessOptions,
  ProcessResult,
  RandomSource,
  RenderedItem,
  ResolveOptions,
  ResolveReason,
  ResolveResult,
  TokenRecord,
  TokenResolveEvent,
  TokenStore,
} from './types.js'
import { BOUNDARIES, ENTITY_TYPES, type EntityType, SECTION_26 } from './types.js'
import { VERSION } from './version.js'

const PLACEHOLDER_TH: Readonly<Record<EntityType, string>> = {
  TH_NATIONAL_ID: '[เลขบัตรประชาชน]',
  PHONE: '[เบอร์โทร]',
  EMAIL: '[อีเมล]',
  BANK_ACCOUNT: '[เลขบัญชี]',
  CREDIT_CARD: '[บัตรเครดิต]',
  LINE_USER_ID: '[LINE ID]',
  LICENSE_PLATE: '[ทะเบียนรถ]',
  DATE_OF_BIRTH: '[วันเกิด]',
  PASSPORT: '[พาสปอร์ต]',
  PROMPTPAY: '[พร้อมเพย์]',
  ADDRESS: '[ที่อยู่]',
  PERSON_NAME: '[ชื่อ]',
  HEALTH: '[ข้อมูลสุขภาพ]',
  RELIGION: '[ศาสนา]',
  ETHNICITY: '[เชื้อชาติ]',
  DISABILITY: '[ความพิการ]',
  CRIMINAL_RECORD: '[ประวัติอาชญากรรม]',
}

const PLACEHOLDER_EN: Readonly<Record<EntityType, string>> = {
  TH_NATIONAL_ID: '[thai-national-id]',
  PHONE: '[phone]',
  EMAIL: '[email]',
  BANK_ACCOUNT: '[bank-account]',
  CREDIT_CARD: '[credit-card]',
  LINE_USER_ID: '[line-id]',
  LICENSE_PLATE: '[license-plate]',
  DATE_OF_BIRTH: '[date-of-birth]',
  PASSPORT: '[passport]',
  PROMPTPAY: '[promptpay]',
  ADDRESS: '[address]',
  PERSON_NAME: '[name]',
  HEALTH: '[health]',
  RELIGION: '[religion]',
  ETHNICITY: '[ethnicity]',
  DISABILITY: '[disability]',
  CRIMINAL_RECORD: '[criminal-record]',
}

/** For a token the guard cannot vouch for: not issued here, or not to this session. */
const PLACEHOLDER_UNKNOWN_TH = '[ข้อมูลที่ปิดไว้]'
const PLACEHOLDER_UNKNOWN_EN = '[redacted]'

/**
 * A token as a model may echo it in a reply: bracketed as issued, or with the
 * brackets dropped. The letter guards keep it from matching inside a longer word.
 */
const TOKEN_IN_REPLY = new RegExp(`\\[?(?<![A-Za-z])tok:(${TOKEN_ID_PATTERN})(?![A-Za-z])\\]?`, 'g')

/** A hash placeholder, which is only ever written bracketed and with a known entity. */
const HASH_IN_REPLY = new RegExp(`\\[(${ENTITY_TYPES.join('|')}):${HASH_ID_PATTERN}\\]`, 'g')

/**
 * Something bracketed that starts like a token but is not one a guard issues
 * ("[tok:abc]", a letter dropped or added): shown as a placeholder, never as is.
 */
const BROKEN_TOKEN_IN_REPLY = /\[\s*tok:[^\]\s]{0,40}\s*\]/

/**
 * All three, in one pass: group 1 is a token id, group 2 a hashed entity, and
 * a match with neither is a broken token. Case is ignored: a model rewrites
 * `[tok:…]` as `[TOK:…]` or in capitals (demo test report, 22 Dec, issue 18).
 */
const OUTBOUND_REWRITE = new RegExp(
  `${TOKEN_IN_REPLY.source}|${HASH_IN_REPLY.source}|${BROKEN_TOKEN_IN_REPLY.source}`,
  'gi',
)

const utf8 = new TextEncoder()

function sha256Hex(value: string): string {
  let hex = ''
  for (const b of sha256(utf8.encode(value))) hex += b.toString(16).padStart(2, '0')
  return `sha256:${hex}`
}

/** Everything scan() asks its driver to do: run the detectors, or call the token store. */
type Step =
  { readonly op: 'detect'; readonly input: NormalisedText; readonly ctx: DetectContext } | StoreStep

/**
 * A token store call that threw or rejected, as the drivers hand it back into
 * scan. Lets scan tell a store failure — reported as `token_store` (D15) — from
 * anything else that can fail while issuing a token, such as the random source.
 */
class StoreFailure extends Error {
  readonly original: unknown
  constructor(original: unknown) {
    super('token store failed')
    this.original = original
  }
}

/** Long enough for any id an app would use; short enough that nobody pastes a message in. */
const MAX_REF_LENGTH = 256

/**
 * A ref is the app's pointer into its own records. Checked, not trusted: a
 * wrong type is a bug in the caller, and failing loudly beats an audit event
 * that silently lost the one field that would have found the message.
 */
function checkRef(ref: unknown): string | undefined {
  if (ref === undefined) return undefined
  if (typeof ref !== 'string' || ref.length === 0 || ref.length > MAX_REF_LENGTH) {
    throw new PdpaError(
      'ERR_PDPA_INVALID_INPUT',
      `ref must be a string of 1 to ${MAX_REF_LENGTH} characters`,
    )
  }
  return ref
}

/** Cue words sit near the end of a question; the tail is all a detector needs. */
const MAX_CONTEXT_LENGTH = 500

/**
 * Lowercased once here so detectors compare English cues without folding it
 * again. A wrong type is a caller bug and fails loudly, as `ref` does.
 */
function checkContext(context: unknown): string | undefined {
  if (context === undefined || context === null) return undefined
  if (typeof context !== 'string') {
    throw new PdpaError('ERR_PDPA_INVALID_INPUT', 'context must be a string')
  }
  return context.slice(-MAX_CONTEXT_LENGTH).toLowerCase()
}

/**
 * A boundary outside the five is refused. Taken as written, `'Outbound'` went
 * into the audit event and the reply went out without its tokens turned back
 * into their display (user benchmark, 13 Oct, D20).
 */
function checkBoundary(boundary: unknown): Boundary {
  if (boundary === undefined) return 'inbound'
  if (!(BOUNDARIES as readonly unknown[]).includes(boundary)) {
    throw new PdpaError(
      'ERR_PDPA_INVALID_INPUT',
      `boundary must be one of ${BOUNDARIES.join(', ')}`,
    )
  }
  return boundary as Boundary
}

function nowIso(): string {
  return new Date().toISOString()
}

// Once per process, not per guard: a service builds guards in a loop, and a
// warning repeated on every one is a warning everyone learns to filter out.
let warnedNoAuditSink = false

export function createGuard(options: GuardOptions): Guard {
  const policy = options.policy
  if (!isCompiledPolicy(policy)) {
    throw new PdpaError(
      'ERR_PDPA_INVALID_POLICY',
      'createGuard requires a policy built by definePolicy() or parsePolicy(), used as returned',
    )
  }

  // Resolve the CSPRNG eagerly, but only when the policy actually needs one.
  // Failing at construction beats failing on the first message that matters.
  const needsRandom = Object.values(policy.entities).some((r) => r?.action === 'tokenise')
  let random: RandomSource | null = null
  if (needsRandom) random = resolveRandomSource(options.randomSource)

  // D6: the bundled memory store unless the host plugs in its own.
  const store: TokenStore | null = needsRandom
    ? (options.tokenStore ?? createMemoryTokenStore())
    : null
  const tokeniser = store !== null && random !== null ? createTokeniser(random) : null

  // Same rule for the HMAC key: refuse to build a guard that could not apply
  // its own policy. A key the policy never uses is never touched.
  const needsHmac = Object.values(policy.entities).some((r) => r?.action === 'hash')
  let hmac: Hmac | null = null
  if (needsHmac) hmac = resolveHmac(options.hmacKey)

  const onAudit = options.onAudit
  const onError = options.onError
  let auditSinkErrors = 0
  let tokenStoreErrors = 0

  /**
   * A failure core handled instead of throwing: counted, so a health check can
   * see it, and passed to onError. onError throwing in turn is ignored, so a
   * broken error handler cannot fail the message.
   */
  function report(
    error: unknown,
    source: GuardErrorContext['source'],
    eventType: AuditRecord['type'],
  ): void {
    if (source === 'audit_sink') auditSinkErrors++
    else tokenStoreErrors++
    if (onError === undefined) return
    try {
      onError(error, { source, eventType })
    } catch {}
  }

  // D3: running without a sink is allowed — a first try should not hit a wall —
  // but never silently, because audit nobody kept is a compliance gap.
  if (onAudit === undefined && !warnedNoAuditSink) {
    warnedNoAuditSink = true
    console.warn(
      '[eve-pdpa-extension] createGuard was given no onAudit: audit events are being discarded. ' +
        'Pass onAudit to keep them, or onAudit: () => {} to discard them on purpose.',
    )
  }

  /**
   * The only way an audit event leaves core. A sink that throws does not take
   * the message down with it (D3) — losing the guard over a logging failure
   * would be worse than losing the log line — but it is counted and reported,
   * never swallowed. onError throwing in turn is ignored, so a broken error
   * handler cannot fail the message either.
   *
   * An async sink is not waited for — the sink is sync by contract (D3) — but
   * a Promise it returns is not dropped either: a rejection counts the same as
   * a throw, just later, and never surfaces as an unhandled rejection.
   */
  function emit(event: AuditRecord): void {
    if (onAudit === undefined) return
    const sinkFailed = (error: unknown): void => report(error, 'audit_sink', event.type)
    let returned: unknown
    try {
      returned = onAudit(event)
    } catch (error) {
      sinkFailed(error)
      return
    }
    if (
      typeof returned === 'object' &&
      returned !== null &&
      typeof (returned as PromiseLike<unknown>).then === 'function'
    ) {
      try {
        ;(returned as PromiseLike<unknown>).then(undefined, sinkFailed)
      } catch (error) {
        sinkFailed(error)
      }
    }
  }

  // The engine owns detector failure and async; guard keeps policy, and settles
  // overlaps once the policy has judged each candidate (settle.ts, D18).
  // Its detectorIds and entitiesSupported describe the detectors really loaded,
  // so the audit event cannot claim cover this build does not have.
  // The section 26 lists are read by default. A caller who picks its own detectors picks
  // its word lists too, so `detectors: []` still means a guard that reads nothing.
  const dictionaries =
    options.dictionaries ??
    (options.detectors === undefined
      ? [
          HEALTH_LEXICON,
          RELIGION_LEXICON,
          ETHNICITY_LEXICON,
          DISABILITY_LEXICON,
          CRIMINAL_RECORD_LEXICON,
        ]
      : [])
  const engine = createEngine([
    ...(options.detectors ?? BUILTIN_DETECTORS),
    ...dictionaries.map(createSensitiveDetector),
  ])

  // Compiled once per guard, not per message.
  const allowlist = compileAllowlist(policy.allowlist)

  /**
   * D10.4: a policy that tokenises needs to know whose conversation this is.
   * Defaulting every caller to one shared 'anonymous' session would let one
   * customer's chat resolve another's token, and give the same number from two
   * customers the same token — with nothing to say it was happening. A policy
   * without tokenise has nothing to keep apart, so it still defaults.
   */
  function sessionFor(sessionId: string | undefined, call: string): string {
    if (store !== null && (sessionId === undefined || sessionId === '')) {
      throw new PdpaError(
        'ERR_PDPA_NO_SESSION',
        `${call} needs a sessionId: this policy tokenises, and tokens are kept apart by session. ` +
          'Pass the conversation id, e.g. { sessionId: chat.id }',
      )
    }
    return sessionId ?? 'anonymous'
  }

  // Event ids come from the random source even when the policy does not
  // tokenise. They were the time alone then, and a hundred calls in a busy
  // millisecond shared three ids (user benchmark, 13 Oct, D20). Where no source
  // exists — Node 18 with none passed in — a counter keeps them apart.
  let eventRandom: RandomSource | null = random
  if (eventRandom === null) {
    try {
      eventRandom = resolveRandomSource(options.randomSource)
    } catch {}
  }
  let eventSeq = 0

  function newEventId(startedAt: number): string {
    // An event id only has to be unique enough to tell events apart. If the
    // random source has broken, the message has already been blocked by the
    // action that needed it; recording that must not fail as well.
    if (eventRandom !== null) {
      try {
        return tokenId(eventRandom)
      } catch {}
    }
    eventSeq++
    return `t${startedAt.toString(36)}-${eventSeq.toString(36)}`
  }

  // D10.7: one event that says what this guard's policy hash means, so the log
  // explains itself. Emitted last, once nothing above can still refuse to build.
  if (onAudit !== undefined) {
    const loaded: PolicyLoadedEvent = {
      schemaVersion: '2.2',
      eventId: newEventId(Date.now()),
      type: 'policy.loaded',
      timestamp: nowIso(),
      policy: {
        hash: policy.hash,
        entitySet: policy.entitySet,
        onUnmapped: policy.onUnmapped,
        placeholderLanguage: policy.placeholderLanguage,
        entities: policy.entities,
        allowlist: {
          exact: policy.allowlist.exact.map((e) => sha256Hex(allowlistDigestForm(e))),
          // As written, not canonicalised: a pattern is a rule, but nothing stops
          // a policy writing a staff member's number into one.
          pattern: policy.allowlist.pattern.map((p) => sha256Hex(p)),
        },
      },
      engine: {
        version: VERSION,
        detectors: engine.detectorIds,
        entitiesSupported: engine.entitiesSupported,
        nerAvailable: false,
      },
    }
    emit(loaded)
  }

  /**
   * Shared by resolve and resolveSync once the record is in hand. Writes the
   * audit event for every attempt — allowed or refused — and only ever names a
   * token id that parsed, never the string the caller passed.
   */
  function settle(
    id: string | null,
    rec: TokenRecord | undefined,
    storeFailed: boolean,
    sessionId: string,
    opts: ResolveOptions,
  ): { result: ResolveResult; expired: boolean } {
    const ref = checkRef(opts.ref)
    // A store that could not be asked says nothing about the token: the
    // attempt is refused and recorded like any other, never thrown (D15).
    const reason: ResolveReason | null = storeFailed
      ? 'store_unavailable'
      : id === null
        ? 'not_found'
        : judge(rec, sessionId, opts.purpose, Date.now())

    if (onAudit !== undefined) {
      const event: TokenResolveEvent = {
        schemaVersion: '2.2',
        eventId: newEventId(Date.now()),
        type: 'token.resolve',
        timestamp: nowIso(),
        sessionId,
        ...(ref === undefined ? {} : { ref }),
        policy: { hash: policy.hash, entitySet: policy.entitySet },
        tokenId: id,
        // Only for a record in this session: naming the entity of someone
        // else's token would tell a mismatched caller what it nearly got.
        entity: rec !== undefined && reason !== 'session_mismatch' ? rec.entity : null,
        purpose: opts.purpose,
        caller: opts.caller ?? null,
        outcome: reason === null ? 'allowed' : 'denied',
        ...(reason === null ? {} : { reason }),
      }
      emit(event)
    }

    if (reason !== null) return { result: { ok: false, reason }, expired: reason === 'expired' }
    const held = rec as TokenRecord
    return {
      result: { ok: true, value: held.value, typed: held.typed ?? held.value },
      expired: false,
    }
  }

  /**
   * The whole of processing one message, written once. It yields wherever it
   * needs the outside world — the detectors, the token store — and the driver
   * that runs it decides whether that happens synchronously (processSync) or
   * with await (process). Nothing in here knows which.
   */
  function* scan(
    text: string,
    opts: ProcessOptions | undefined,
  ): Generator<Step, ProcessResult, unknown> {
    const startedAt = Date.now()
    const sessionId = sessionFor(opts?.sessionId, 'process')
    const boundary = checkBoundary(opts?.boundary)
    const ref = checkRef(opts?.ref)
    const previous = checkContext(opts?.context)
    // A null or a number is a caller bug: fail with our code, not a TypeError
    // from deep inside normalise (demo test report, 22 Dec, issue 15).
    if (typeof text !== 'string') {
      throw new PdpaError('ERR_PDPA_INVALID_INPUT', 'text must be a string')
    }

    const norm = normalise(text)

    // Detectors read the folded text; everything after this point works on the
    // ORIGINAL. Rewriting the folded copy would hand the customer back a
    // message with their Thai numerals silently turned into ASCII.
    const ctx: DetectContext =
      previous === undefined ? { sessionId, boundary } : { sessionId, boundary, previous }
    const detected = (yield { op: 'detect', input: norm, ctx }) as EngineResult

    // D18: threshold, action and allowlist are decided for each candidate on
    // its own value, before any overlap is settled. Settled first, a reading
    // the policy was about to drop could take the span from one it would hide.
    // The allowlist comes after the threshold on purpose: a candidate too weak
    // to act on is not a finding, allowlisted or not (D1). The folded slice is
    // what it compares, so ๐๙๑ and 091 are the same digits.
    const claims: Claim[] = []
    // Counted for the audit event: how often a type the policy acts on was
    // read but too weakly to act on. Types the policy ignores are not counted.
    const belowThreshold: Partial<Record<EntityType, number>> = {}
    for (const c of detected.raw) {
      let action = actionFor(policy, c.entity)
      if (action === null) continue
      // A section 26 mention the sentence denies or supposes, when the rule
      // says what to do with one. Only a reading sure of the words and held
      // back by the qualifier alone (QUALIFIED_CONFIDENCE) qualifies; a weaker
      // one is still weak, and goes on to the threshold like any other.
      const chosen =
        c.qualifier !== undefined && c.confidence >= QUALIFIED_CONFIDENCE
          ? policy.entities[c.entity]?.[c.qualifier]
          : undefined
      if (chosen === 'ignore') continue
      if (chosen !== undefined) action = chosen
      else if (c.confidence < (policy.entities[c.entity]?.minConfidence ?? 0.95)) {
        belowThreshold[c.entity] = (belowThreshold[c.entity] ?? 0) + 1
        continue
      }
      const allowlisted =
        !allowlist.isEmpty &&
        !SECTION_26.has(c.entity) &&
        allowlist.allows(c.entity, canonicalValue(c.entity, norm.text.slice(c.start, c.end)))
      claims.push({ ...c, action, allowlisted })
    }

    // Translating after the merge is safe: the map only ever moves offsets
    // forward, so two spans that did not overlap in the folded text cannot
    // start overlapping in the original.
    // The folded slice is kept alongside for hash and token reuse.
    const candidates = settleOverlaps(claims, norm.text.length).map((c) => {
      const [start, end] = toOriginalSpan(norm, c.start, c.end)
      return { ...c, start, end, folded: norm.text.slice(c.start, c.end) }
    })

    const findings: AuditFinding[] = []
    let outcome: 'processed' | 'blocked' = 'processed'
    // Collected right to left like everything else in this loop; put back in
    // reading order when the result is built.
    const blockers: EntityType[] = []

    // Walked right to left: the pieces below are collected from the end.
    const ordered = [...candidates].sort((a, b) => b.start - a.start)
    // Built from pieces and joined once. Splicing each replacement into the
    // whole string copied the message once per value: seconds for a tool
    // output listing thousands of customers.
    const original = norm.original
    const pieces: string[] = []
    let cursor = original.length

    for (const c of ordered) {
      const rule = policy.entities[c.entity]
      // A span widened over other values hands nothing back (D18): the token
      // would return them to whoever may resolve this one.
      const action = c.widened && c.action === 'tokenise' ? 'redact' : c.action

      let finding: AuditFinding = {
        entity: c.entity,
        start: c.start,
        end: c.end,
        confidence: c.confidence,
        detector: c.detector,
        action,
        result: c.widened ? 'widened' : 'applied',
        ...(rule === undefined ? { unmapped: true as const } : {}),
        ...(c.qualifier === undefined ? {} : { qualifier: c.qualifier }),
      }

      // D1: found, and allowed through. Reported so the audit shows the value
      // was seen and deliberately let pass, rather than never found at all.
      if (c.allowlisted) {
        findings.push({ ...finding, result: 'allowlisted', allowlisted: true })
        continue
      }

      const placeholder =
        policy.placeholderLanguage === 'en' ? PLACEHOLDER_EN[c.entity] : PLACEHOLDER_TH[c.entity]

      let replacement: string | null = null
      if (action === 'redact') {
        replacement = placeholder
      } else if (action === 'mask') {
        // Widened, it keeps nothing: the last four may be another value's (D18).
        replacement = maskValue(original.slice(c.start, c.end), c.widened ? undefined : rule?.keep)
      } else if (action === 'tokenise') {
        // onUnmapped cannot be tokenise, so a tokenise finding always has a rule.
        if (tokeniser === null || rule === undefined) {
          throw new TypeError('unreachable: tokenise without a tokeniser or rule')
        }
        try {
          // Taken from the span as typed, before it is replaced, so an
          // outbound reply can show ๐๙๑-๘๘๘-๗๗๗๗ as xxx-xxx-๗๗๗๗ (D10.1).
          const display =
            rule.display === 'redact'
              ? undefined
              : maskValue(original.slice(c.start, c.end), 'last4')
          const id = yield* tokeniser.issue(
            sessionId,
            c.entity,
            c.canonical ?? canonicalValue(c.entity, c.folded),
            rule,
            display,
            original.slice(c.start, c.end),
          )
          replacement = `[tok:${id}]`
          finding = {
            ...finding,
            tokenId: id,
            ttlSec: rule.ttlSec ?? DEFAULT_TTL_SEC,
            allowedPurposes: [...(rule.allowedPurposes ?? [])],
          }
        } catch (error) {
          // D4 level 2: the store refused (full, or broken), or the random
          // source did. The value was found and cannot be hidden the way the
          // policy asked, so the message stops rather than going out with the
          // raw value in it. A store failure is also reported and marked on the
          // finding: otherwise a store that is down blocks every message with
          // a phone number in it and nothing says why (D15).
          finding = { ...finding, result: 'failed' }
          if (error instanceof StoreFailure) {
            report(error.original, 'token_store', 'scan')
            finding = { ...finding, failed: 'token_store' }
          }
          outcome = 'blocked'
          blockers.push(c.entity)
        }
      } else if (action === 'block') {
        outcome = 'blocked'
        blockers.push(c.entity)
      } else if (action === 'flag') {
        // Correct as written, not unfinished: flag means the value reaches the
        // model and only the finding records that it did.
        replacement = null
      } else {
        // hash — the only action left. Reads the canonical value, not the
        // span as typed, so every way of writing one number gives one hash.
        if (hmac === null) throw new TypeError('unreachable: hash without an HMAC key')
        replacement = hashValue(hmac, c.entity, c.canonical ?? canonicalValue(c.entity, c.folded))
      }

      if (replacement !== null) {
        pieces.push(original.slice(c.end, cursor), replacement)
        cursor = c.start
      }

      findings.push(finding)
    }

    findings.reverse()
    // Collected right to left; reported in reading order, each type once.
    const blockedBy = [...new Set([...blockers].reverse())]
    pieces.push(original.slice(0, cursor))
    let out = pieces.reverse().join('')

    // D10.1: a reply on its way to the customer must not carry a token or a
    // hash they cannot read. Tokens issued to this session come back masked;
    // anything else — another session's token, an unknown one, a hash —
    // becomes a placeholder. The full value is never written back.
    // Each rewrite is recorded, not just counted (D10.8): a token from another
    // chat in this reply is the one finding here that someone must look at.
    const rendered: RenderedItem[] = []
    if (boundary === 'outbound' && outcome === 'processed') {
      const th = policy.placeholderLanguage !== 'en'
      const unknownText = th ? PLACEHOLDER_UNKNOWN_TH : PLACEHOLDER_UNKNOWN_EN
      // One pass over both shapes, so the list comes out in reading order.
      // Matches are collected first and the store is asked about each token
      // in turn, because a store call cannot be made from inside replace().
      let rewritten = ''
      let at = 0
      for (const m of out.matchAll(OUTBOUND_REWRITE)) {
        const [whole, id, hashedAs] = m as unknown as [
          string,
          string | undefined,
          string | undefined,
        ]
        const hashed = hashedAs?.toUpperCase() as EntityType | undefined
        rewritten += out.slice(at, m.index)
        at = (m.index ?? 0) + whole.length
        if (id === undefined && hashed === undefined) {
          // Not recorded in `rendered`: it holds no id this guard issued, and
          // the event never carries text the model wrote.
          rewritten += unknownText
          continue
        }
        if (hashed !== undefined) {
          rendered.push({ kind: 'hash', entity: hashed, as: 'placeholder' })
          rewritten += th ? PLACEHOLDER_TH[hashed] : PLACEHOLDER_EN[hashed]
          continue
        }
        const tokenId = (id as string).toLowerCase()
        let rec: TokenRecord | undefined
        let unavailable = false
        if (store !== null) {
          try {
            rec = (yield { op: 'get', id: tokenId }) as TokenRecord | undefined
          } catch (error) {
            // A store that cannot answer cannot vouch for the token either.
            // The customer gets the placeholder, never the token text, and the
            // event says the store failed rather than the token being unknown.
            report(error instanceof StoreFailure ? error.original : error, 'token_store', 'scan')
            unavailable = true
          }
        }
        if (unavailable) {
          rendered.push({ kind: 'token', tokenId, entity: null, as: 'unavailable' })
          rewritten += unknownText
        } else if (rec === undefined) {
          rendered.push({ kind: 'token', tokenId, entity: null, as: 'unknown' })
          rewritten += unknownText
        } else if (rec.sessionId !== sessionId) {
          rendered.push({ kind: 'token', tokenId, entity: null, as: 'foreign' })
          rewritten += unknownText
        } else if (rec.expiresAt <= Date.now()) {
          // Expired but not yet swept from the store: the guard no longer holds
          // it for anyone, so it reads as one it does not hold (D20).
          rendered.push({ kind: 'token', tokenId, entity: null, as: 'unknown' })
          rewritten += unknownText
        } else if (rec.display !== undefined) {
          rendered.push({ kind: 'token', tokenId, entity: rec.entity, as: 'masked' })
          rewritten += rec.display
        } else {
          rendered.push({ kind: 'token', tokenId, entity: rec.entity, as: 'placeholder' })
          rewritten += th ? PLACEHOLDER_TH[rec.entity] : PLACEHOLDER_EN[rec.entity]
        }
      }
      out = rewritten + out.slice(at)
    }

    if (onAudit !== undefined) {
      // Built only when someone will receive it.
      const event: AuditEvent = {
        schemaVersion: '2.2',
        eventId: newEventId(startedAt),
        type: 'scan',
        timestamp: nowIso(),
        sessionId,
        ...(ref === undefined ? {} : { ref }),
        boundary,
        ...(previous === undefined ? {} : { contextUsed: true as const }),
        policy: { hash: policy.hash, entitySet: policy.entitySet },
        engine: {
          version: VERSION,
          detectors: engine.detectorIds,
          entitiesSupported: engine.entitiesSupported,
          nerAvailable: false,
        },
        input: { chars: text.length },
        findings,
        ...(Object.keys(belowThreshold).length === 0 ? {} : { belowThreshold }),
        degradedDetectors: detected.degradedDetectors,
        outcome,
        ...(outcome === 'blocked' ? { blockedBy } : {}),
        ...(rendered.length === 0 ? {} : { rendered }),
        durationMs: Date.now() - startedAt,
      }
      emit(event)
    }

    if (outcome === 'blocked') {
      // D8.2: a blocked message returns no text at all, not the redacted text.
      // Protection that depends on every caller remembering to check `outcome`
      // is protection that disappears the day someone is in a hurry. What the
      // caller gets instead is the reason — entity types only, never a value.
      return {
        text: '',
        findings,
        outcome,
        blockedBy,
        skippedDetectors: detected.skippedDetectors,
      }
    }

    return { text: out, findings, outcome, skippedDetectors: detected.skippedDetectors }
  }

  /**
   * A call that throws is on record too, as outcome "error": the schema has
   * had it from the start and nothing wrote it, so a refused call left no trace
   * at all (user benchmark, 13 Oct, D20). Only what can be written truthfully
   * goes in — no text, no values, and no event at all when the boundary itself
   * was the mistake, since the event could not say where the call was made.
   */
  function recordError(
    text: unknown,
    opts: ProcessOptions | undefined,
    startedAt: number,
    error: unknown,
  ): void {
    if (onAudit === undefined) return
    let boundary: Boundary
    try {
      boundary = checkBoundary(opts?.boundary)
    } catch {
      return
    }
    let ref: string | undefined
    try {
      ref = checkRef(opts?.ref)
    } catch {}
    const given = opts?.sessionId
    const event: AuditEvent = {
      schemaVersion: '2.2',
      eventId: newEventId(startedAt),
      type: 'scan',
      timestamp: nowIso(),
      sessionId: typeof given === 'string' && given !== '' ? given : 'anonymous',
      ...(ref === undefined ? {} : { ref }),
      boundary,
      policy: { hash: policy.hash, entitySet: policy.entitySet },
      engine: {
        version: VERSION,
        detectors: engine.detectorIds,
        entitiesSupported: engine.entitiesSupported,
        nerAvailable: false,
      },
      input: { chars: typeof text === 'string' ? text.length : 0 },
      findings: [],
      degradedDetectors: [],
      outcome: 'error',
      // The code only: an error's message may quote the input.
      errorCode: error instanceof PdpaError ? error.code : 'unexpected',
      durationMs: Date.now() - startedAt,
    }
    emit(event)
  }

  /** Runs scan to completion, performing each step synchronously. */
  function driveSync<T>(gen: Generator<Step, T, unknown>): T {
    let next = gen.next()
    while (!next.done) {
      let value: unknown
      try {
        value = stepSync(next.value)
      } catch (error) {
        next = gen.throw(error)
        continue
      }
      next = gen.next(value)
    }
    return next.value
  }

  function stepSync(step: Step): unknown {
    if (step.op === 'detect') return engine.runSync(step.input, step.ctx)
    // processSync refused an async store up front, so these return plain values.
    if (store === null) throw new TypeError('unreachable: store step without a store')
    try {
      if (step.op === 'get') return store.get(step.id)
      return store.set(step.id, step.rec)
    } catch (error) {
      throw new StoreFailure(error)
    }
  }

  /** Runs scan to completion, awaiting each step. */
  async function driveAsync<T>(gen: Generator<Step, T, unknown>): Promise<T> {
    let next = gen.next()
    while (!next.done) {
      let value: unknown
      try {
        value = await stepAsync(next.value)
      } catch (error) {
        next = gen.throw(error)
        continue
      }
      next = gen.next(value)
    }
    return next.value
  }

  async function stepAsync(step: Step): Promise<unknown> {
    if (step.op === 'detect') return engine.run(step.input, step.ctx)
    if (store === null) throw new TypeError('unreachable: store step without a store')
    try {
      if (step.op === 'get') return await store.get(step.id)
      return await store.set(step.id, step.rec)
    } catch (error) {
      throw new StoreFailure(error)
    }
  }

  return {
    get stats(): GuardStats {
      return { auditSinkErrors, tokenStoreErrors }
    },

    async resolve(token, opts): Promise<ResolveResult> {
      const sessionId = sessionFor(opts.sessionId, 'resolve')
      const id = parseTokenId(token)
      let rec: TokenRecord | undefined
      let storeFailed = false
      if (id !== null && store !== null) {
        try {
          rec = await store.get(id)
        } catch (error) {
          report(error, 'token_store', 'token.resolve')
          storeFailed = true
        }
      }
      const { result, expired } = settle(id, rec, storeFailed, sessionId, opts)
      // D6: an expired token is deleted the moment it is asked for. It has
      // already been refused, so a store that fails here only gets reported.
      if (expired && id !== null && store !== null) {
        try {
          await store.delete(id)
        } catch (error) {
          report(error, 'token_store', 'token.resolve')
        }
      }
      return result
    },

    resolveSync(token, opts): ResolveResult {
      if (store !== null && !store.sync) {
        throw new PdpaError(
          'ERR_PDPA_ASYNC_STORE',
          'resolveSync needs a sync token store; this guard has an async one — use resolve',
        )
      }
      const sessionId = sessionFor(opts.sessionId, 'resolveSync')
      const id = parseTokenId(token)
      let rec: TokenRecord | undefined
      let storeFailed = false
      if (id !== null && store !== null) {
        try {
          rec = store.get(id) as TokenRecord | undefined
        } catch (error) {
          report(error, 'token_store', 'token.resolve')
          storeFailed = true
        }
      }
      const { result, expired } = settle(id, rec, storeFailed, sessionId, opts)
      if (expired && id !== null && store !== null) {
        try {
          store.delete(id)
        } catch (error) {
          report(error, 'token_store', 'token.resolve')
        }
      }
      return result
    },

    endSession(sessionId) {
      tokeniser?.forgetSession(sessionId)
      return store?.clearSession(sessionId)
    },

    processSync(text, opts): ProcessResult {
      const startedAt = Date.now()
      try {
        // D6: never skip tokenise and carry on — that would let the value
        // through under a policy that said to hide it.
        if (store !== null && !store.sync) {
          throw new PdpaError(
            'ERR_PDPA_ASYNC_STORE',
            'this policy tokenises and the token store is async; processSync cannot wait for it — use process',
          )
        }
        return driveSync(scan(text, opts))
      } catch (error) {
        recordError(text, opts, startedAt, error)
        throw error
      }
    },

    // Same rules as processSync. Also runs async detectors, which processSync
    // can only report as skipped, and waits on an async token store.
    process(text, opts): Promise<ProcessResult> {
      const startedAt = Date.now()
      return driveAsync(scan(text, opts)).catch((error: unknown) => {
        recordError(text, opts, startedAt, error)
        throw error
      })
    },
  }
}

export { definePolicy, ENTITY_TYPES }
