import { toOriginalSpan } from '../normalise.js'
import type { Candidate, DetectContext, Detector, NormalisedText } from '../types.js'
import {
  ACCOUNT_NAME_WORDS,
  ACCOUNT_NAMES,
  answersAccountCue,
  hasAccountCue,
  writesAccountShort,
} from './bank-account.js'
import { isAsciiDigit, isAsciiLetter, isIsolated } from './boundary.js'
import {
  containsAny,
  containsWord,
  contextWindow,
  continuesList,
  isAnswer,
  keyedAsTime,
  linkReader,
  previousHasCue,
} from './context.js'
import { digitsIn, isBareDash, opensValue, readingEnd, SEPARATOR_SOURCE } from './digit-run.js'

/**
 * Finding a phone number takes two passes (D17).
 *
 * The first is loose: groups of digits joined by anything people put between
 * them — the separators every digit detector reads (`digit-run.ts`), and the
 * bracket closing an area code, which only a phone has. The second is
 * strict: drop the separators, read the digits against the Thai numbering plan,
 * and score what is left. A loose first pass on its own would take every dotted
 * date; a strict one on its own misses every number not typed the way its
 * author types them. No checksum exists, so the prefix, the length and the
 * sentence carry the whole decision.
 */
/**
 * A dash and then a line break: "091-888-\n7777", a number the chat bubble
 * wrapped after the dash, or one typed so to slip past a filter (demo test
 * report, 22 Dec, issue 9). Read only with a phone word before it; see
 * `wrapped` in detect.
 */
const WRAPPED_DASH = '[-‐-―−] ?\\r?\\n ?'
const RUN = new RegExp(`[+(]?\\d+(?:(?:\\)[ -]?|${WRAPPED_DASH}|${SEPARATOR_SOURCE})\\d+)*`, 'g')

/** What sits between two digit groups of a run. */
const SEPARATOR = new RegExp(`\\)[ -]?|${WRAPPED_DASH}|${SEPARATOR_SOURCE}`, 'g')

/** Words that make a run of digits a phone number rather than a reference. */
const PHONE_CUES = [
  'เบอร์',
  'โทร',
  'มือถือ',
  'ติดต่อ',
  'tel',
  'phone',
  'mobile',
  'sms',
  'otp',
  // The field a telco's tools name the number with, "topup(msisdn=66616699461)":
  // tool output carries no other word for it (user benchmark, 14 Oct, D20).
  'msisdn',
  // A WhatsApp link is a phone number: "wa.me/66812345678" (blind test, 23 Dec).
  'wa.me',
]

/**
 * Words that make the same run an account number instead.
 *
 * A ten-digit run under the word บัญชี is claimed by the bank-account detector
 * too. This detector used to stand down so the audit event would name the
 * account, which left the number in the clear under a policy that redacts
 * phones and only flags accounts — and a PromptPay account is a phone number.
 * It now claims the run and yields to BANK_ACCOUNT: the account names it when
 * the policy treats both alike, the stricter action wins when it does not (D19).
 */
const ACCOUNT_CUES = [...ACCOUNT_NAMES, 'ธนาคาร', 'โอนเงิน']
const ACCOUNT_CUE_WORDS = [...ACCOUNT_NAME_WORDS, 'bank']

/** The words above, and บช standing alone as the bank detector reads it (D20). */
function namesAccount(window: string): boolean {
  return (
    containsAny(window, ACCOUNT_CUES) ||
    containsWord(window, ACCOUNT_CUE_WORDS) ||
    writesAccountShort(window)
  )
}

/**
 * The grouping a passbook prints, 3-1-5-1, which no Thai phone number is
 * written in. "โอนคืนเข้า 086-1-59417-2" was read as a mobile because 086 is a
 * mobile prefix (user benchmark, 14 Oct, D20). In this grouping any account
 * cue the bank-account detector reads — a transfer, a bank's name — makes the
 * run an account, and the reading yields to it even beside a phone cue. In any
 * other grouping only the words above do: a PromptPay transfer goes to a phone
 * number, so "โอนเข้า 0812345678" stays a phone.
 */
const PASSBOOK_GROUPING = '3-1-5-1'

/**
 * Words that make a number with no leading 0 an order or case number.
 *
 * Only read for the shapes that need a cue to be a phone at all. "ไม่ต้องให้
 * เบอร์ค่ะ แจ้งเลขออเดอร์ 918887777" has a phone cue and is not a phone.
 */
