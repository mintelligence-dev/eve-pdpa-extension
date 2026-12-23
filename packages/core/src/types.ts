import type { SensitiveLexicon } from './detectors/sensitive.js'
import type { PdpaErrorCode } from './errors.js'

// erasableSyntaxOnly is on, so no enums: const arrays + derived unions instead.

export const ENTITY_TYPES = [
  'TH_NATIONAL_ID',
  'PHONE',
  'EMAIL',
  'BANK_ACCOUNT',
  'CREDIT_CARD',
  'LINE_USER_ID',
  'LICENSE_PLATE',
  'DATE_OF_BIRTH',
  'PASSPORT',
  'PROMPTPAY',
  'ADDRESS',
  'PERSON_NAME',
  // Section 26.
  'HEALTH',
  'RELIGION',
  'ETHNICITY',
  'DISABILITY',
  'CRIMINAL_RECORD',
] as const
export type EntityType = (typeof ENTITY_TYPES)[number]

/**
 * Sensitive data under PDPA section 26. Read from word lists, `HEALTH_LEXICON`,
 * `RELIGION_LEXICON`, `ETHNICITY_LEXICON`, `DISABILITY_LEXICON` and
 * `CRIMINAL_RECORD_LEXICON` by default (see `dictionaries`), and never matched
 * against the allowlist: an allowlist entry has no entity, and "เบาหวาน" allowed
 * for one reason would let every diabetic customer's message through.
 */
export const SECTION_26: ReadonlySet<EntityType> = new Set<EntityType>([
  'HEALTH',
  'RELIGION',
  'ETHNICITY',
  'DISABILITY',
  'CRIMINAL_RECORD',
])

export const ACTIONS = ['redact', 'mask', 'tokenise', 'hash', 'flag', 'block'] as const
export type Action = (typeof ACTIONS)[number]

export const BOUNDARIES = ['inbound', 'prompt', 'tool_input', 'tool_output', 'outbound'] as const
export type Boundary = (typeof BOUNDARIES)[number]

/** Bytes from a cryptographically secure source. See D7. */
export type RandomSource = (byteLength: number) => Uint8Array

/**
 * One point where the normalised text and the original stopped lining up.
 *
 * Stored sparsely rather than as one entry per character: almost every real
 * message drops nothing at all, so `shifts` is usually null and translating an
 * offset costs nothing.
 */
export interface OffsetShift {
  /** First normalised index at which `dropped` applies. */
  readonly at: number
  /** Total original characters removed before that point. */
  readonly dropped: number
}

export interface NormalisedText {
  /** Text the detectors see. Never returned to the caller. */
  readonly text: string
  /** Original input, kept so redaction can rewrite it rather than the folded copy. */
  readonly original: string
  /** null means the two line up 1:1 and no translation is needed. */
  readonly shifts: readonly OffsetShift[] | null
}

export interface Candidate {
  readonly entity: EntityType
  readonly start: number
  readonly end: number
  readonly confidence: number
  readonly detector: string
  /**
   * The entity the sentence says these characters are, when it is not this
   * one. Where both are claimed and the policy acts on them alike, this claim
   * gives way; where the policy hides this one more, it still wins (D19). A
   * phone-shaped run after บัญชี yields to BANK_ACCOUNT, yet stays hidden under
   * a policy that redacts phones and only flags accounts.
   */
  readonly yieldsTo?: EntityType
  /**
   * Sensitive data (section 26) only: the sentence denies it ("ไม่ได้เป็น…")
   * or supposes it ("ถ้าเป็น…"). Such a candidate is capped under the default
   * threshold.
   */
  readonly qualifier?: 'negated' | 'hypothetical'
  /**
   * The value's one form when the detector knows it better than the text does:
   * "น้ำตาลขึ้น" and "DM" are both เบาหวาน. Used by hash and token reuse in
   * place of canonicalValue(). As sensitive as the value.
   */
  readonly canonical?: string
}

