import type { Candidate, Detector, NormalisedText } from '../types.js'
import { isAsciiDigit, isAsciiLetter } from './boundary.js'

/**
 * A deliberate subset of RFC 5322, not the whole grammar.
 *
 * The full grammar accepts things no customer ever types and that a redactor
 * cannot safely span — quoted local parts with embedded spaces, nested
 * comments, folding whitespace, address lists. Matching them would widen every
 * span far past the address itself. What is left out, and why it is safe to
 * leave out here:
 *
 *   quoted local part   "john doe"@example.com   — contains spaces; a greedy
 *                                                  span would swallow the
 *                                                  surrounding sentence
 *   IP-literal domain   user@[192.0.2.1]         — an address, not a mailbox
 *                                                  anyone types in chat
 *   comments            user(note)@example.com   — legal, never seen in the wild
 *   raw IDN             ผู้ใช้@ตัวอย่าง.ไทย          — see the note below
 *
 * A miss here is an FN, and the benchmark must report it rather than hide it
 * (D5). Written down so the number has a cause on record.
 *
 * Thai IDN is the one worth revisiting: .ไทย domains exist, and this pattern
 * sees only the punycode form. Left out of 0.1 because folding Unicode labels
 * belongs with the NFC work that normalise also deferred.
 */
/**
 * atext, less the slash. RFC 5322 allows "/" in a local part; no mailbox a
 * customer types has one, and every link has several. With it, the local part
 * read back from the @ ran through the path of a link: a LINE OA link,
 * "https://line.me/R/ti/p/@shop.com", was spanned from "//line.me" as an
 * address, and so was an Instagram handle (issue, 20 Nov). It also made the
 * address before a slash, "somchai@example.com/", fail its isolation check
 * and go unfound. Now a slash ends the local part like a space does.
 */
const LOCAL_SYMBOLS = "!#$%&'*+=?^_`{|}~-"
const LABEL = '[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?'
/** Everything after the @. Sticky: tried only where an @ was found. */
const DOMAIN = new RegExp(`(?:${LABEL}\\.)+[A-Za-z]{2,63}`, 'y')

/** One character of a dot-atom local part: atext. */
function isLocalChar(ch: string | undefined): boolean {
  if (ch === undefined) return false
  return isAsciiLetter(ch) || isAsciiDigit(ch) || LOCAL_SYMBOLS.includes(ch)
}

/**
 * Where the local part that ends at the @ in `at` starts, or `at` when there is
 * none: atext runs joined by single dots, never starting or ending with one.
 * Never walks back past `floor`, the end of the last address matched, so two
 * addresses cannot share characters.
 */
function localStart(text: string, at: number, floor: number): number {
  let start = at
  while (start > floor) {
    const ch = text[start - 1]
    if (isLocalChar(ch)) start--
    else if (ch === '.' && start < at && start - 2 >= floor && isLocalChar(text[start - 2])) start--
    else break
  }
  return start
}

/**
 * File extensions that are not top-level domains, and never have been.
 *
 * An image saved for a high-density screen is named banner@2x.png, which is an
 * address by the pattern above (edge cases, 13 Oct). No mailbox can live under
 * a TLD the root zone does not have, so a match ending in one of these is a
 * filename. Only extensions a customer sends in chat are listed, and each was
 * checked against the IANA root zone list of 12 Oct 2026: zip, mov, app and
 * the ccTLDs that look like extensions (ai, md, py, rs, sh) are real TLDs and
 * stay out of the list.
 */
const FILE_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'gif',
  'webp',
  'heic',
  'heif',
  'bmp',
  'svg',
  'tif',
  'tiff',
  'pdf',
  'doc',
  'docx',
  'xls',
  'xlsx',
  'ppt',
  'pptx',
  'txt',
  'csv',
])

/**
 * A key written in front of the address with nothing between: `email=…`,
 * `mail=…`, `e-mail=…`. `=` and `-` are atext, so the local part read back from
 * the @ took the key in: "email=somchai@example.com" was spanned from the "e",
 * and a token replaced the key with the address (user benchmark, 14 Oct,
 * D20 item 26). The span starts after it. A colon ends a local part already;
 * it is listed so the rule reads the same for both ways a key is joined.
 *
 * Only these three words, and only where the local part starts with one: a
 * key with any other name, "contact_email=", is left as it was, because no
 * other part of what atext allows is changed here.
 */