const REFERENCE_CUES = ['ออเดอร์', 'order', 'คำสั่งซื้อ', 'อ้างอิง', 'เคส', 'พัสดุ', 'tracking']

/**
 * A parcel, order or reference word right before the number, with only a
 * "no.", "#" or ":" between: "เลขพัสดุ 0956318274", "order #0812345678". It
 * names the number whatever its shape (demo test report, 22 Dec, issue 1).
 */
const NAMED_AS_REFERENCE =
  /(?:ออเดอร์|order|คำสั่งซื้อ|ใบสั่งซื้อ|อ้างอิง|เคส|พัสดุ|tracking|ref|invoice|receipt|ใบแจ้งหนี้|ใบเสร็จ|sku|รหัสสินค้า|product|item|สัญญา|contract|กรมธรรม์|เลขที่รายการ|p\.?o\.?(?=\s*(?:no\.?|number|#)))(?:[\s_\-]*(?:(?:no\.?|number|id|code)\b|เลขที่))?[\s#:.\-"']*$/i

/** Letters typed glued to a number that are a phone word: "tel0918887777", "Tel-0918…". */
const PHONE_WORD_BEFORE = /(?:tel|phone|mobile|mob|call|ph|line)\.?$/i

/**
 * True when the number is part of a code: letters glued to it ("TH0956318274",
 * "KEX0812345678", "0918887777TH"), or joined by a dash ("TS-0918887777-BLK").
 * A tracking number, a SKU or a product code, not a number to call (demo test
 * report, 22 Dec, issue 1). Not a phone word glued before it ("tel0918887777"),
 * and not the letter O typed for a leading 0 (`widen`).
 */
function inCode(text: string, start: number, end: number, prefix: Prefix): boolean {
  let after = end
  if (text[after] === '-' || text[after] === '_') after++
  if (isAsciiLetter(text[after] ?? '')) return true
  let before = start
  if (text[before - 1] === '-' || text[before - 1] === '_') before--
  if (!isAsciiLetter(text[before - 1] ?? '')) return false
  if (
    before === start &&
    prefix === 'none' &&
    isLetterO(text[start - 1]) &&
    !isAsciiLetter(text[start - 2] ?? '')
  )
    return false
  let from = before
  while (from > 0 && isAsciiLetter(text[from - 1] as string)) from--
  return !PHONE_WORD_BEFORE.test(text.slice(from, before))
}

/** Mobile: 0 + 6/8/9 + 8 digits. */
const CONFIDENCE_MOBILE = 0.97
/** Landline: 0 + area code starting 2-7 + subscriber, nine digits in all. */
const CONFIDENCE_LANDLINE = 0.95
/** Either shape, with a cue word beside it. */
const CONFIDENCE_WITH_CUE = 0.99
/**
 * No leading 0, or 66 without the plus — only ever with a cue. Above the
 * default threshold, below every other shape, so a policy can drop just these.
 */
const CONFIDENCE_BARE = 0.96
/**
 * Grouped in a way nobody writes a Thai number, with dots. Spaces and hyphens
 * are not charged: the 0.1 detector took any grouping of them and nothing in
 * the benchmark says it should not have.
 */
const PENALTY_ODD_GROUPING = 0.03
/**
 * Dots, with no cue: dates and amounts use them too. Brackets cost nothing —
 * nothing else puts an area code in brackets.
 */
const PENALTY_DOT = 0.02

/** Group sizes in national form, the way Thai numbers are written. */
const MOBILE_GROUPINGS = ['10', '3-3-4', '3-7', '2-4-4']
const LANDLINE_GROUPINGS = ['9', '2-3-4', '3-3-3', '2-7', '3-6']

/**
 * Turns any way of writing a number into the national form the prefix rules
 * are written for: +66 or 66 becomes 0, a missing 0 is put back.
 *
 * Also the canonical form of a phone number (`actions/canonical.ts`), so the
 * detector and the actions agree on when two numbers are the same number. Only
 * ever called on a span this detector accepted, which is why a run without a
 * leading 0 can be taken to have lost it — a letter O typed in its place is
 * not a digit, and goes with the other punctuation.
 */
export function toNationalForm(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  // The span can open with the bracket round an area code, "(+662) 123 4567".
  if (/^\(?\+66/.test(raw)) return `0${digits.slice(2)}`
  if (digits.startsWith('66') && digits.length === 11) return `0${digits.slice(2)}`
  if (!digits.startsWith('0')) return `0${digits}`
  return digits
}

function baseConfidence(national: string): number | null {
  if (!national.startsWith('0')) return null
  const second = national.charCodeAt(1) - 48

  if (national.length === 10) {
    // 06, 08, 09 are the mobile ranges the NBTC has allocated. 07 is a
    // landline area code, so a ten-digit run starting 07 is not a phone number
    // at all.
    return second === 6 || second === 8 || second === 9 ? CONFIDENCE_MOBILE : null
  }

  if (national.length === 9) {
    return second >= 2 && second <= 7 ? CONFIDENCE_LANDLINE : null
  }

  return null
}

/** How the number was written, once it is known to be one. */
type Prefix = 'zero' | 'plus66' | 'bare66' | 'none'

function prefixOf(text: string, digits: string): Prefix {
  if (text.startsWith('+')) return digits.startsWith('66') ? 'plus66' : 'none'
  if (digits.startsWith('0')) return 'zero'
  if (digits.startsWith('66') && digits.length === 11) return 'bare66'
  return 'none'
}

/** Group sizes as if the number had been written in national form. */
function nationalGrouping(groups: readonly string[], prefix: Prefix): string {
  const sizes = groups.map((g) => g.length)
  if (prefix === 'plus66' || prefix === 'bare66') {
    // "+66 91 888 7777": the country code is its own group, and 91 is 091.
    if (groups[0] === '66') sizes.shift()
    else sizes[0] = (sizes[0] ?? 0) - 2
    sizes[0] = (sizes[0] ?? 0) + 1
  } else if (prefix === 'none') {
    sizes[0] = (sizes[0] ?? 0) + 1
  }
  return sizes.join('-')
}

// Letters do not count, on purpose. "TH0812345678" is a tracking number and is
// caught as a phone number (benchmark, 6 Oct) — but if glued letters ended the
// run, anyone could hide a real number by typing "x0918887777". A false
// positive costs readability; a false negative costs the number.
function belongsToRun(ch: string): boolean {
  return isAsciiDigit(ch) || ch === '+'
}

/** One run split at its separators, with where each group starts in the text. */
interface Group {
  readonly digits: string
  readonly start: number
  readonly end: number
  /**
   * A new number may start here. Not after a bare dash (`digit-run.ts`), and
   * not after the bracket closing an area code: the subscriber number follows.
   * A bracket the run did not open is the number of a list item, "1) 081…",
   * and a number starts after it (user benchmark, 14 Oct, D20).
   */
  readonly opens: boolean
  /** The separator before this group: '' for the first. */
  readonly before: string
}

function splitRun(raw: string, offset: number): Group[] {
  const groups: Group[] = []
  let at = 0
  let opens = true
  let before = ''
  // "(02) 123 4567", and "(+662) 123 4567", whose run starts at the plus.
  let areaCode = raw.startsWith('(') || raw.startsWith('+')
  for (const sep of raw.matchAll(SEPARATOR)) {
    pushGroup(groups, raw, offset, at, sep.index, opens, before)
    at = sep.index + sep[0].length
    if (sep[0].startsWith(')')) {
      opens = !areaCode
      areaCode = false
    } else {
      opens = opensValue(sep[0])
    }
    before = sep[0]
  }
  pushGroup(groups, raw, offset, at, raw.length, opens, before)
  return groups
}

function pushGroup(
  groups: Group[],
  raw: string,
  offset: number,
  from: number,
  to: number,
  opens: boolean,
  before: string,
): void {
  // A bracket or plus opening the first group is not one of its digits.
  let start = from
  while (start < to && !isAsciiDigit(raw[start] as string)) start++
  groups.push({
    digits: raw.slice(start, to),
    start: offset + start,
    end: offset + to,
    opens,
    before,
  })
}

/**
 * The most digits a number can be written with, 66 and a nine-digit national
 * number; and the fewest, a landline that lost its 0. Readings outside them
 * are not scored.
 */
const MAX_DIGITS = 11
const MIN_DIGITS = 8

/** How a date joins its parts: one dot, or one dash with nothing round it. */
function dateJoin(separator: string): string | null {
  if (separator === '.') return '.'
  return isBareDash(separator) ? '-' : null
}

function inRange(digits: string, min: number, max: number): boolean {
  const n = Number(digits)
  return n >= min && n <= max
}

/** Day, month, year (2 or 4 digits); or year, month, day. */
function isDate(a: string, b: string, c: string): boolean {
  if (b.length > 2 || !inRange(b, 1, 12)) return false
  if (a.length <= 2) return inRange(a, 1, 31) && (c.length === 2 || c.length === 4)
  return a.length === 4 && c.length <= 2 && inRange(c, 1, 31)
}

/** Hours and minutes, the way a Thai message writes a time: "10.00". */
function isTime(a: string, b: string): boolean {
  return a.length <= 2 && inRange(a, 0, 23) && b.length === 2 && inRange(b, 0, 59)
}

/**
 * Marks the groups of a run that are a date or a time, which no reading may
 * take part of. "15.08.2569 10.00" read as the phone 08.2569 10.00 at 0.99
 * with a cue, "09-08-2569 10.00" at 0.97 without (code review, 13 Oct). No
 * Thai number is grouped as either, so the shape decides; each must stand
 * alone, or "081.234.12.34" would hold a time.
 */
function datesAndTimes(groups: readonly Group[]): Uint8Array {
  const marked = new Uint8Array(groups.length)
  const digitsAt = (i: number) => (groups[i] as Group).digits
  const joinAt = (i: number) => (i < groups.length ? dateJoin((groups[i] as Group).before) : null)

  for (let i = 0; i < groups.length; i++) {
    const join = joinAt(i + 1)
    if (join === null || joinAt(i) === join) continue
    if (
      joinAt(i + 2) === join &&
      joinAt(i + 3) !== join &&
      isDate(digitsAt(i), digitsAt(i + 1), digitsAt(i + 2))
    ) {
      marked.fill(1, i, i + 3)
    } else if (join === '.' && joinAt(i + 2) !== '.' && isTime(digitsAt(i), digitsAt(i + 1))) {
      marked.fill(1, i, i + 2)
    }
  }
  return marked
}

function isLetterO(ch: string | undefined): boolean {
  return ch === 'O' || ch === 'o'
}

/**
 * Where the span of a number already found starts, once what was typed round
 * its digits is taken in. Never decides whether there is a number.
 *
 * A letter O typed for the leading 0: "O91-888-7777" was redacted as
 * "O" + token, leaving a stray letter that says what the number started with
 * (edge cases, 13 Oct). Taken only when the number was found without its 0 —
 * so a cue already made it a phone — and when the O starts a word. No run
 * becomes a phone because of an O: reading O as 0 would turn every "PO" and
 * "No" before an order number into a candidate, a product decision of 13 Oct.
 *
 * The bracket opening an area code, when the one closing it is in the span:
 * "(053) 123-456" was redacted as "(" + token. A bracket round the whole
 * number, "(0812345678)", closes after the span and stays out, like any
 * bracket round a value (decision, 13 Oct).
 *
 * A leading + is in the span already: it is part of how the number is dialled.
 * So is a +66 before a bracketed 0, "+66 (0) 81 234 5678".
 */
function widen(text: string, start: number, end: number, prefix: Prefix): number {
  let at = start
  if (prefix === 'none' && text[at] !== '+' && isLetterO(text[at - 1])) {
    const before = text[at - 2]
    if (before === undefined || !(isAsciiLetter(before) || isAsciiDigit(before))) at--
  }
  if (text[at - 1] === '(' && text.slice(at, end).includes(')')) at--
  // "+66 (0) 81 234 5678": the country code, then the 0 a caller at home
  // dials, in brackets. The bracket ends the run, so the number is found from
  // the (0); the +66 before it is the same number (blind test, 23 Dec).
  if (text.startsWith('(0)', at)) {
    const code = /\+66[ \u00A0]?$/.exec(text.slice(Math.max(0, at - 4), at))
    if (code !== null) at -= code[0].length
  }
  return at
}

/**
 * Reads, for a CSV or tab-separated table, whether a position sits under a
 * header that names a reference: "order_id,name,phone" makes every number in
 * the first column an order number, whatever its shape (blind test, 23 Dec).
 * The header is the first line of a block of lines with the same number of
 * cells. A line with a quote is not read: a comma in quotes would move the
 * columns, and a phone read in the wrong column would leak. The table is
 * measured once per message, on the first number asked about.
 */
function columnReader(text: string): (at: number) => boolean {
  if (!text.includes('\n')) return () => false
  let starts: number[] | null = null
  const headers: (readonly string[] | null)[] = []
  const seps: (string | null)[] = []
  const measure = (): number[] => {
    const lineStarts: number[] = []
    let prevSep: string | null = null
    let prevCount = 0
    let prevHeader: readonly string[] | null = null
    let at = 0
    for (const raw of text.split('\n')) {
      const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw
      const sep = line.includes('"')
        ? null
        : line.includes('\t')
          ? '\t'
          : line.includes(',')
            ? ','
            : null
      const cells = sep === null ? null : line.split(sep)
      const count = cells === null ? 0 : cells.length
      const continues =
        lineStarts.length > 0 && sep !== null && prevSep === sep && prevCount === count
      // A line under a header of its own size reads that header; any other
      // line may be the header of the lines under it.
      const header: readonly string[] | null = continues ? prevHeader : cells
      lineStarts.push(at)
      headers.push(continues ? header : null)
      seps.push(sep)
      prevSep = sep
      prevCount = count
      prevHeader = header
      at += raw.length + 1
    }
    return lineStarts
  }
  return (at) => {
    starts ??= measure()
    let lo = 0
    let hi = starts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if ((starts[mid] as number) <= at) lo = mid
      else hi = mid - 1
    }
    const header = headers[lo]
    const sep = seps[lo]
    if (header == null || sep == null) return false
    const column = text.slice(starts[lo], at).split(sep).length - 1
    const cell = (header[column] ?? '').trim()
    return (
      cell !== '' &&
      NAMED_AS_REFERENCE.test(cell) &&
      !/phone|tel|mobile|msisdn|เบอร์|โทร/i.test(cell)
    )
  }
}

interface Reading {
  readonly cued: boolean
  readonly asAccount: boolean
  /** Any account cue at all, read only for a run in the passbook's grouping. */
  readonly nearAccount: boolean
  readonly asReference: boolean
  /** Inside a link, not under a personal key. */
  readonly inLink: boolean
  /** In a table column whose header names a reference. */
  readonly inReferenceColumn: boolean
}

/** A number found, and whether a cue made it one: the next line of a list may borrow it. */
const SPACED_PICTOGRAPH = /\s\p{Extended_Pictographic}|\p{Extended_Pictographic}\uFE0F?\s/u

/**
 * True when the original text of `c` holds an emoji with a space beside it, read
 * as a space by `normalise`. Glued, "086😊123😊4567", it joins one number; with
 * spaces it may join three prices.
 */
function emojiInside(input: NormalisedText, c: Candidate): boolean {
  if (input.shifts === null) return false
  const [s, e] = toOriginalSpan(input, c.start, c.end)
  return SPACED_PICTOGRAPH.test(input.original.slice(s, e))
}

const WRAPPED = new RegExp(`^${WRAPPED_DASH}$`)

/** True when a reading crosses a dash and a line break: read only with a phone word. */
function wrapped(groups: readonly Group[], from: number, to: number): boolean {
  for (let i = from + 1; i < to; i++) if (WRAPPED.test((groups[i] as Group).before)) return true
  return false
}

interface Scored {
  readonly candidate: Candidate
  readonly cued: boolean
}

/**
 * Scores groups `from` to `to` of one run as a single number, or returns null.
 *
 * The digits alone decide whether there is a number and how sure to be of it.
 * Only then is the span widened, by `widen`, to what was typed round them.
 */
function score(
  text: string,
  groups: readonly Group[],
  from: number,
  to: number,
  reading: (start: number, end: number) => Reading,
): Scored | null {
  const first = groups[from] as Group
  const last = groups[to - 1] as Group
  const plus = text[first.start - 1] === '+'
  const start = plus ? first.start - 1 : first.start
  const end = last.end
  if (!isIsolated(text, start, end, belongsToRun)) return null

  const slice = groups.slice(from, to)
  const digits = slice.map((g) => g.digits).join('')
  const prefix = prefixOf(plus ? '+' : '', digits)
  const national = toNationalForm(plus ? `+${digits}` : digits)
  const base = baseConfidence(national)
  if (base === null) return null
  // "โทรเบอร์ในใบสั่งซื้อ 0861239876": a word to call before the reference
  // word says the number is one to call (blind test, 23 Dec).
  const before = text.slice(Math.max(0, start - 30), start)
  if (NAMED_AS_REFERENCE.test(before) && !/โทร|call/i.test(before)) return null

  const { cued, asAccount, nearAccount, asReference, inLink, inReferenceColumn } = reading(
    start,
    end,
  )
  // A number in a link's path is an id ("…/p/0918887777"); one under a
  // personal key ("?phone=…") is still read as a phone (`linkReader`).
  if (inLink) return null
  // The header's own "phone" column is the cue for the row, so read the
  // column before the cue.
  if (inReferenceColumn) return null
  // Letters glued on make it a code, unless a phone word says otherwise:
  // "โทร PO918887777" is still a number to call.
  if (!cued && inCode(text, start, end, prefix)) return null
  const bare = prefix === 'none' || prefix === 'bare66'
  if (bare && (!cued || asReference)) return null

  let confidence: number
  if (bare) confidence = CONFIDENCE_BARE
  else if (cued) confidence = CONFIDENCE_WITH_CUE
  else {
    confidence = base
    if (text.slice(start, end).includes('.')) {
      const grouping = nationalGrouping(
        slice.map((g) => g.digits),
        prefix,
      )
      const shapes = national.length === 10 ? MOBILE_GROUPINGS : LANDLINE_GROUPINGS
      confidence -= PENALTY_DOT
      if (!shapes.includes(grouping)) confidence -= PENALTY_ODD_GROUPING
    }
  }

  const passbook = slice.map((g) => g.digits.length).join('-') === PASSBOOK_GROUPING
  const yields = (!cued && asAccount) || (passbook && nearAccount)

  // Rounded, so 0.95 - 0.02 reads 0.93 in an audit event and not 0.9299999999999999.
  return {
    candidate: {
      entity: 'PHONE',
      start: widen(text, start, end, prefix),
      end,
      confidence: Math.round(confidence * 100) / 100,
      detector: 'phone',
      ...(yields ? { yieldsTo: 'BANK_ACCOUNT' as const } : {}),
    },
    cued,
  }
}

export const phoneDetector: Detector = {
  id: 'phone',
  entities: ['PHONE'],

  detect(input: NormalisedText, ctx?: DetectContext): Candidate[] {
    const found: Candidate[] = []
    const text = input.text
    // The question decides between the two ten-digit readings when the answer
    // is only the number (D10.11): asked for an account, yield to it; asked for
    // a phone, count the question as the cue.
    const askedPhone = previousHasCue(text, ctx?.previous, PHONE_CUES)
    const askedAccount = !askedPhone && isAnswer(text, ctx?.previous) && namesAccount(ctx.previous)
    const askedReference = previousHasCue(text, ctx?.previous, REFERENCE_CUES)
    const askedNearAccount = answersAccountCue(text, ctx?.previous)
    // Where the last number found with a cue ends: the next line of a list
    // borrows the cue (`continuesList`).
    let listed = -1
    // One reader per message: it remembers the link run it last measured.
    const link = linkReader(text)
    const column = columnReader(text)

    const reading = (start: number, end: number): Reading => {
      const window = contextWindow(text, start, end)
      return {
        cued: containsAny(window, PHONE_CUES) || askedPhone || continuesList(text, start, listed),
        asAccount: askedAccount || namesAccount(window),
        nearAccount: askedNearAccount || hasAccountCue(window),
        // A key that names a time, "ts=1760259091": a value, never a number to call.
        asReference:
          askedReference || containsAny(window, REFERENCE_CUES) || keyedAsTime(text, start),
        inLink: link(start, end),
        inReferenceColumn: column(start),
      }
    }

    for (const m of text.matchAll(RUN)) {
      const groups = splitRun(m[0], m.index)
      const dated = datesAndTimes(groups)
      // Two numbers can share one run ("091 888 7777 089 123 4567"), and a run
      // can carry a stray group either side. Try the widest reading first, and
      // start a new number only where a separator allows one.
      let from = 0
      while (from < groups.length) {
        let taken: Scored | null = null
        let to = readingEnd(groups, from, MAX_DIGITS)
        let digits = digitsIn(groups, from, to)
        while (to > from && digits >= MIN_DIGITS) {
          if (!dated.subarray(from, to).includes(1)) {
            taken = score(text, groups, from, to, reading)
            if (taken !== null && !taken.cued && wrapped(groups, from, to)) taken = null
            // An emoji with spaces between the groups needs a phone word: "โปรวันนี้ 099 🔥
            // 199 🔥 2990 บาท" is three prices (blind test, 23 Dec).
            if (taken !== null && !taken.cued && emojiInside(input, taken.candidate)) taken = null
            if (taken !== null) break
          }
          to--
          digits -= (groups[to] as Group).digits.length
        }
        if (taken !== null) {
          found.push(taken.candidate)
          if (taken.cued) listed = taken.candidate.end
          from = to
        } else {
          from++
        }
        while (from < groups.length && !(groups[from] as Group).opens) from++
      }
    }

    return found
  },
}