export interface DetectContext {
  readonly sessionId: string
  readonly boundary: Boundary
  /**
   * The other side's last message, lowercased, when the caller passed one as
   * `context`. Read for cue words only. D10.11.
   */
  readonly previous?: string
}

export interface Detector {
  readonly id: string
  readonly entities: readonly EntityType[]
  detect(input: NormalisedText, ctx: DetectContext): Candidate[] | Promise<Candidate[]>
}

export interface EntityRule {
  readonly action: Action
  readonly minConfidence?: number
  readonly keep?: 'last4' | 'first2last4'
  readonly ttlSec?: number
  readonly allowedPurposes?: readonly string[]
  /**
   * `tokenise` only: what the customer sees when a token comes back out in an
   * outbound reply. `mask` (default) shows the value as typed with all but the
   * last four characters hidden; `redact` shows the placeholder. D10.1.
   */
  readonly display?: 'mask' | 'redact'
  /**
   * Section 26 only: what to do when the sentence denies it ("ผมไม่ได้เป็น
   * เบาหวาน"). Unset, a denial is not acted on: it is capped
   * under the threshold and counted in `belowThreshold`. `ignore` drops it
   * without counting it. Applies to a reading that is sure of the words and
   * held back only by the denial (confidence 0.6).
   */
  readonly negated?: QualifiedAction
  /** Section 26 only: as `negated`, for a sentence that supposes it ("ถ้าเป็นเบาหวาน…"). */
  readonly hypothetical?: QualifiedAction
}

/**
 * What a policy may do with a section 26 mention the sentence denies or
 * supposes. No tokenise, hash or mask: a token for "เบาหวาน" in "ไม่ได้เป็น
 * เบาหวาน" hands nothing useful back, and no block: stopping a message because
 * the customer said they are not ill goes too far.
 */
export type QualifiedAction = 'redact' | 'flag' | 'ignore'

export interface PolicyInput {
  /** For editors: the path or URL of policy.schema.json. Ignored by the guard. */
  readonly $schema?: string
  readonly entitySet: string
  readonly onUnmapped?: 'redact' | 'flag' | 'ignore'
  readonly entities: Readonly<Partial<Record<EntityType, EntityRule>>>
  readonly allowlist?: { readonly exact?: readonly string[]; readonly pattern?: readonly string[] }
  readonly placeholderLanguage?: 'th' | 'en'
}

declare const compiled: unique symbol

/** Only definePolicy/parsePolicy can produce this. createGuard accepts nothing else. */
export interface CompiledPolicy {
  readonly [compiled]: true
  readonly entitySet: string
  readonly onUnmapped: 'redact' | 'flag' | 'ignore'
  readonly entities: Readonly<Partial<Record<EntityType, EntityRule>>>
  readonly placeholderLanguage: 'th' | 'en'
  /** As written in the policy. Validated at load; guard compiles it once. */
  readonly allowlist: { readonly exact: readonly string[]; readonly pattern: readonly string[] }
  /** Goes into every audit event so a scan can be reproduced. D2. */
  readonly hash: string
}