const KEY_PREFIX = /^(?:e-?mail|mail)[=:]/i

function isFilename(match: string): boolean {
  const tld = match.slice(match.lastIndexOf('.') + 1).toLowerCase()
  return FILE_EXTENSIONS.has(tld)
}

/** Anything that could be part of the same address, read back from its start. */
function belongsToAddress(ch: string): boolean {
  return isLocalChar(ch) || ch === '.' || ch === '@'
}

/**
 * What, right after the TLD, means the run carries on: more of a domain label,
 * or another @. Nothing else can extend a domain, so any other character ends
 * the address. This side used to read atext too, and atext includes ? ! ' * _ ~
 * and backticks: "somchai@example.com?" and "**somchai@example.com**", the bold
 * a model writes in Markdown, failed the check and passed through unmasked
 * (found 1 Dec). An underscore still counts, as it does in an identifier.
 */
function continuesDomain(ch: string): boolean {
  return isAsciiLetter(ch) || isAsciiDigit(ch) || ch === '-' || ch === '_' || ch === '@'
}

/** Markdown and quote marks that wrap a word: **bold**, _italic_, `code`, ~~strike~~, 'quote'. */
const WRAPPERS = "*_~`'"

/**
 * How many wrapper marks open the local part and close again, mirrored, right
 * after the domain: 2 for "**somchai@example.com**". They are atext, so the
 * local part read back from the @ takes them in; they are not part of the
 * address, and the span starts after them. A mark with no closing twin, as in
 * "_somchai@example.com", stays in: it can begin a real mailbox.
 */
function mirroredWrapper(text: string, start: number, at: number, end: number): number {
  let lead = 0
  while (start + lead < at && WRAPPERS.includes(text[start + lead] as string)) lead++
  for (let n = lead; n > 0; n--) {
    const open = text.slice(start, start + n)
    if (text.slice(end, end + n) === [...open].reverse().join('')) return n
  }
  return 0
}

/**
 * An address typed so a filter would miss it: "somchai[at]gmail[dot]com",
 * "somchai @ gmail . com", "somchai at gmail dot com" (demo test report, 22
 * Dec, issue 9). Read only when it makes a whole address ending in a TLD
 * people use, and anchored on the "at" like the plain pass is anchored on the
 * @. A plain " at " also needs the dot written out, so "look at google.com" is
 * English and stays. The Thai spellings แอท and ดอท, and "(@)", are read
 * the same way (blind test, 23 Dec).
 *
 * The pattern matches the mark alone and the spaces round it are counted
 * after, at most two a side: a pattern that opened on spaces read the rest of
 * a run of them from every position, and 100,000 spaces took 16 s.
 */
const SPELT_AT = /\[at\]|\(at\)|\{at\}|\[@\]|\(@\)|\{@\}|@|(?<=\s)at(?=\s)|แอท/giu
const SPELT_DOT =
  '(?:\\s{0,2}(?:\\[dot\\]|\\(dot\\)|\\{dot\\}|ดอท)\\s{0,2}|\\s{1,2}dot\\s{1,2}|\\s{0,2}\\.\\s{0,2})'
const SPACE = /\s/u
const SPELT_DOMAIN = new RegExp(
  `${LABEL}(?:${SPELT_DOT}${LABEL}){0,3}${SPELT_DOT}(?:com|net|org|info|biz|io|me|co|th|edu|gov|ac|go|in|or|uk|jp|sg|us)(?![A-Za-z0-9-])`,
  'iy',
)
const NOT_A_MAILBOX =
  /^(?:us|me|him|her|them|you|it|we|i|shop|store|home|here|there|look|find|meet|see|stay|buy|sale|available|online|now|live|open|order)$/i
const PLAIN_DOT = /^\s{0,2}\.\s{0,2}$/

function spelt(text: string, found: readonly Candidate[]): Candidate[] {
  const out: Candidate[] = []
  for (const m of text.matchAll(SPELT_AT)) {
    let at = m.index
    while (at > m.index - 2 && SPACE.test(text[at - 1] ?? '')) at--
    let after = m.index + m[0].length
    while (after < m.index + m[0].length + 2 && SPACE.test(text[after] ?? '')) after++
    const start = localStart(text, at, 0)
    if (at - start < 2 || (start > 0 && belongsToAddress(text[start - 1] as string))) continue
    SPELT_DOMAIN.lastIndex = after
    const domain = SPELT_DOMAIN.exec(text)
    if (domain === null) continue
    const plainAt = m[0] === '@'
    const spacedAfter = after > m.index + m[0].length
    const dots = domain[0].match(new RegExp(SPELT_DOT, 'giu')) ?? []
    const spelledDot = dots.some((d) => !PLAIN_DOT.test(d))
    // An @ needs a space after it, or a dot written out or spaced: "follow
    // @shop.com" is a handle, and an address with no spelling at all is the
    // plain pass's to find.
    if (plainAt && !spacedAfter && !dots.some((d) => !/^\.$/u.test(d))) continue
    if (/^(?:at|แอท)$/iu.test(m[0]) && !spelledDot) continue
    // An English word before a plain " at " is a sentence: "Find us at lazada
    // dot co dot th" names a site (blind test, 23 Dec).
    if (/^at$/iu.test(m[0]) && NOT_A_MAILBOX.test(text.slice(start, at).trim())) continue
    const end = SPELT_DOMAIN.lastIndex
    if (found.some((f) => start < f.end && end > f.start)) continue
    out.push({ entity: 'EMAIL', start, end, confidence: 0.96, detector: 'email' })
  }
  return out
}

export const emailDetector: Detector = {
  id: 'email',
  entities: ['EMAIL'],

  detect(input: NormalisedText): Candidate[] {
    const found: Candidate[] = []
    const text = input.text

    // Anchored on the @, not scanned for. A pattern that starts with the local
    // part tries every position of a long run of letters or digits and reads
    // the rest of the run from each: 50,000 digits took 1.1 s here alone, and
    // 200,000 took 19 s (code review, 14 Oct). Each @ now reads back over its
    // own local part and forward over its own domain, and a message without
    // one costs a single indexOf. Matches what the one regex matched: the
    // leftmost start, the longest domain, and a search that resumes after the
    // last match whether or not the match was kept.
    let floor = 0
    for (let at = text.indexOf('@'); at !== -1; at = text.indexOf('@', at + 1)) {
      const start = localStart(text, at, floor)
      if (start === at) continue
      DOMAIN.lastIndex = at + 1
      if (DOMAIN.exec(text) === null) continue
      const end = DOMAIN.lastIndex
      floor = end

      // The TLD is greedy over letters, so only a digit, a hyphen or a further
      // dotted label can follow — each of which means the run was cut short and
      // this is not the whole address. A full stop, or an ellipsis, with nothing
      // of the run after it ends the sentence instead, and stays out of the span.
      // A closing wrapper ends the address whatever comes after it.
      const wrap = mirroredWrapper(text, start, at, end)
      let tail = end
      while (text[tail] === '.') tail++
      const before = start > 0 ? text[start - 1] : undefined
      if (before !== undefined && belongsToAddress(before)) continue
      const after = text[tail]
      if (wrap === 0 && after !== undefined && continuesDomain(after)) continue
      if (isFilename(text.slice(start, end))) continue
      // After the isolation check, which reads the run whole: the wrapper and
      // the key are part of what was typed, only not part of the address.
      const key = KEY_PREFIX.exec(text.slice(start + wrap, at))
      const from = start + wrap + (key === null ? 0 : key[0].length)
      if (from === at) continue

      found.push({
        entity: 'EMAIL',
        start: from,
        end,
        // Nothing else in Thai customer text takes this shape, but an address
        // can still belong to the shop rather than the customer. That is a
        // policy allowlist question, not a detection one.
        confidence: 0.97,
        detector: 'email',
      })
    }

    if (/at|@|แอท/iu.test(text)) found.push(...spelt(text, found))
    return found
  },
}