export interface AuditFinding {
  readonly entity: EntityType
  readonly start: number
  readonly end: number
  readonly confidence: number
  readonly detector: string
  /** The action the policy names. Not applied when `allowlisted` is set. */
  readonly action: Action
  /**
   * What happened to the value, so a reader need not work it out from the
   * other fields:
   *
   *   applied      the action was carried out (for flag: recorded, let through)
   *   allowlisted  let through by the policy's allowlist; the text is as typed
   *   failed       the action could not be carried out — the token store or
   *                the random source refused — so the message was blocked
   *   widened      carried out over a span that grew to cover overlapping
   *                values; tokenise became redact and mask keeps nothing (D18)
   */
  readonly result: 'applied' | 'allowlisted' | 'failed' | 'widened'
  readonly unmapped?: true
  /** Found, but the policy allows this value through. The text was left as is. D1. */
  readonly allowlisted?: true
  /** `tokenise` only: the id written into the text, so a later resolve can be traced back. D2. */
  readonly tokenId?: string
  /** `tokenise` only: the lifetime the policy gave the token. D2. */
  readonly ttlSec?: number
  /**
   * `tokenise` only: the purposes the policy allowed this token to be resolved
   * for, as they stood when it was issued. Lets a reader of the log compare a
   * later `token.resolve` against what was permitted at collection, without
   * finding the policy file the hash points to. Purpose names, never values. D10.6.
   */
  readonly allowedPurposes?: readonly string[]
  /**
   * The action could not be applied because the token store failed — down,
   * full, or refusing. The message was blocked instead (D4). Tells a block the
   * store caused from one the policy asked for. D15.
   */
  readonly failed?: 'token_store'
  /**
   * Section 26 only: the sentence denies ("ไม่ได้เป็น…") or supposes
   * ("ถ้าเป็น…") what was found. Such a finding is acted on only when the
   * policy's `negated` or `hypothetical` rule (or a lowered `minConfidence`)
   * says so. A label, never words from the message.
   */
  readonly qualifier?: 'negated' | 'hypothetical'
}

/** Carries positions and types. Never a real value. D2. */
export interface AuditEvent {
  readonly schemaVersion: '2.2'
  readonly eventId: string
  readonly type: 'scan'
  /** When the event was written: UTC, milliseconds, as Date.prototype.toISOString writes it. */
  readonly timestamp: string
  readonly sessionId: string
  /**
   * The caller's own id for what this event is about — a message id, a tool-call
   * id — copied into the audit event as is, so an investigator can go from the
   * log to the record in the app's own system. Must not itself be personal data.
   * D10.9.
   */
  readonly ref?: string
  readonly boundary: Boundary
  /** The caller passed `context`. Its text is not recorded. D10.11. */
  readonly contextUsed?: true
  readonly policy: { readonly hash: string; readonly entitySet: string }
  readonly engine: {
    readonly version: string
    readonly detectors: readonly string[]
    readonly entitiesSupported: readonly EntityType[]
    readonly nerAvailable: false
  }
  readonly input: { readonly chars: number }
  readonly findings: readonly AuditFinding[]
  readonly degradedDetectors: readonly string[]
  readonly outcome: 'processed' | 'blocked' | 'error'
  /**
   * `blocked` only: the types that stopped the message, in reading order —
   * a `block` rule, or a value whose action failed. Types, never values.
   */
  readonly blockedBy?: readonly EntityType[]
  /**
   * `error` only: why the call threw. A `PdpaError` code, or `unexpected`
   * for anything else. Never the error message, which could quote the input.
   */
  readonly errorCode?: PdpaErrorCode | 'unexpected'
  /**
   * How many candidates of each type a detector found and the threshold
   * dropped, counted only for types the policy acts on. Present only when
   * there were some. Counts, never positions: a reading too weak to act on is
   * not a finding, but how often it happens is what tells you whether to
   * lower `minConfidence`.
   */
  readonly belowThreshold?: Readonly<Partial<Record<EntityType, number>>>
  /**
   * `outbound` only, and only when something was rewritten: each token or hash
   * the model wrote into its reply, in reading order, and what the customer was
   * shown instead. D10.1, D10.8.
   */
  readonly rendered?: readonly RenderedItem[]
  readonly durationMs: number
}

/**
 * One token or hash rewritten in an outbound reply. Never the value, and never
 * the masked form either — only enough to tell normal from suspicious. D10.8.
 *
 *   masked       a token issued to this session, shown as xxx-xxx-7777
 *   placeholder  a token under display: 'redact', or a hash — shown as [เบอร์โทร]
 *   foreign      a token issued to ANOTHER session. Data crossing between chats.
 *   unknown      a token this guard does not hold: forged, expired, or ended
 *   unavailable  the token store could not be asked, so whose it is is not known (D15)
 */
export interface RenderedItem {
  readonly kind: 'token' | 'hash'
  /** The id the model wrote, for a token. Absent for a hash. */
  readonly tokenId?: string
  /** null for foreign, unknown and unavailable: whose data it is not, is not this event's to say. */
  readonly entity: EntityType | null
  readonly as: 'masked' | 'placeholder' | 'foreign' | 'unknown' | 'unavailable'
}

export type ResolveReason =
  | 'not_found'
  | 'session_mismatch'
  | 'expired'
  | 'purpose_not_allowed'
  /** The token store failed. Not a judgement on the token: try again later. D15. */
  | 'store_unavailable'

/**
 * One per resolve attempt, allowed or refused. D2, D6.
 *
 * A refusal is the more valuable record: it shows something asking for a real
 * value outside the purpose it was collected for. Never carries the value, and
 * never echoes the string the caller passed in — only a token id that matched
 * the token format, so a raw number passed by mistake cannot reach the log.
 */
export interface TokenResolveEvent {
  readonly schemaVersion: '2.2'
  readonly eventId: string
  readonly type: 'token.resolve'
  /** When the event was written: UTC, milliseconds, as Date.prototype.toISOString writes it. */
  readonly timestamp: string
  readonly sessionId: string
  /**
   * The caller's own id for what this event is about — a message id, a tool-call
   * id — copied into the audit event as is, so an investigator can go from the
   * log to the record in the app's own system. Must not itself be personal data.
   * D10.9.
   */
  readonly ref?: string
  readonly policy: { readonly hash: string; readonly entitySet: string }
  readonly tokenId: string | null
  readonly entity: EntityType | null
  readonly purpose: string
  readonly caller: string | null
  readonly outcome: 'allowed' | 'denied'
  readonly reason?: ResolveReason
}

/**
 * Once per guard, when it is created: the rules every later event's
 * `policy.hash` stands for. Without it, a hash in the log points at a policy
 * nobody may have kept. D10.7.
 *
 * `allowlist.exact` is written as SHA-256 digests, not the values: the shop's
 * own contact details are often a staff member's, and logs travel further than
 * policy files. A digest still proves which value was listed, given the value.
 * It does not hide a phone number from someone willing to try all of them.
 */
export interface PolicyLoadedEvent {
  readonly schemaVersion: '2.2'
  readonly eventId: string
  readonly type: 'policy.loaded'
  /** When the event was written: UTC, milliseconds, as Date.prototype.toISOString writes it. */
  readonly timestamp: string
  readonly policy: {
    readonly hash: string
    readonly entitySet: string
    readonly onUnmapped: 'redact' | 'flag' | 'ignore'
    readonly placeholderLanguage: 'th' | 'en'
    readonly entities: Readonly<Partial<Record<EntityType, EntityRule>>>
    readonly allowlist: {
      /**
       * `sha256:<hex>` of each value in canonical form, so every way of
       * writing one value gives one digest. The rule is in
       * audit-event.schema.json and `allowlistDigestForm`.
       */
      readonly exact: readonly string[]
      /** `sha256:<hex>` of each pattern exactly as the policy writes it. */
      readonly pattern: readonly string[]
    }
  }
  readonly engine: {
    readonly version: string
    readonly detectors: readonly string[]
    readonly entitiesSupported: readonly EntityType[]
    readonly nerAvailable: false
  }
}

/** Everything that leaves core through `onAudit`. Switch on `type`. */
export type AuditRecord = AuditEvent | TokenResolveEvent | PolicyLoadedEvent

export type AuditSink = (event: AuditRecord) => void

export interface TokenRecord {
  /**
   * What resolve returns as `value`: the canonical form for a number, an email,
   * a plate or a date (`0918887777`, what a tool wants); the text as typed for
   * an address, a name and the section 26 types, whose canonical form only
   * matches repeats (it drops an address's spaces).
   */
  readonly value: string
  /**
   * The value as the customer typed it. Absent from a record written before
   * 0.4; resolve then returns `value` as `typed`.
   */
  readonly typed?: string
  readonly entity: EntityType
  readonly sessionId: string
  readonly purposes: readonly string[]
  readonly expiresAt: number
  /**
   * What an outbound reply shows in place of this token: the value as the
   * customer typed it, masked to the last four. Absent when the rule says
   * `display: 'redact'`. Never the full value. D10.1.
   */
  readonly display?: string
}

export interface TokenStore {
  /** true means processSync may use it. The bundled memory store is sync. */
  readonly sync: boolean
  set(id: string, rec: TokenRecord): void | Promise<void>
  get(id: string): TokenRecord | undefined | Promise<TokenRecord | undefined>
  delete(id: string): void | Promise<void>
  clearSession(sessionId: string): void | Promise<void>
}

/**
 * Where a failure that core caught, rather than threw, came from.
 *
 *   audit_sink   onAudit threw or rejected; the event was lost
 *   token_store  the token store threw or rejected; the message was blocked,
 *                the resolve refused, or the reply's token shown as a placeholder
 */
export interface GuardErrorContext {
  readonly source: 'audit_sink' | 'token_store'
  readonly eventType: AuditRecord['type']
}

export interface GuardStats {
  /**
   * onAudit calls that threw, or returned a Promise that rejected — the latter
   * counted when it rejects, not when the call returns. Each one is an audit
   * event that never arrived. D3.
   */
  readonly auditSinkErrors: number
  /**
   * Token store calls that threw or rejected. Each one blocked a message,
   * refused a resolve, or hid a token in a reply. A rising count is a store
   * that is down or full. D15.
   */
  readonly tokenStoreErrors: number
}

export interface GuardOptions {
  readonly policy: CompiledPolicy
  /**
   * Receives every audit event. Sync: buffer inside it if the destination is
   * async. If it throws, the message is still processed — losing the guard over
   * a logging failure would be worse — but the failure is counted in
   * `guard.stats` and passed to `onError`, never swallowed. D3.
   *
   * Leave it out and the guard warns once that audit is being discarded. Pass
   * `() => {}` to discard on purpose without the warning.
   */
  readonly onAudit?: AuditSink
  /**
   * Told about failures core caught instead of throwing: an onAudit that
   * throws, or a token store that fails (D15). Informational: the message has
   * already been handled. An error thrown from here is ignored, so it cannot
   * turn into a loop.
   */
  readonly onError?: (error: unknown, context: GuardErrorContext) => void
  /**
   * Required only where globalThis.crypto is absent — notably stock Node 18.
   *
   * MUST be cryptographically secure. Passing anything derived from
   * Math.random() makes every token guessable and silently defeats the
   * purpose of the `tokenise` action. core can check the returned length,
   * never the entropy.
   */
  readonly randomSource?: RandomSource
  /**
   * Secret for the `hash` action. Required — and checked at construction —
   * only when the policy uses `hash`. At least 32 bytes; a string counts as its
   * UTF-8 bytes. Generate one with `openssl rand -hex 32`.
   *
   * MUST be random and MUST stay secret. A Thai mobile number has about 10^8
   * possible values, so anyone holding this key can hash every one of them in
   * minutes and reverse every hash this guard has ever produced. A hashed value
   * is pseudonymised, not anonymised, for as long as the key exists. core can
   * check the length, never the randomness.
   */
  readonly hmacKey?: string | Uint8Array
  readonly tokenStore?: TokenStore
  /**
   * Replaces the built-in set entirely rather than adding to it.
   *
   * Passing [] is a guard that detects nothing, which the audit event states
   * plainly in entitiesSupported: a report of "nothing found" must never be
   * readable as "nothing was there".
   */
  readonly detectors?: readonly Detector[]
  /**
   * Word lists for sensitive data (PDPA section 26). Each adds a detector to
   * the set above. Defaults to `[HEALTH_LEXICON, RELIGION_LEXICON, ETHNICITY_LEXICON,
   * DISABILITY_LEXICON, CRIMINAL_RECORD_LEXICON]` (from
   * `@mintelligence/eve-pdpa-core/data`), or to `[]` when `detectors` is given.
   * Pass `[]` to read no section 26 data; pass your own lists to replace them.
   */
  readonly dictionaries?: readonly SensitiveLexicon[]
}

export interface ProcessResult {
  /** Empty when `outcome` is `blocked`. D8.2. */
  readonly text: string
  readonly findings: readonly AuditFinding[]
  readonly outcome: 'processed' | 'blocked'
  /**
   * Entity types that stopped the message, in reading order, each once. Absent
   * unless blocked. Types only — safe to branch on when choosing a reply.
   */
  readonly blockedBy?: readonly EntityType[]
  readonly skippedDetectors: readonly string[]
}

export interface ResolveOptions {
  /** Why the real value is needed. Must be one of the rule's `allowedPurposes`. */
  readonly purpose: string
  /** Who is asking, for the audit trail. Not checked — it is a label, not a credential. */
  readonly caller?: string
  /**
   * The session the token was issued in. Required — the call throws
   * ERR_PDPA_NO_SESSION without it — when the policy tokenises. D10.4.
   */
  readonly sessionId?: string
  /** Copied into the token.resolve event, e.g. the tool-call id. D10.9. */
  readonly ref?: string
}

export type ResolveResult =
  | {
      readonly ok: true
      /** The canonical form for a number, an email, a plate or a date; as typed for the rest. */
      readonly value: string
      /** The value as the customer typed it: spaces, Thai digits and all. */
      readonly typed: string
    }
  | { readonly ok: false; readonly reason: ResolveReason }

export interface ProcessOptions {
  /**
   * The conversation. Required when the policy tokenises — the call throws
   * ERR_PDPA_NO_SESSION without it, because tokens are kept apart by session.
   * Otherwise defaults to 'anonymous'. Written to every audit event as given:
   * a LINE user id here puts a LINE user id in the log. D10.4, D10.5.
   */
  readonly sessionId?: string
  readonly boundary?: Boundary
  /** Copied into the scan event, e.g. the app's message id. D10.9. */
  readonly ref?: string
  /**
   * The other side's last message — for a customer's message, what the shop or
   * the model last said. Detectors that rely on cue words read it, so a reply
   * that is only "123-4-56789-0" after "your account number?" is still found.
   * Never scanned for values, never rewritten, never written to the audit log.
   * The guarded copy is enough: cue words are not personal data. D10.11.
   */
  readonly context?: string
}

export interface Guard {
  processSync(text: string, opts?: ProcessOptions): ProcessResult
  /**
   * processSync, awaited. Runs async detectors too, and works with an async
   * token store (Redis, KV). Use this one in an async handler. D10.2.
   */
  process(text: string, opts?: ProcessOptions): Promise<ProcessResult>
  /**
   * Exchanges a token for its real value, if the purpose is allowed. D6.
   *
   * Access control is holding this guard object — the model only ever sees the
   * token. `purpose` is purpose limitation (PDPA) enforced against the policy
   * and recorded, not a secret: code that holds the guard can name any purpose.
   *
   * A failing token store does not throw: the result is `store_unavailable`,
   * the attempt is audited like any other, and onError is told. D15.
   */
  resolve(token: string, opts: ResolveOptions): Promise<ResolveResult>
  /** As resolve, for a sync token store. Throws ERR_PDPA_ASYNC_STORE otherwise. */
  resolveSync(token: string, opts: ResolveOptions): ResolveResult
  /** Deletes every token issued in the session. Call it when the conversation ends. */
  endSession(sessionId: string): void | Promise<void>
  /** Read it from a health check: a rising auditSinkErrors means audit is being lost. */
  readonly stats: GuardStats
}
