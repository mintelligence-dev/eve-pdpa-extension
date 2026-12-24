import type { Candidate, DetectContext, Detector, EntityType, NormalisedText } from '../types.js'
import { isAnswer } from './context.js'

/**
 * Sensitive data under PDPA section 26 — health first — read from a word list
 * that ships in the `/data` entry, so core carries the reading and none of the
 * words (decision-section26, design-health).
 *
 * A word on the list is not enough. "ผมเป็นเบาหวาน" says someone has diabetes;
 * "คลินิกเบาหวานเปิดกี่โมง" does not. So a term is scored from the words
 * pressed against it:
 *
 *   who     a pronoun, a relative, a title and name, or a sentence that starts
 *           with "is/has" and so speaks of the writer
 *   state   is, has, treated for, takes medicine for; or the term says it
 *           itself (admitted, allergic to)
 *
 * Thai is written without spaces and core has no word segmenter. Rather than
 * search a window for cue words — "คุณ" is also the front of "คุณภาพ" — the
 * text before a term is cut into known words, and only an unbroken run of
 * them reaching back from the term counts. An unknown stretch ends the run.
 *
 * Negation and hypotheticals (NegEx, ConText) are read the same way: "ไม่ได้"
 * in that run, "ไม่เจอ" just after the term, "ถ้า" before it. They cap the
 * score under the default threshold and label the candidate.
 */
export interface SensitiveLexicon {
  readonly id: string
  readonly licence: string
  readonly version: string
  readonly entity: EntityType
  /** One condition per entry, names joined by `|`; the first is its name. */
  readonly major: readonly string[]
  readonly minor: readonly string[]
  /** Names that say "has it" themselves: a treatment, an infection. Read as major. */
  readonly carriers: readonly string[]
  /** Major names read only pressed against a person or a state word (ท้อง). */
  readonly pressed: string
  /** Pressed against a state word only: "คุณคริส" is a name, "เป็นคริส" a faith. */
  readonly pressedByState?: boolean
  readonly signs: string
  /**
   * A result read only after a report word ("ผลตรวจ: พบประวัติ"): bare, it
   * is any finding ("พบประวัติแพ้ยา"), so it counts where the line says it is a result.
   */
  readonly results?: string
  readonly abbreviations: string
  readonly decoys: string
  readonly intros: string
  /**
   * Form labels read with no colon after them: "เชื้อชาติ ไทย" on an ID
   * card, "เชื้อชาติ (ไทย)". Each must also be one of `keys`.
   */
  readonly labels?: string
  /**
   * A space joins traits in a list as "และ" does: "ผู้ป่วยหญิง นับถือศาสนาพุทธ
   * หูหนวก". Too loose for health, where "ลูกค้า เช่น HIV" is a policy.
   */
  readonly spaceLists?: boolean
  readonly openStops: string
  /**
   * Words that narrow a term and belong to it, so they are hidden with it:
   * `after` is read right after the term (มะเร็ง|เต้านม, ไตวาย|เรื้อรัง),
   * `before` right before it with a space (breast cancer), `lead` right
   * before it with none (ยา|ไทรอยด์, ศาสนา|บาไฮ), and `counted` with a
   * number on either side (เบาหวาน|ชนิดที่ 1, type 1 diabetes), and `span`
   * is a pattern for a length of time that ends it (จำคุก|2 ปี 6 เดือน).
   */
  readonly parts?: {
    readonly after: string
    readonly before: string
    readonly lead?: string
    readonly counted?: string
    readonly span?: string
  }
  readonly cues: {
    readonly who: string
    readonly titles: string
    readonly state: string
    readonly report: string
    readonly bridge: string
    readonly connector: string
    readonly end: string
    readonly terminator: string
    /** "Because of": what follows is someone's condition that caused something. */
    readonly cause: string
    readonly neg: string
    readonly negAfter: string
    readonly hypo: string
    readonly question: string
    readonly place: string
    readonly visit: string
    readonly service: string
    readonly generic: string
    readonly slang: string
    readonly animal: string
  }
  readonly news: string
  /** Question words read anywhere in the sentence after a term. */
  readonly asking: string
  /** Words that define or explain, read like `asking`: "ฉายแสงคือ…". */
  readonly defines?: string
  readonly asked: string
  readonly keys: string
  readonly minorKeys: string
  readonly none: string
  /**
   * Values a field named for this data holds as its answer although they are
   * also the values of a setting: "yes", "false". Others are skipped as one.
   */
  readonly answers?: string
  /**
   * An inability that is the condition: "เดินไม่ได้", "can't walk". Too many
   * to list, since acts, body parts and sides combine, so each field is a
   * regular expression built from word lists in the data. The "ไม่" inside one
   * is the condition, not a denial: only the words before it are read for one.
   */
  readonly inability?: {
    /** The phrases that say a body cannot do what it does. */
    readonly phrase: string
    /** The body parts in `phrase`: naming one makes it someone's own. */
    readonly body: string
    /** What may come right after one and leave it a condition: not "เดินไม่ได้ไกล". */
    readonly after: string
    /** A cue, anywhere in the sentence, that it lasts: "ตั้งแต่เกิด", a wheelchair. */
    readonly lasting: string
    /** A cue that it is for now, or has a passing cause: "ตอนนี้", "สัญญาณ". */
    readonly brief: string
    /** Before the phrase, in English: the writer or the reader, who cannot hear or see now. */
    readonly speaker: string
  }
  /**
   * A whole short answer, to a question about this data, that is the data
   * itself: "ไม่มี" to "what religion?", "จีน" to "what ethnicity?".
   */
  readonly nothing?: string
  readonly blood: string
}

export type Qualifier = 'negated' | 'hypothetical'

// What a known word can be. One word may be several: ไม่มี is a negation
// before a term and a "none" after one.
const WHO = 1
const TITLE = 2
const STATE = 4
const REPORT = 8
const BRIDGE = 16
const CONN = 32
const END = 64
const STOP = 128
const NEG = 256
const NEG_AFTER = 512
const HYPO = 1024
const QUESTION = 2048
const PLACE = 4096
const VISIT = 8192
const SERVICE = 16384
const GENERIC = 32768
const ANIMAL = 65536
const SLANG = 131072
const CAUSE = 262144

/** Words that may stand between a term and what it is tied to. */
const CHAIN =
  WHO |
  TITLE |
  STATE |
  REPORT |
  BRIDGE |
  CONN |
  NEG |
  HYPO |
  PLACE |
  VISIT |
  SERVICE |
  GENERIC |
  ANIMAL

const MAJOR = 0
const MINOR = 1
const SIGN = 2
const ABBR = 3
const DECOY = 4
const INTRO = 5
const BLOOD = 6
const CARRIER = 7
const RESULT = 8

/** Evidence, in points out of 100, kept as integers like the passport's. */
const BASE_MAJOR = 50
const BASE_MINOR = 35
const WHO_POINTS = 25
const STATE_POINTS = 25
const ASKED_POINTS = 50
const AGAINST = 50
/** Everyday illness, a sign with no name, or a name read only from "เป็นโรค…". */
const MINOR_CEILING = 85
/** Negated or hypothetical: reported, never acted on at the default threshold. */
const QUALIFIED_CEILING = 60
/**
 * The confidence of a reading held back only by a denial or a supposition. The
 * guard acts on a policy's `negated` / `hypothetical` rule from here up.
 */
export const QUALIFIED_CONFIDENCE: number = QUALIFIED_CEILING / 100
const REPORT_FROM = 50

const BACK = 50
const AHEAD = 20
const LINK_GAP = 12
/** How far back the last clause's person is carried to a clause with none. */
const CARRY_GAP = 24
const OPEN_MAX = 12
const NAME_MAX = 20
const KEYED_VALUE_MAX = 64

interface Node<T> {
  readonly next: Map<string, Node<T>>
  value?: T
}

interface Term {
  readonly kind: number
  /** The group's first name: "น้ำตาลขึ้น" and "diabetes" are both เบาหวาน. */
  readonly name?: string
}

interface Compiled {
  readonly terms: Node<Term>
  readonly cues: Node<number>
  /** The cue words spelt backwards, to cut text into words from its end. */
  readonly cuesBack: Node<number>
  readonly openStops: Node<number>
  readonly after: Node<number>
  readonly before: ReadonlySet<string>
  /** A label, its separator, and the one word after it. */
  readonly labels: RegExp | undefined
  /** `lead` words spelt backwards. */
  readonly lead: Node<number>
  readonly countedAfter: RegExp | undefined
  readonly countedBefore: RegExp | undefined
  readonly span: RegExp | undefined
  /** Any news word, as one pattern: read once for every term. */
  readonly news: RegExp
  readonly asking: readonly string[]
  /** Any asking or defining word, as one pattern. */
  readonly asks: RegExp
  readonly asked: readonly string[]
  readonly keys: readonly string[]
  readonly minorKeys: readonly string[]
  readonly none: ReadonlySet<string>
  readonly answers: ReadonlySet<string>
  readonly nothing: ReadonlySet<string>
  readonly abbreviations: ReadonlySet<string>
  readonly pressed: ReadonlySet<string>
  readonly inability: CompiledInability | undefined
}

interface CompiledInability {
  readonly phrase: RegExp
  readonly body: RegExp
  /** Sticky: tested at the end of a phrase. */
  readonly after: RegExp
  readonly lasting: RegExp
  readonly brief: RegExp
  readonly speaker: RegExp
}

const isAsciiLetter = (ch: string | undefined): boolean =>
  ch !== undefined && ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z'))
const isAsciiWord = (ch: string | undefined): boolean =>
  isAsciiLetter(ch) || (ch !== undefined && ch >= '0' && ch <= '9')
const isThai = (ch: string | undefined): boolean => ch !== undefined && ch >= 'ก' && ch <= '๎'
const isSpace = (ch: string | undefined): boolean => ch === ' ' || ch === '\t'
/**
 * Letters customers swap read alike: ASCII case, ็ and ้ (มะเร้ง), ณ and น
 * (เบาหวาณ), ศ ษ and ส (ซึมเสร้า). One character for one, so offsets hold.
 */
// A switch, not an object lookup: this runs for every character the tries read.
const lower = (ch: string): string => {
  switch (ch) {
    case '้':
      return '็'
    case 'ณ':
      return 'น'
    case 'ศ':
    case 'ษ':
      return 'ส'
  }
  return ch >= 'A' && ch <= 'Z' ? ch.toLowerCase() : ch
}

function insert<T>(root: Node<T>, word: string, value: T, merge?: (a: T, b: T) => T): void {
  let node = root
  for (const ch of word.toLowerCase()) {
    const key = lower(ch)
    let child = node.next.get(key)
    if (child === undefined) {
      child = { next: new Map() }
      node.next.set(key, child)
    }
    node = child
  }
  node.value = node.value !== undefined && merge !== undefined ? merge(node.value, value) : value
}

/**
 * The longest listed word starting at `at`, ASCII case folded. A word that
 * starts or ends on a Latin letter must not run on into another one: "i" is
 * a pronoun, not the middle of "his".
 */
function longest<T>(
  root: Node<T>,
  text: string,
  at: number,
  end = text.length,
): [T, number] | undefined {
  let node: Node<T> | undefined = root
  let found: [T, number] | undefined
  const leftOpen = !(isAsciiLetter(text[at]) && isAsciiWord(text[at - 1]))
  for (let i = at; i < end; i++) {
    node = node.next.get(lower(text[i] as string))
    if (node === undefined) break
    if (
      node.value !== undefined &&
      leftOpen &&
      !(isAsciiLetter(text[i]) && isAsciiWord(text[i + 1]))
    ) {
      found = [node.value, i + 1]
    }
  }
  return found
}

const split = (list: string): string[] => list.split('|').filter((w) => w !== '')

/** One pattern matching any of `words` as written; none matches nothing. */
const anyOf = (words: readonly string[]): RegExp =>
  words.length === 0
    ? /(?!)/
    : new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'))

const compiled = new WeakMap<SensitiveLexicon, Compiled>()

/** Built on first use and kept: the package has no side effects at import. */
function compile(lexicon: SensitiveLexicon): Compiled {
  const cached = compiled.get(lexicon)
  if (cached !== undefined) return cached
  const terms: Node<Term> = { next: new Map() }
  const add = (list: string, kind: number, grouped = false): void => {
    const name = grouped ? split(list)[0] : undefined
    for (const w of split(list)) insert(terms, w, name === undefined ? { kind } : { kind, name })
  }
  for (const group of lexicon.major) add(group, MAJOR, true)
  for (const group of lexicon.minor) add(group, MINOR, true)
  for (const group of lexicon.carriers) add(group, CARRIER, true)
  add(lexicon.signs, SIGN)
  add(lexicon.results ?? '', RESULT)
  add(lexicon.abbreviations, ABBR)
  add(lexicon.intros, INTRO)
  add(lexicon.blood, BLOOD)
  add(lexicon.decoys, DECOY)

  const cues: Node<number> = { next: new Map() }
  const c = lexicon.cues
  const lists: [string, number][] = [
    [c.who, WHO],
    [c.titles, TITLE | WHO],
    [c.state, STATE],
    [c.report, REPORT],
    [c.bridge, BRIDGE],
    [c.connector, CONN],
    [c.end, END],
    [c.terminator, STOP],
    [c.cause, CAUSE | STOP],
    [c.neg, NEG],
    [c.negAfter, NEG_AFTER],
    [c.hypo, HYPO],
    [c.question, QUESTION],
    [c.place, PLACE],
    [c.visit, VISIT],
    [c.service, SERVICE],
    [c.generic, GENERIC],
    [c.animal, ANIMAL],
    [c.slang, SLANG],
    [lexicon.intros, STATE],
  ]
  const cuesBack: Node<number> = { next: new Map() }
  for (const [list, bits] of lists) {
    for (const w of split(list)) {
      insert(cues, w, bits, (a, b) => a | b)
      insert(cuesBack, [...w].reverse().join(''), bits, (a, b) => a | b)
    }
  }

  const openStops: Node<number> = { next: new Map() }
  for (const w of split(lexicon.openStops)) insert(openStops, w, 1)
  const after: Node<number> = { next: new Map() }
  for (const w of split(lexicon.parts?.after ?? '')) insert(after, w, 1)
  const lead: Node<number> = { next: new Map() }
  for (const w of split(lexicon.parts?.lead ?? '')) insert(lead, [...w].reverse().join(''), 1)
  const counted = lexicon.parts?.counted
  const number = '(?:[0-9๐-๙]+[a-z]?|iv|i{1,3})(?![0-9a-z])'

  const result: Compiled = {
    terms,
    cues,
    cuesBack,
    openStops,
    after,
    before: new Set(split(lexicon.parts?.before ?? '')),
    labels: lexicon.labels
      ? new RegExp(
          `(?:^|[\\s,;(|/])(${lexicon.labels})(?:/[A-Za-z]+|[ \\t]*\\([A-Za-z ]+\\))?(?:[ \\t]*[:：=(\\n][ \\t\\n(]*|[ \\t]+)([^\\s,;()|:：=]+)`,
          'g',
        )
      : undefined,
    lead,
    countedAfter: counted ? new RegExp(`^ ?(?:${counted}) ?${number}`, 'i') : undefined,
    countedBefore: counted ? new RegExp(`(?:${counted}) ?${number} $`, 'i') : undefined,
    span: lexicon.parts?.span ? new RegExp(`^(?:${lexicon.parts.span})`, 'i') : undefined,
    news: anyOf(split(lexicon.news)),
    asking: split(lexicon.asking),
    asks: anyOf([...split(lexicon.asking), ...split(lexicon.defines ?? '')]),
    asked: split(lexicon.asked),
    keys: split(lexicon.keys),
    minorKeys: split(lexicon.minorKeys),
    none: new Set(split(lexicon.none)),
    answers: new Set(split(lexicon.answers ?? '')),
    nothing: new Set(split(lexicon.nothing ?? '')),
    abbreviations: new Set(split(lexicon.abbreviations)),
    pressed: new Set(split(lexicon.pressed)),
    inability:
      lexicon.inability === undefined
        ? undefined
        : {
            phrase: new RegExp(lexicon.inability.phrase, 'gi'),
            body: new RegExp(lexicon.inability.body),
            after: new RegExp(lexicon.inability.after, 'iy'),
            lasting: new RegExp(lexicon.inability.lasting, 'i'),
            brief: new RegExp(lexicon.inability.brief, 'i'),
            speaker: new RegExp(lexicon.inability.speaker, 'i'),
          },
  }
  compiled.set(lexicon, result)
  return result
}

interface Token {
  readonly start: number
  readonly end: number
  /** 0 for a stretch of unknown text, -1 for spaces. */
  readonly bits: number
}

const SPACE = -1

/** Cut text[from, to) into known words, spaces and unknown stretches. */
function tokenise(cues: Node<number>, text: string, from: number, to: number): Token[] {
  const out: Token[] = []
  let unknownFrom = -1
  const flush = (at: number): void => {
    if (unknownFrom !== -1) out.push({ start: unknownFrom, end: at, bits: 0 })
    unknownFrom = -1
  }
  let i = from
  while (i < to) {
    if (isSpace(text[i])) {
      flush(i)
      let j = i + 1
      while (j < to && isSpace(text[j])) j++
      out.push({ start: i, end: j, bits: SPACE })
      i = j
      continue
    }
    const known = longest(cues, text, i, to)
    if (known !== undefined) {
      flush(i)
      out.push({ start: i, end: known[1], bits: known[0] })
      i = known[1]
      continue
    }
    if (unknownFrom === -1) unknownFrom = i
    i++
  }
  flush(to)
  return out
}

/** The longest listed word ending at `end`, read backwards. */
function longestBack(
  root: Node<number>,
  text: string,
  end: number,
  start: number,
): [number, number] | undefined {
  let node: Node<number> | undefined = root
  let found: [number, number] | undefined
  const rightOpen = !(isAsciiLetter(text[end - 1]) && isAsciiWord(text[end]))
  for (let i = end - 1; i >= start; i--) {
    node = node.next.get(lower(text[i] as string))
    if (node === undefined) break
    if (
      node.value !== undefined &&
      rightOpen &&
      !(isAsciiLetter(text[i]) && isAsciiWord(text[i - 1]))
    ) {
      found = [node.value, i]
    }
  }
  return found
}

/**
 * Cut text[from, to) into words from its end. Read back from a term, the
 * word pressed against it is the one that matters, so the cut starts there:
 * forwards, "ผมมีโรคประจำตัว" would read มีโรค and lose โรคประจำตัว.
 */
function tokeniseBack(back: Node<number>, text: string, from: number, to: number): Token[] {
  const out: Token[] = []
  let unknownTo = -1
  const flush = (at: number): void => {
    if (unknownTo !== -1) out.push({ start: at, end: unknownTo, bits: 0 })
    unknownTo = -1
  }
  let i = to
  while (i > from) {
    if (isSpace(text[i - 1])) {
      flush(i)
      let j = i - 1
      while (j > from && isSpace(text[j - 1])) j--
      out.push({ start: j, end: i, bits: SPACE })
      i = j
      continue
    }
    const known = longestBack(back, text, i, from)
    if (known !== undefined) {
      flush(i)
      out.push({ start: known[1], end: i, bits: known[0] })
      i = known[1]
      continue
    }
    if (unknownTo === -1) unknownTo = i
    i--
  }
  flush(from)
  return out.reverse()
}

const isColon = (text: string, tok: Token): boolean =>
  tok.bits > 0 && tok.end - tok.start === 1 && (text[tok.start] === ':' || text[tok.start] === '：')

const isComma = (text: string, tok: Token): boolean =>
  tok.bits > 0 && tok.end - tok.start === 1 && (text[tok.start] === ',' || text[tok.start] === '，')

/** A full stop only ends a sentence before a space: น.ส. and รพ. are words. */
function isHardStop(text: string, i: number): boolean {
  const ch = text[i]
  if (
    ch === '\n' ||
    ch === '\r' ||
    ch === '!' ||
    ch === '?' ||
    ch === ';' ||
    ch === '？' ||
    ch === '！'
  )
    return true
  // "1. เบาหวาน 2. ความดัน" numbers a list; it does not end a sentence.
  if (ch === '.' && /\d/.test(text[i - 1] ?? '') && !/\d/.test(text[i - 2] ?? '')) return false
  // A Thai abbreviation: "รพ.", "จ.", "ม.".
  if (ch === '.' && /(?:^|[^ก-๙])[ก-ฮ]{1,2}$/.test(text.slice(Math.max(0, i - 3), i))) return false
  // An initial: "Patient K. is…", "employee K. Siri".
  if (ch === '.' && /[A-Z]/.test(text[i - 1] ?? '') && !/[A-Za-z]/.test(text[i - 2] ?? ''))
    return false
  return ch === '.' && (i + 1 >= text.length || /\s/.test(text[i + 1] as string))
}

interface Evidence {
  who: boolean
  state: boolean
  neg: boolean
  hypo: boolean
  question: boolean
  generic: boolean
  service: boolean
  place: boolean
  visit: boolean
  animal: boolean
  slang: boolean
  /** An inability that is for now, or has an object: no one's condition. */
  brief: boolean
  /** Where the unbroken run of known words starts: -1 when no word was read. */
  from: number
  /** A report word ("ผลตรวจ") stands in the run before the term. */
  report: boolean
  /** The run opens on a state word or a denial: a clause that names no subject. */
  opens: boolean
  /** The run was cut at "but": what is said next may be of the same person. */
  afterStop: boolean
}

/** Read back from `anchor` along the unbroken run of known words. */
function readBack(
  back: Node<number>,
  text: string,
  anchor: number,
  e: Evidence,
  carries: boolean,
  asks: boolean,
  asking = false,
): void {
  let lo = Math.max(0, anchor - BACK)
  let atStart = lo === 0
  for (let k = anchor - 1; k >= lo; k--) {
    if (isHardStop(text, k)) {
      lo = k + 1
      atStart = true
      break
    }
  }
  const tokens = tokeniseBack(back, text, lo, anchor)
  let reachedStart = atStart
  let earliest = 0
  let onlyBridges = true
  let nearest = true
  const last = tokens.filter((x) => x.bits !== SPACE).at(-1)
  const owned = last !== undefined && /^(?:my|her|his|our)$/i.test(text.slice(last.start, last.end))
  for (let t = tokens.length - 1; t >= 0; t--) {
    const tok = tokens[t] as Token
    if (tok.bits === SPACE || isColon(text, tok) || isComma(text, tok)) {
      const before = tokens[t - 1]
      if (
        tok.bits === SPACE &&
        before !== undefined &&
        before.bits > 0 &&
        (before.bits & END) !== 0
      ) {
        reachedStart = true
        break
      }
      // A clause that has its own subject and verb ends at its left edge: a
      // denial before the space, or a label before a colon, is about something
      // else ("เดินไม่ได้ ท่านเป็นอัมพาต", "ความเสี่ยง: ผู้เรียนมี…"). "if" is
      // not stopped here: it is read to the end of its own clause below
      // (benchmark, 17 Dec).
      if (
        e.who &&
        e.state &&
        (isColon(text, tok) ||
          (before !== undefined &&
            before.bits > 0 &&
            (before.bits & NEG) !== 0 &&
            // "can't say I don't have…": in English a space is no break.
            (tok.bits !== SPACE || isThai(text[before.end - 1]))))
      ) {
        reachedStart = true
        break
      }
      if (tok.bits === SPACE) continue
    }
    if (tok.bits === 0) {
      // A list number, or a small number inside a phrase: "1. เบาหวาน", "type 2".
      if (/^\d{1,2}[.)]?$/.test(text.slice(tok.start, tok.end))) continue
      // A year: "เมื่อปี 2560 โดนจับ".
      if (/^(?:19|20|25)\d\d$/.test(text.slice(tok.start, tok.end))) continue
      // A room, bed, seat or house number after a person or a place word
      // names one person: "แขกห้อง 1204 เป็น…", "Passenger 22B is…".
      const prior = tokens[t - 1]?.bits === SPACE ? tokens[t - 2] : tokens[t - 1]
      if (
        /^[A-Za-z]{0,2}-?\d{1,5}[A-Za-z]?$/.test(text.slice(tok.start, tok.end)) &&
        prior !== undefined &&
        prior.bits > 0 &&
        (prior.bits & (WHO | BRIDGE)) !== 0
      )
        continue
      // A name after a title, with or without a surname: คุณสมชาย, นายสมชาย ใจดี.
      let k = t
      if (isName(text, tokens[k]) && tokens[k - 1]?.bits === SPACE && isName(text, tokens[k - 2]))
        k -= 2
      // "employee K. Siri": a space may part a title from an English name.
      const b =
        tokens[k - 1]?.bits === SPACE && isAsciiLetter(text[(tokens[k] as Token).start])
          ? k - 2
          : k - 1
      const before = tokens[b]
      if (
        isName(text, tokens[k]) &&
        before !== undefined &&
        before.bits > 0 &&
        (before.bits & TITLE) !== 0
      ) {
        e.who = true
        e.from = before.start
        earliest = before.bits
        onlyBridges = false
        t = b
        continue
      }
      // Emoji and symbols stand between sentences: "🥺 เป็นไบโพลาร์".
      if (
        [...text.slice(tok.start, tok.end)].every((ch) => (ch.codePointAt(0) as number) > 0x2000)
      ) {
        reachedStart = true
        break
      }
      reachedStart = false
      break
    }
    // "ค่าฟอกไต" is a fee, not a polite ending: an ending closes a sentence
    // only with a space after it.
    if ((tok.bits & (END | STOP)) === END && t === tokens.length - 1) {
      reachedStart = false
      break
    }
    if ((tok.bits & CAUSE) !== 0) {
      e.who = e.state = true
      // "not because I'm Muslim": the reason is denied, so is what it names
      // (benchmark, 18 Dec). "ไม่ได้…เพราะ" is left alone: it may deny the verb.
      const prior = tokens[t - 1]?.bits === SPACE ? tokens[t - 2] : tokens[t - 1]
      if (
        prior !== undefined &&
        prior.bits > 0 &&
        (prior.bits & NEG) !== 0 &&
        /^(?:not|isn['’]?t|wasn['’]?t|ไม่ใช่)$/i.test(text.slice(prior.start, prior.end))
      )
        e.neg = !e.neg
      break
    }
    if ((tok.bits & (END | STOP)) !== 0) {
      reachedStart = true
      e.afterStop = (tok.bits & STOP) !== 0
      break
    }
    if ((tok.bits & CHAIN) === 0) {
      reachedStart = false
      break
    }
    const b = tok.bits
    if ((b & ~CONN) !== 0) e.from = tok.start
    if ((b & (WHO | TITLE)) !== 0) e.who = true
    if ((b & STATE) !== 0) e.state = true
    if ((b & REPORT) !== 0) e.who = e.state = e.report = true
    // "ไม่ใช่ว่าไม่เป็นเบาหวาน": a denial of a denial affirms (benchmark, 17 Dec).
    if ((b & NEG) !== 0) e.neg = !e.neg
    if ((b & HYPO) !== 0) e.hypo = true
    // "สวัสดีทุกคน เพิ่งรู้ว่าตัวเองมี…": anyone, only when no one nearer was named.
    if ((b & GENERIC) !== 0 && !e.who) e.generic = true
    // "for my high cholesterol": an owner right before the term makes it
    // theirs; "สำหรับคุณแม่ตั้งครรภ์" is for anyone who is.
    if ((b & SERVICE) !== 0 && !owned) e.service = true
    if ((b & VISIT) !== 0) e.visit = true
    if ((b & ANIMAL) !== 0) e.animal = true
    if (nearest && (b & PLACE) !== 0 && (b & (STATE | WHO)) === 0) e.place = true
    nearest = false
    // "วันนี้ต้องไปคีโม": small words may come before the one that opens it.
    if ((b & ~(BRIDGE | CONN)) !== 0 || earliest === 0) earliest = b
    if ((b & ~BRIDGE) !== 0) onlyBridges = false
    if (t === 0) reachedStart = atStart
  }
  if (tokens.length === 0) reachedStart = atStart
  e.opens = (earliest & (STATE | NEG)) !== 0
  // A sentence that starts with "is", "if" or "not" speaks of the writer.
  // Not when it asks: "แล้วต้องไปหาจิตแพทย์เมื่อไหร่ครับ" may be for anyone.
  if (
    reachedStart &&
    !e.who &&
    (earliest & (STATE | REPORT | NEG | HYPO | VISIT)) !== 0 &&
    !(asking && (earliest & (NEG | HYPO)) === 0)
  )
    e.who = true
  // "ฟอกไตสัปดาห์ละ 3 ครั้งค่ะ", "กรุ๊ปเลือด: A": a term that says "has it"
  // itself, opening the sentence, is the writer's own — unless the sentence
  // asks something: "ฟอกไตที่ไหนดีคะ" may be for anyone.
  if (reachedStart && !e.who && carries && onlyBridges && !asks) e.who = true
}

/** A Thai name, or a capitalised English one or an initial: "Paul", "K.". */
/** A "ผู้…" or "นัก…" word, read by looseBack: a person only beside "is" or "has". */
const DOER = 1 << 30
/** A bare name opening the sentence, then "is" or "once", then the term: "สมหญิงเป็นคนตาบอด". */
const NAMED = 1 << 29

/** The sentence holding `at`, up to `at`. */
function sentenceBefore(text: string, at: number): string {
  let from = at
  while (from > 0 && at - from < BACK * 2 && !isHardStop(text, from - 1)) from--
  return text.slice(from, at)
}

/** What, anywhere before a term in its sentence, speaks against reading it as someone's. */
const LOOSE_AGAINST = NEG | HYPO | GENERIC | PLACE | SERVICE | ANIMAL | QUESTION | STOP

/**
 * Every cue word between the start of the sentence and `anchor`, unknown text
 * skipped: the bits of all of them together.
 */
function looseBack(back: Node<number>, text: string, anchor: number): number {
  let from = anchor
  while (from > 0 && anchor - from < BACK * 2 && !isHardStop(text, from - 1)) from--
  let bits = 0
  const tokens = tokeniseBack(back, text, from, anchor)
  for (let t = tokens.length - 1; t >= 0; t--) {
    const tok = tokens[t] as Token
    // A polite ending and a space close the sentence before.
    if (tok.bits > 0 && (tok.bits & END) !== 0 && tokens[t + 1]?.bits === SPACE) break
    // "ผู้ยื่นคำร้องเป็นซิกข์", "นักแสดงหลักเพิ่งลาสิกขา": the one who does
    // something, opening the clause. Not the sick or the old in general.
    if (
      tok.bits === 0 &&
      (t === 0 || tokens[t - 1]?.bits === SPACE) &&
      tok.end - tok.start >= 5 &&
      /^(?:ผู้|นัก)/.test(text.slice(tok.start, tok.end)) &&
      !/^(?:ผู้ป่วย|ผู้สูงอายุ|ผู้หญิง|ผู้ชาย|ผู้ใหญ่|ผู้คน|ผู้ที่|ผู้มี|ผู้ใด|ผู้นับถือ|ผู้เป็น|นักวิจัย|นักวิทยาศาสตร์)/.test(
        text.slice(tok.start, tok.start + 12),
      )
    )
      bits |= DOER
    if (tok.bits <= 0) continue
    // A person word must stand whole: "ตา" in "ตามคำแนะนำ" is no one. A
    // longer one only needs to start a word: "คุณพ่อประจำวัด".
    const starts = tokens[t - 1]?.bits !== 0
    // A title is followed by a name: "ของคุณสุกัญญา".
    const whole =
      starts && (tokens[t + 1]?.bits !== 0 || tok.end - tok.start >= 4 || (tok.bits & TITLE) !== 0)
    bits |= whole ? tok.bits : tok.bits & ~(WHO | TITLE)
    // A bed, room or seat with its number is the person in it: "เตียง 12".
    if (
      /^(?:ห้อง|เตียง|โต๊ะ|ที่นั่ง|room|bed|table|seat)$/i.test(text.slice(tok.start, tok.end)) &&
      /^\s*[A-Za-z]{0,2}-?\d{1,5}[A-Za-z]?(?![\d])/.test(text.slice(tok.end, tok.end + 8))
    )
      bits |= WHO
  }
  // "สมหญิงเป็นคนตาบอด", "สมชายเคยติดคุก": a name, opening the sentence, with
  // only "is" or "once" between it and the term. A name further back may be
  // anything ("ผมเป็นครูสอนวิชาพุทธศาสนา"), so only this shape counts.
  // The name is read from the text, not the tokens: "มาลี" holds the word "มา"
  // and "นิดนับถือศาสนาคริสต์" reads "นับถือ" with the term, so a count of
  // tokens missed both (blind test, 23 Dec).
  const last = tokens[tokens.length - 1]
  const verbAtEnd =
    last !== undefined && last.bits > 0 && NAMED_VERB.test(text.slice(last.start, last.end))
  const nameEnd = verbAtEnd ? (last as Token).start : anchor
  // After a polite ending and a space, the name opens a sentence of its own:
  // "ขอบคุณค่ะ มาลีเป็นเบาหวานค่ะ".
  const opening = text.slice(from, nameEnd).replace(/^.*(?:ค่ะ|ครับ|คะ|ค่า|จ้า|นะ)\s+/su, '')
  if (
    tokens.length > 0 &&
    (verbAtEnd || NAMED_VERB_OPENS.test(text.slice(anchor, anchor + 8))) &&
    namedSubject(opening.trim())
  )
    bits |= NAMED
  return bits
}

/**
 * Only "is", "has", "holds" or "once": "ในหลักการรักษาความดันสูง" treats it.
 * "เป็นชาว" is one word when the group is not listed with ชาว: "แพรเป็นชาวไทใหญ่".
 */
const NAMED_VERB =
  /^(?:เป็น|เปน|เป็นคน|เป็นชาว|เป็นเผ่า|เป็นลูกครึ่ง|เป็นโรค|มี|นับถือ|นับถือศาสนา|เคยเป็น|ยังเป็น|เพิ่งเป็น|เคย|ยัง|เพิ่ง|ก็)$/
/** The same, read at the term when the word list took it in. */
const NAMED_VERB_OPENS = /^(?:เป็น|เปน|นับถือ|เคย)/

/**
 * One Thai word of 2 to 10 letters opening the sentence, read as a first name.
 * A first name is short: "ปัญหาคอร์รัปชันเป็นมะเร็งของสังคม" is no one. Not
 * "เรา" or a shop, which may be the shop speaking ("เรานับถือศาสนาพุทธ"), nor a
 * phrase that opens with a preposition or a noun-maker ("ในหลักการ…"), nor
 * one that holds a word that joins a clause.
 */
function namedSubject(name: string): boolean {
  return (
    /^[ก-๎]{2,10}$/.test(name) &&
    // A two-letter nickname (ฝน, นก, ปู), but not a word that size: "นี่เป็น…".
    !/^(?:นี่|นั่น|โน่น|นี้|มัน|ใจ|ตัว|เอง|ไป|มา|อยู่|แต่|และ|ถ้า|ทั้ง|เขา|เธอ|ผม|ฉัน|หนู|กู|มึง|แก|เรา|ก็|ยัง|จึง|เลย|ซึ่ง)$/.test(
      name,
    ) &&
    !/^(?:เรา|พวก|ทาง|ร้าน|บริษัท|ใคร|คน|เด็ก|ใน|การ|ความ|สำหรับ|เพื่อ|โดย|หลัก|วิธี|ยา|โรค|ที่|ซึ่ง|ผู้|ทุก|ทั้ง|หลาย|บาง)/.test(
      name,
    ) &&
    // A clause, not a name: "หวานจนจะเป็นเบาหวาน" ("so sweet it will be…").
    !/จะ|ว่า|แล้ว|ได้|ให้|ไม่|กำลัง|อาจ|น่า/.test(name)
  )
}

function isName(text: string, tok: Token | undefined): boolean {
  if (tok === undefined || tok.bits !== 0) return false
  const name = text.slice(tok.start, tok.end)
  // "พนักงานที่ตั้งครรภ์": a word that opens a clause is no name.
  if (/^(?:ที่|ซึ่ง|ผู้|ทุก|ทั้ง|หลาย|บาง)/.test(name)) return false
  return (name.length <= NAME_MAX && [...name].every(isThai)) || /^[A-Z][a-z]{0,15}\.?$/.test(name)
}

/** Read forward from `end`: a question or a "none" right after the term. */
function readAhead(cues: Node<number>, text: string, end: number, e: Evidence): void {
  let hi = Math.min(text.length, end + AHEAD)
  for (let k = end; k < hi; k++) {
    if (isHardStop(text, k) && text[k] !== '?' && text[k] !== '？') {
      hi = k
      break
    }
  }
  const tokens = tokenise(cues, text, end, hi)
  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t] as Token
    if (tok.bits === SPACE) {
      const before = tokens[t - 1]
      if (before !== undefined && before.bits > 0 && (before.bits & END) !== 0) return
      continue
    }
    if (tok.bits <= 0) return
    const b = tok.bits
    // After a space, only a question or "none" right there is about the term:
    // "เบาหวาน ไหมคะ" asks, "ลูปัส ทำได้ไหมคะ" asks about something else.
    if (tokens[t - 1]?.bits === SPACE && (b & (QUESTION | NEG_AFTER)) === 0) return
    // "การลาอุปสมบทของคุณสมศักดิ์": whose it is, said after it.
    if (t === 0 && text.startsWith('ของ', tok.start)) {
      const next = tokens[t + 1]?.bits === SPACE ? tokens[t + 2] : tokens[t + 1]
      // A named person or a relative, not a role: "ข้อมูล HIV ของผู้สมัคร" is
      // a policy, "บัตรคนพิการของคุณพ่อ" is a father's.
      if (
        next !== undefined &&
        next.bits > 0 &&
        ((next.bits & TITLE) !== 0 || KIN.test(text.slice(next.start, next.end)))
      ) {
        e.who = true
        // Read on past the owner: "ผลตรวจเอชไอวีของคุณเป็นลบ".
        t = tokens.indexOf(next)
        continue
      }
    }
    if (t === 0 && (b & SLANG) !== 0) e.slang = true
    // "ฉีดอินซูลินให้แมว"
    if ((b & ANIMAL) !== 0) {
      e.animal = true
      return
    }
    if ((b & QUESTION) !== 0) {
      e.question = true
      return
    }
    if ((b & NEG_AFTER) !== 0) {
      // ไม่มี after a term is "none" only where the sentence ends: in
      // "เป็นเบาหวานไม่มีความดัน" it belongs to the next term.
      const next = tokens[t + 1]
      if (
        (b & NEG) === 0 ||
        next === undefined ||
        next.bits === SPACE ||
        (next.bits > 0 && (next.bits & END) !== 0)
      ) {
        e.neg = true
      }
      return
    }
    // "จะบอกว่าไม่เป็นเบาหวานก็ไม่ได้": "cannot", closing a denial, takes it back.
    if (e.neg && (b & NEG) !== 0) {
      const next = tokens[t + 1]
      if (next === undefined || next.bits === SPACE || (next.bits > 0 && (next.bits & END) !== 0))
        e.neg = false
      return
    }
    if ((b & END) !== 0) return
    if ((b & BRIDGE) === 0) return
  }
}

interface Raw {
  start: number
  end: number
  kind: number
  /** Where the words that say who and what are read back from. */
  anchor: number
  name?: string
  forced: boolean
  /** Counts only after a report word: see `SensitiveLexicon.results`. */
  result?: boolean
  e: Evidence
  /** Read from the inability patterns, not the word list. */
  ability?: { readonly body: boolean; readonly phraseEnd: number }
}

const fresh = (): Evidence => ({
  who: false,
  state: false,
  neg: false,
  hypo: false,
  question: false,
  generic: false,
  service: false,
  place: false,
  visit: false,
  animal: false,
  slang: false,
  brief: false,
  report: false,
  from: -1,
  opens: false,
  afterStop: false,
})

const BLOOD_GROUP =
  /^([\s:：]*(?:(?:ของ)?(?:ผม|ฉัน|ดิฉัน|หนู|เรา)\s*)?(?:(?:คือ|เป็น|is)\s*)?)((?:ab|a|b|o|เอบี|เอ|บี|โอ)(?:\s?(?:rh)?\s?(?:[+\-−]|บวก|ลบ|positive|negative))?)/i

/** A field and its value: JSON, a form line or query string, an XML element. */
/** Field shapes, each with how many characters follow the value in a match. */
const FIELDS: readonly [RegExp, (key: string) => number][] = [
  [/"([^"\n]{1,40})"\s*:\s*"([^"\n]{1,64})"/g, () => 1],
  // {"criminalRecord":false}: a yes or no with no quotes.
  [/"([^"\n]{1,40})"\s*:\s*(true|false)\b/g, () => 0],
  [
    /(?:^|[\n;&|,{?])[ \t]*([A-Za-zก-๙][A-Za-zก-๙0-9_ .\-]{0,29}?)(?:[ \t]*(?:\([^)\n]{1,20}\)[ \t]*)?(?:[=:：]|\.{3,})|[ \t]+[-–](?=[ \t]))[ \t]*([^\s;&|,<>"'.][^\n;&|,<>"']{0,63})/g,
    () => 0,
  ],
  [/<([A-Za-z_]{1,30})>([^<\n]{1,64})<\/\1>/g, (key) => key.length + 3],
  // {'religion': 'Hindu'}, as Python prints a dict.
  [/'([^'\n]{1,40})'\s*:\s*'([^'\n]{1,64})'/g, () => 1],
  // religion: "Christian", or in a log line: dx="TB"
  [
    /(?:^|[\n;&|,{\s])[ \t]*([A-Za-zก-๙][A-Za-zก-๙_ .\-]{0,29}?)[ \t]*[=:：][ \t]*["']([^"'\n]{1,64})["']/g,
    () => 1,
  ],
  // A log line: "INFO profile.updated user=5541 religion=พุทธ".
  [/(?:^|\s)([A-Za-z_]{2,30})=([^\s;&|,<>"'=][^\s;&|,<>"']{0,63})/g, () => 0],
  // <input name="religion" value="พุทธ">
  [/name=["']([^"'\n]{1,40})["'][^>\n]{0,40}?value=["']([^"'\n]{1,64})["']/g, () => 1],
]

export function createSensitiveDetector(lexicon: SensitiveLexicon): Detector {
  const entity = lexicon.entity
  const id = lexicon.id
  return {
    id,
    entities: [entity],
    detect(input: NormalisedText, ctx: DetectContext): Candidate[] {
      const L = compile(lexicon)
      const source = joinBroken(L, input.text)
      let text = source
      const out: Candidate[] = []
      // A form line holds both: "Have you ever been convicted? No",
      // "เคยต้องโทษจำคุกหรือไม่: เคย" (benchmark, 18 Dec). Read only for the
      // lists that have whole answers to read.
      const inline = L.nothing.size > 0 && ctx.previous === undefined ? INLINE_QA.exec(text) : null
      const prior = ctx.previous ?? inline?.[1]
      const answerAt = inline === null ? 0 : inline[0].length - (inline[2] as string).length
      const asked =
        prior !== undefined &&
        // "นับถือศาสนาอะไร", or "เป็นมุสลิมหรือเปล่า": a question naming one.
        (L.asked.some((w) => prior.includes(w)) || names(L, prior)) &&
        // An article that names a condition did not ask about the reader's.
        (L.asking.some((w) => prior.includes(w)) ||
          /คะ\s*$/.test(prior) ||
          /^\s*(?:ขอ|รบกวน|กรุณา|โปรด)/.test(prior)) &&
        isAnswer(text.slice(answerAt), prior)
      // Asked why, or for a history: "เหตุผลที่ขอที่นั่งคะ" — "ข้อสะโพกเสื่อมค่ะ".
      const answering =
        ctx.previous !== undefined &&
        /เหตุผล|สาเหตุ|ทำไม|เพราะอะไร|ประวัติ|อาการ|why|reason|history/.test(ctx.previous) &&
        isAnswer(text, ctx.previous)

      // A field named for health holds health, whatever its value.
      const keyed: [number, number][] = []
      const fields: [string, number, string][] = []
      for (const [re, tail] of FIELDS) {
        if (!/["=:：<]| [-–] |\.{3}/.test(text)) break
        re.lastIndex = 0
        for (let m = re.exec(text); m !== null; m = re.exec(text)) {
          const value = m[2] as string
          fields.push([
            m[1] as string,
            m.index + m[0].length - value.length - tail(m[1] as string),
            value,
          ])
        }
      }
      // A value that holds one word or one cell, never extended over a comma list.
      const labelled = new Set<number>()
      if (/[,|\t]/.test(text) && text.includes('\n') && !/^\s*[{[]/.test(text))
        for (const f of columns(text)) {
          fields.push(f)
          labelled.add(f[1])
        }
      // "เชื้อชาติ ไทย สัญชาติ ไทย": a label with no colon. A question is no value.
      if (L.labels !== undefined) {
        L.labels.lastIndex = 0
        for (let m = L.labels.exec(text); m !== null; m = L.labels.exec(text)) {
          const value = m[2] as string
          const at = m.index + m[0].length - value.length
          // "…ศาสนา เชื้อชาติ และข้อมูลพันธุกรรม": a list of kinds of data, not a form.
          const opens = longest(L.cues, value, 0)?.[0] ?? 0
          if (
            !fields.some(([, s]) => s === at) &&
            !L.asks.test(value) &&
            !QUESTION_WORD.test(value) &&
            !NOT_A_VALUE.test(value) &&
            (opens & (CONN | END | STOP | QUESTION | NEG)) === 0
          ) {
            fields.push([m[1] as string, at, value])
            labelled.add(at)
          }
        }
      }
      if (text.includes('<') || text.includes('[') || /:[ \t]*\n[ \t]+-/.test(text))
        fields.push(...shapes(text))
      for (const [name, at, entire] of fields) {
        // "ผู้เช่าเคยถูกดำเนินคดีอาญา: ☑ เคย ☐ ไม่เคย": the ticked option is the
        // value; an empty one is not a value at all.
        const box = BOX_LEAD.exec(entire)
        if (box !== null && box[1] === undefined) continue
        const start = at + (box?.[0].length ?? 0)
        let raw = entire.slice(box?.[0].length ?? 0)
        const nextBox = raw.search(OTHER_BOX)
        if (nextBox > 0) raw = raw.slice(0, nextBox).trimEnd()
        // "เชื้อชาติ: ไทย สัญชาติ: ไทย": the next field on the line ends this
        // one, and is read in its turn.
        const next = /[ \t]+([A-Za-zก-๙][^\s:：=]{0,29})[ \t]*[:：][ \t]*(\S.*)$/.exec(raw)
        if (next !== null) {
          const rest = next[2] as string
          fields.push([next[1] as string, start + next.index + next[0].length - rest.length, rest])
        }
        const key = name.toLowerCase().replace(/[\s_\-.]/g, '')
        // "dx" is a whole key; "idx" is not a diagnosis. So is "=condition":
        // "termsandconditions" is no health field.
        const whole = (k: string): boolean => k[0] === '=' || (k.length < 4 && /^[a-z]+$/.test(k))
        // "religion_options: Buddhism | Islam" lists choices, not an answer.
        // "health_insurance", "แพ็กเกจตรวจสุขภาพ": a product, not a person's health.
        // Not "ประกันตัว": that is bail (benchmark, 18 Dec).
        if (
          CHOICES.test(key) ||
          /insur|plan|package|price|fee|cost|url|mode|check|config|ประกัน(?!ตัว)|แพ็ก|แพค|ราคา|ค่า|โปรแกรม/.test(
            key,
          )
        )
          continue
        if (!L.keys.some((k) => (whole(k) ? key === k.replace('=', '') : key.includes(k)))) continue
        let value = (next === null ? raw : raw.slice(0, next.index)).trimEnd()
        // "Medical conditions: high cholesterol, sleep apnoea": the list is the value.
        const more = /^(?:,[ \t]*[^\s,;&|<>"'][^\n,;&|<>"']*)+/.exec(
          text.slice(start + value.length),
        )
        // A label with no colon holds one word: "เชื้อชาติ ไทย, ศาสนา พุทธ".
        if (more !== null && !/[=:：]/.test(more[0]) && !labelled.has(start))
          value = (value + more[0]).trimEnd()
        const end = start + value.length
        // "โรคประจำตัว: ________": a blank form, not an answer.
        // A blank, or a setting: "DIAGNOSTIC_MODE=off", "HEALTHCHECK_URL=https://…".
        // Unless the list says a bare yes or no is the answer to a field like this.
        if (
          (!L.answers.has(value.trim().toLowerCase()) &&
            /^[\s_.]*$|^_{2,}|^(?:https?:|on|off|true|false|yes|no|enabled|disabled|\d+(?:[a-z]{1,3})?)$/i.test(
              value,
            )) ||
          /^https?:/i.test(value) ||
          keyed.some(([s]) => s === start)
        )
          continue
        const minorKey = L.minorKeys.some((k) => key.includes(k))
        // A symptom field is reported; a condition named in it is read as usual.
        if (!minorKey) keyed.push([start, end])
        const none =
          L.none.has(value.trim().toLowerCase()) ||
          /^(?:ไม่ใช่|ไม่เคย|ไม่พบ|ไม่ปรากฏ|not\s|never\s)/i.test(value.trim())
        out.push(
          none
            ? {
                entity,
                start,
                end,
                confidence: QUALIFIED_CEILING / 100,
                detector: id,
                qualifier: 'negated',
              }
            : {
                entity,
                start,
                end,
                confidence: minorKey ? MINOR_CEILING / 100 : 1,
                detector: id,
              },
        )
      }
      // A record about a person (a name, guest, room or customer field): a
      // field that holds only listed terms is theirs, "tags: เบาหวาน, vip".
      if (fields.some(([name]) => PERSON_KEY.test(name.toLowerCase().replace(/[\s_\-.]/g, ''))))
        for (const [name, start, raw] of fields) {
          if (keyed.some(([s]) => s === start) || CHOICES.test(name.toLowerCase())) continue
          for (const part of raw.matchAll(/(?:(?!และ|กับ| and | with |\/|,).)+/g)) {
            const value = part[0].trim().replace(/^(?:ภาวะ|อาการ)/, '')
            const at = start + (part.index ?? 0) + part[0].indexOf(value)
            const m = longest(L.terms, value, 0)
            if (
              value === '' ||
              m === undefined ||
              widen(L, value, 0, m[1])[1] !== value.length ||
              m[0].kind === DECOY ||
              m[0].kind === INTRO ||
              m[0].kind === BLOOD
            )
              continue
            keyed.push([at, at + value.length])
            // Everyday illness says less here too: "ลาป่วย", "ปวดหัว".
            const minor = m[0].kind === MINOR || m[0].kind === SIGN
            out.push({
              entity,
              start: at,
              end: at + value.length,
              confidence: minor ? MINOR_CEILING / 100 : 1,
              detector: id,
            })
          }
        }
      const inKeyed = (at: number): boolean => keyed.some(([s, e]) => at >= s && at < e)

      const raws: Raw[] = []
      const abilities = inabilities(L, text)
      let i = 0
      while (i < text.length) {
        const ch = text[i] as string
        if (!isThai(ch) && !isAsciiLetter(ch)) {
          i++
          continue
        }
        const m = longest(L.terms, text, i)
        // A listed word that says as much is read as listed; a longer phrase wins.
        const ability = abilities.get(i)
        if (ability !== undefined && (m === undefined || ability.end > m[1]) && !inKeyed(i)) {
          const [start, to] = widen(L, text, i, ability.end)
          raws.push({
            start,
            end: to,
            kind: MAJOR,
            anchor: i,
            forced: false,
            e: fresh(),
            ability: { body: ability.body, phraseEnd: ability.end },
          })
          i = to
          continue
        }
        if (m === undefined || inKeyed(i)) {
          i++
          continue
        }
        const [term, end] = m
        if (term.kind === DECOY) {
          i = end
          continue
        }
        // The label may start with a word the term takes in ("เคย|ถูกจับกุม:"),
        // end with words it takes in ("ถูกดำเนินคดี|อาญา:"), and have words
        // before it ("สถานะ|ผู้ต้องขัง:"): the whole field name is read.
        const [labelFrom, labelTo] = widen(L, text, i, end)
        if (
          /^[ \t]*[:：=]/.test(text.slice(labelTo, labelTo + 4)) &&
          isKey(L, fieldName(text, labelFrom, labelTo))
        ) {
          i = labelTo
          continue
        }
        if (term.kind === INTRO) {
          i = readIntro(L, text, i, end, raws)
          continue
        }
        if (term.kind === BLOOD) {
          const g = BLOOD_GROUP.exec(text.slice(end, end + 16))
          const groupStart = end + (g?.[1]?.length ?? 0)
          const groupEnd = groupStart + (g?.[2]?.length ?? 0)
          // A polite ending may follow: "หมู่เลือดโอครับ".
          const after = text.slice(groupEnd)
          if (
            g !== null &&
            ((!isThai(text[groupEnd]) && !isAsciiLetter(text[groupEnd])) ||
              /^(?:ครับ|ค่ะ|คะ|คับ|จ้า|นะ)/.test(after))
          ) {
            raws.push({
              start: groupStart,
              end: groupEnd,
              kind: MAJOR,
              anchor: i,
              forced: true,
              e: fresh(),
            })
            i = groupEnd
          } else i = end
          continue
        }
        if (term.kind === ABBR && text.slice(i, end) !== text.slice(i, end).toUpperCase()) {
          i = end
          continue
        }
        if (
          L.pressed.has(text.slice(i, end).toLowerCase()) &&
          !pressedAgainst(
            L.cuesBack,
            text,
            i,
            lexicon.pressedByState === true ? STATE | NEG : WHO | STATE | BRIDGE | NEG,
          )
        ) {
          i = end
          continue
        }
        // "คุณพุทธ", "นายอิสลาม": right after a title, a term is a name.
        if (
          term.kind === MAJOR &&
          /(?:คุณ|นาย|นาง|นางสาว|น\.ส\.)$/.test(text.slice(Math.max(0, i - 8), i)) &&
          !/(?:ขอบคุณ|ของคุณ|ว่าคุณ)$/.test(text.slice(Math.max(0, i - 8), i))
        ) {
          i = end
          continue
        }
        const carries = term.kind === SIGN || term.kind === CARRIER
        const [start, to] = widen(L, text, i, end)
        raws.push({
          start,
          end: to,
          kind: term.kind === CARRIER || term.kind === RESULT ? MAJOR : term.kind,
          anchor: i,
          forced: carries,
          ...(term.kind === RESULT ? { result: true } : {}),
          e: fresh(),
          ...(term.name === undefined ? {} : { name: term.name }),
        })
        i = to
      }

      // "นับถือศาสนาอะไรคะ" — "ไม่มีค่ะ": none is the answer, and the data.
      if (asked && raws.every((r) => r.end <= answerAt) && L.nothing.size > 0) {
        const ending = longestBack(L.cuesBack, text, text.trimEnd().length, answerAt)
        const to =
          ending !== undefined && (ending[0] & END) !== 0 ? ending[1] : text.trimEnd().length
        const from = text.length - text.slice(answerAt).trimStart().length
        // The whole answer, or its first word: "ไทย พุทธค่ะ" to two questions,
        // "เคยครับ ตอนปี 2560" to a record. The word's own polite ending is not part of it.
        const whole = text.slice(from, to).trim()
        let first = /^\S+(?=\s)/.exec(whole)?.[0]?.replace(/[,;.!:：]+$/, '')
        const tail =
          first === undefined ? undefined : longestBack(L.cuesBack, first, first.length, 1)
        if (first !== undefined && tail !== undefined && (tail[0] & END) !== 0)
          first = first.slice(0, tail[1])
        // "☑ ใช่  ☐ ไม่ใช่": the ticked option is the answer.
        const option = TICKED_OPTION.exec(whole)
        const chosen = option?.[1]
        const said =
          chosen !== undefined && L.nothing.has(chosen.toLowerCase())
            ? chosen
            : L.nothing.has(whole.toLowerCase())
              ? whole
              : first !== undefined && L.nothing.has(first.toLowerCase())
                ? first
                : undefined
        const saidAt =
          said !== undefined && said === chosen && option !== null
            ? from + option.index + option[0].length - said.length
            : from
        // "ไม่เคยค่ะ" to "เคยต้องโทษไหมคะ" is the answer "no": read, but denied.
        if (said !== undefined) {
          const e = fresh()
          if (L.none.has(said.toLowerCase())) e.neg = true
          raws.push({
            start: saidAt,
            end: saidAt + said.length,
            kind: MAJOR,
            anchor: saidAt,
            forced: true,
            e,
          })
        }
      }

      // The answer to "what blood group?" may be the group alone.
      if (
        asked &&
        raws.length === 0 &&
        lexicon.blood !== '' &&
        /กรุ๊ปเลือด|หมู่เลือด|blood/.test(ctx.previous ?? '')
      ) {
        // "หมู่เอ Rh บวกค่ะ", "B positive, thanks".
        const g =
          /^\s*(?:(?:หมู่|กรุ๊ป|group)\s*)?(ab|a|b|o|เอบี|เอ|บี|โอ)(?:\s?(?:rh)?\s?(?:[+\-−]|บวก|ลบ|positive|negative))?(?![A-Za-zก-๎]|\s*[A-Za-z](?!hanks))/i.exec(
            text,
          )
        if (g !== null) {
          const start = g[0].length - g[0].trimStart().length
          raws.push({
            start,
            end: g[0].length,
            kind: MAJOR,
            anchor: start,
            forced: true,
            e: fresh(),
          })
        }
      }

      // The "ไม่" inside an inability is the condition: the cues read after one
      // must not take it for a denial ("เดินไม่ได้ต้องใช้รถเข็น"). Same length,
      // so offsets hold; the phrase itself is read from `source`.
      for (const r of raws)
        if (r.ability !== undefined)
          text = `${text.slice(0, r.anchor)}${'·'.repeat(r.ability.phraseEnd - r.anchor)}${text.slice(r.ability.phraseEnd)}`

      for (const r of raws) {
        // A reply going out (a bot's answer, an article) explains a treatment;
        // only the person writing in says "ฟอกไตสัปดาห์ละ 3 ครั้งค่ะ" of themselves.
        const asks = asksAfter(L, text, r.end)
        const forAnyone = r.forced && (ctx.boundary === 'outbound' || asks)
        readBack(L.cuesBack, text, r.anchor, r.e, r.forced || (answering && !asks), forAnyone, asks)
        // "ผู้ประกันตนรายนี้ขอเบิกค่าฟอกไต": the person opens the clause, and the
        // term says "has it" itself. A bare name there may be anything:
        // "ผมเป็นครูสอนวิชาพุทธศาสนา".
        if (!r.e.who && (r.forced || r.e.state) && opensWithSomeone(L.cues, text, r.anchor))
          r.e.who = true
        readAhead(L.cues, text, r.end, r.e)
        // "คุณลูกค้าเป็นเบาหวานใช่ไหมคะ": the shop or its bot checking what it
        // heard asks. From a customer the same tag confirms, "ภรรยาเป็นคาทอลิก
        // ใช่ไหมคะ", so only a reply going out (demo test report, 22 Dec, issue 21).
        // Not when it says it is confirming, "ขอยืนยันนะคะ คุณเคยต้องโทษจำคุก…
        // ใช่ไหมคะ": that repeats what the customer told it.
        if (
          ctx.boundary === 'outbound' &&
          CONFIRM_TAG.test(text.slice(r.end, r.end + 24)) &&
          !CONFIRMING.test(text)
        )
          r.e.question = true
        // "☑ เคยต้องโทษ": a ticked box says it of whoever filled the form in.
        if (TICKED.test(text.slice(Math.max(0, r.start - 12), r.start))) r.e.who = r.e.state = true
        // "ถ้าวันหนึ่งหมอวินิจฉัยว่าเป็นโรคหัวใจ…": "if" opening the sentence
        // holds for all of it.
        // Until a new clause opens: "ถ้าเป็นมะเร็งก็รักษาได้ ผมเป็นเบาหวานครับ".
        const sentence = sentenceBefore(text, r.anchor)
        const opening = IF_OPENS.exec(sentence)
        if (opening !== null) {
          const from = r.anchor - sentence.length + opening[0].length
          if (!opensClause(L.cues, text, from, r.anchor)) {
            r.e.hypo = true
            // "if i get cancer": the person is named, only the verb is not listed.
            if (!r.e.who) {
              const bits = looseBack(L.cuesBack, text, r.anchor)
              if (
                (bits & (WHO | TITLE)) !== 0 &&
                (bits & (GENERIC | PLACE | SERVICE | ANIMAL)) === 0
              )
                r.e.who = r.e.state = true
            }
          }
        }
        // "พนักงานสมศรี ฝ่ายขาย นับถือศาสนาอิสลาม": words the list does not
        // know broke the chain between the person and "holds it", but the
        // sentence names a person, and nothing in it speaks against that.
        // The person may stand further back; "has it" must touch the term:
        // "ผมเป็นครูสอนวิชาพุทธศาสนา" teaches it.
        const joined = (lexicon.spaceLists ? /(?:และ|กับ|แล้วก็|รวมถึง|,|[ \t])\s*$/ : JOINED).test(
          text.slice(Math.max(0, r.anchor - 8), r.anchor),
        )
        if (
          !r.e.who &&
          (r.e.state || r.forced || joined) &&
          !r.e.generic &&
          !r.e.neg &&
          !r.e.hypo &&
          !r.e.question
        ) {
          const bits = looseBack(L.cuesBack, text, r.anchor)
          if (
            ((bits & (WHO | TITLE | NAMED)) !== 0 || ((bits & DOER) !== 0 && r.e.state)) &&
            // "ผู้โดยสารที่ตั้งครรภ์…": those who, in a rule, are anyone.
            !text.startsWith('ที่', r.anchor - 3) &&
            (bits & LOOSE_AGAINST) === 0 &&
            !asks
          ) {
            r.e.who = true
            r.e.state = true
          }
        }
        if (r.forced) r.e.state = true
        if (r.ability !== undefined)
          readInability(L, L.inability as CompiledInability, source, text, r)
      }
      // "หนูเป็นโรคไต วันนี้ต้องไปฟอกไต": a treatment later in the same
      // sentence is the same person's.
      for (let k = 1; k < raws.length; k++) {
        const r = raws[k] as Raw
        const prev = raws[k - 1] as Raw
        if (
          r.forced &&
          !r.e.who &&
          prev.e.who &&
          !prev.e.generic &&
          !prev.e.animal &&
          !stopBetween(text, prev.end, r.start)
        )
          r.e.who = true
      }

      // "แม่ไม่ใช่เบาหวาน เป็นมะเร็งค่ะ", "ลูกไม่ได้ตาบอด แต่หูหนวก": a clause that
      // opens on its verb, or on "but", is about the last clause's person.
      for (let k = 1; k < raws.length; k++) {
        const r = raws[k] as Raw
        const prev = raws[k - 1] as Raw
        if (
          !r.e.who &&
          (r.e.afterStop || ((r.forced || r.e.state || r.e.neg) && r.e.opens)) &&
          !r.e.generic &&
          !r.e.animal &&
          !r.e.hypo &&
          prev.e.who &&
          !prev.e.generic &&
          !prev.e.animal &&
          !stopBetween(text, prev.end, r.start) &&
          r.anchor - prev.end <= CARRY_GAP &&
          // The clause begins where the last one ended, or after a space or comma.
          (r.e.afterStop || r.e.from === prev.end || /[\s,]/.test(text[r.e.from - 1] ?? ''))
        )
          r.e.who = true
      }

      // "เบาหวานและความดันสูง", "เบาหวาน, ความดัน": a list shares what was said of it.
      for (let a = 0; a < raws.length; ) {
        let b = a
        while (
          b + 1 < raws.length &&
          linked(L.cues, text, (raws[b] as Raw).end, (raws[b + 1] as Raw).anchor)
        )
          b++
        if (b > a) {
          const shared = fresh()
          for (let k = a; k <= b; k++) {
            const e = (raws[k] as Raw).e
            shared.who ||= e.who
            shared.state ||= e.state
            shared.neg ||= e.neg
            shared.hypo ||= e.hypo
            shared.question ||= e.question
            shared.generic ||= e.generic
            // "พิธีพุทธ อิสลาม และคริสต์": the place named first holds for all.
            shared.place ||= e.place
            shared.service ||= e.service
            shared.animal ||= e.animal
          }
          for (let k = a; k <= b; k++) {
            const e = (raws[k] as Raw).e
            e.who = shared.who
            e.state = shared.state
            e.neg = shared.neg
            e.hypo = shared.hypo
            e.question = shared.question
            e.generic = shared.generic
            e.place = shared.place
            e.service = shared.service
            e.animal = shared.animal
          }
        }
        a = b + 1
      }

      const scored: [Raw, ReturnType<typeof score>][] = []
      for (const r of raws) {
        if (inKeyed(r.start)) continue
        // "☐ เคยถูกจับกุม": an option left empty is not what the form says.
        if (UNTICKED.test(text.slice(Math.max(0, r.start - 12), r.start))) continue
        // "เบาหวานชนิดที่ 2 กับ 1 ต่างกันยังไงคะ" asks back; it answers nothing.
        scored.push([
          r,
          score(L, text, r, asked && r.start >= answerAt && !asksAfter(L, text, r.end)),
        ])
      }
      for (const [r, c] of scored) {
        // "คุณแม่พิการเดินไม่ได้": a condition already named in the clause is
        // the one reported; the inability only says what it is like.
        if (r.ability !== undefined && c?.qualifier === undefined && explained(L, text, r, scored))
          continue
        if (c !== undefined)
          out.push({
            entity,
            start: r.start,
            end: r.end,
            detector: id,
            ...c,
            ...(r.name === undefined ? {} : { canonical: r.name }),
          })
      }
      return out
    },
  }
}

/**
 * Where the lexicon's inability phrases stand in `text`, by start: what ends
 * each and whether it names a body part. Benchmark, 18 Dec: "เดินไม่ได้" and
 * "can't hear" are conditions, and no list of them is ever whole.
 */
function inabilities(L: Compiled, text: string): Map<number, { end: number; body: boolean }> {
  const found = new Map<number, { end: number; body: boolean }>()
  const a = L.inability
  if (a === undefined) return found
  for (const m of text.matchAll(a.phrase)) {
    const start = m.index ?? 0
    found.set(start, { end: start + m[0].length, body: a.body.test(m[0]) })
  }
  return found
}

/**
 * An inability is a condition only when it stands as one. "พ่อมองไม่เห็นแล้ว"
 * is; "มองไม่เห็นออเดอร์", "เดินไม่ได้ไกล" and "I can't hear you" have an
 * object or a measure; "ตอนนี้พูดไม่ได้ กำลังประชุม" is for now, and "I can't
 * see" from the writer is more often the screen than the eye. A cue that it
 * lasts (since birth, a wheelchair, both sides) outweighs the cues for now.
 * Without a person it is read as no one's: a body part, a lasting cue or a
 * relative named right after ("เดินไม่ได้ค่ะ คุณแม่") ties it to one, and so
 * does the clause before a "but" ("ไม่ได้เป็นเบาหวานค่ะ แต่ลุกเดินเองไม่ได้").
 * A lasting cue counts from the start of its clause, so one that belongs to
 * another condition before a polite ending does not carry over.
 */
function readInability(
  L: Compiled,
  a: CompiledInability,
  source: string,
  text: string,
  r: Raw,
): void {
  const e = r.e
  let from = r.anchor
  while (from > 0 && r.anchor - from < 80 && !isHardStop(source, from - 1)) from--
  let to = r.end
  while (to < source.length && to - r.end < 80 && !isHardStop(source, to)) to++
  const sentence = source.slice(from, to)
  // The clause holding the phrase starts after the last polite ending and space.
  let clause = from
  for (const m of source.slice(from, r.anchor).matchAll(/(?:ครับ|ค่ะ|คะ|คับ|ค่า|จ้า|จ้ะ|ฮะ|ค้าบ)[ \t]+/g))
    clause = from + (m.index ?? 0) + m[0].length
  const lasting = a.lasting.test(source.slice(clause, to))
  a.after.lastIndex = r.end
  const speaker = a.speaker.test(source.slice(Math.max(0, r.anchor - 12), r.anchor))
  if (!a.after.test(source) || ((speaker || a.brief.test(sentence)) && !lasting)) {
    e.brief = true
    return
  }
  if (!e.who && e.afterStop) {
    // The person of the clause before "but": looked for before its ending.
    const tokens = tokenise(L.cues, text, from, r.anchor)
    const stop = tokens.filter((t) => t.bits > 0 && (t.bits & (STOP | CAUSE)) === STOP).at(-1)
    if (stop !== undefined) {
      let at = stop.start
      while (at > from && isSpace(text[at - 1])) at--
      const ending = longestBack(L.cuesBack, text, at, from)
      if (ending !== undefined && (ending[0] & END) !== 0) at = ending[1]
      const bits = looseBack(L.cuesBack, text, at)
      if ((bits & (WHO | TITLE)) !== 0 && (bits & (GENERIC | PLACE | SERVICE | ANIMAL)) === 0)
        e.who = true
    }
  }
  if (
    e.who ||
    lasting ||
    (r.ability as { body: boolean }).body ||
    relativeAfter(L.cues, text, r.end)
  )
    e.who = e.state = true
}

/**
 * An inability read beside a condition the clause names, and not apart from it
 * by "but" or a sentence end: the named condition is reported, not this.
 */
function explained(
  L: Compiled,
  text: string,
  r: Raw,
  scored: readonly [Raw, ReturnType<typeof score>][],
): boolean {
  return scored.some(([o, c]) => {
    if (
      o === r ||
      o.ability !== undefined ||
      // A wheelchair says less than the inability beside it does.
      o.kind === SIGN ||
      c === undefined ||
      c.qualifier !== undefined
    )
      return false
    const [a, b] = o.end <= r.start ? [o.end, r.start] : [r.end, o.start]
    if (b - a > 60 || b < a) return false
    if (stopBetween(text, a, b)) return false
    return !tokenise(L.cues, text, a, b).some(
      (t) => t.bits > 0 && (t.bits & (STOP | CAUSE)) === STOP,
    )
  })
}

/** After a polite ending, a relative and nothing more: "เดินไม่ได้ค่ะ คุณแม่". */
function relativeAfter(cues: Node<number>, text: string, end: number): boolean {
  const tokens = tokenise(cues, text, end, Math.min(text.length, end + 24))
  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t] as Token
    if (tok.bits === SPACE || (tok.bits > 0 && (tok.bits & END) !== 0)) continue
    if (tok.bits <= 0 || !KIN.test(text.slice(tok.start, tok.end))) return false
    const next = tokens[t + 1]
    return next === undefined || next.bits === SPACE || (next.bits > 0 && (next.bits & END) !== 0)
  }
  return false
}

/** Take in the words that narrow a term: มะเร็งเต้านม, breast cancer. */
function widen(L: Compiled, text: string, start: number, end: number): [number, number] {
  for (let was = -1; was !== end; ) {
    was = end
    // A term that starts inside this one and runs on: โรคเรื้อน|เรื้อนกวาง,
    // โรคไต|ไตวาย. Read alone, the longer one is cut short.
    for (let j = start + 1; j < end; j++) {
      const m = longest(L.terms, text, j)
      if (m !== undefined && m[1] > end && (m[0].kind <= SIGN || m[0].kind === CARRIER)) end = m[1]
    }
    // A part that is the front of the next term is left to it: โรคหัวใจ|ไตวาย.
    for (
      let m = longest(L.after, text, end);
      m !== undefined && (longest(L.terms, text, end)?.[1] ?? 0) <= m[1];
      m = longest(L.after, text, end)
    )
      end = m[1]
    // "เบาหวานชนิดที่ 1", "มะเร็งปอดระยะ 4".
    const n = L.countedAfter?.exec(text.slice(end, end + 24))
    if (n) end += n[0].length
    // "จำคุก 2 ปี 6 เดือน": how long belongs to the sentence.
    const d = L.span?.exec(text.slice(end, end + 40))
    if (d) end += d[0].length
  }
  // "เป็นโรคลมชัก": the word โรค is hidden with the name it opens.
  if (text.startsWith('โรค', start - 3) && !text.startsWith('โรค', start)) start -= 3
  // "ยาไทรอยด์", "ศาสนาบาไฮ".
  start = longestBack(L.lead, text, start, Math.max(0, start - 16))?.[1] ?? start
  const word = /([A-Za-z]+) $/.exec(text.slice(Math.max(0, start - 16), start))
  if (word !== null && L.before.has((word[1] as string).toLowerCase()))
    start -= (word[0] as string).length
  // "Type 1 diabetes", "stage 4 cancer".
  const n = L.countedBefore?.exec(text.slice(Math.max(0, start - 16), start))
  if (n) start -= n[0].length
  return [start, end]
}

/** Joined to the term before by a list word. */
const JOINED = /(?:และ|กับ|แล้วก็|รวมถึง|,)\s*$/

/** A relative, who is always a particular person. */
const KIN =
  /^(?:คุณ)?(?:พ่อ|แม่|ลูก|ลูกสาว|ลูกชาย|สามี|ภรรยา|แฟน|พี่|พี่สาว|พี่ชาย|น้อง|น้องสาว|น้องชาย|ปู่|ย่า|ตา|ยาย|หลาน|บิดา|มารดา)$/

/** The field name a label ends: from the last break on its line, or 40 characters back. */
function fieldName(text: string, from: number, to: number): string {
  const line = text.slice(Math.max(0, from - 40), to)
  return line.slice(
    Math.max(line.lastIndexOf('\n'), line.lastIndexOf(','), line.lastIndexOf('|')) + 1,
  )
}

/** `word` names one of the list's fields: "ความพิการ" before its colon. */
function isKey(L: Compiled, word: string): boolean {
  const key = word.toLowerCase().replace(/[\s_\-.]/g, '')
  return L.keys.some((k) => (k[0] === '=' ? key === k.slice(1) : key.includes(k)))
}

/** A field that lists choices, not an answer: `religion_options`, `<option>`. */
const CHOICES = /option|choice|offer|available|ตัวเลือก/

/** A label's "value" that asks: "เชื้อชาติอะไรคะ". */
const QUESTION_WORD = /อะไร|ไหน|ใด|ไหม|มั้ย|[?？]/

/** The name of another field or kind of data after a label: "เชื้อชาติ ศาสนา". */
const NOT_A_VALUE = /^(?:ศาสนา|สัญชาติ|เชื้อชาติ|สุขภาพ|ข้อมูล|อาชีพ|เพศ|religion|nationality|health)/i

/** A field that says the record is about a person, and not a product. */
const PERSON_KEY =
  /^(?!.*(?:product|item|sku|brand|file|page|สินค้า))(?:hn|pax|pt|emp|.*(?:name|ชื่อ|patient|guest|customer|cust|client|employee|staff|member|passenger|tenant|room|ห้อง|ผู้ป่วย|คนไข้|ลูกค้า|พนักงาน|สมาชิก|leave).*)$/

/**
 * Fields the line patterns miss: an element with attributes
 * (`<note type="medical">`), a JSON array of values, a chosen option.
 * A key may be any attribute value: "medical" names the field as well.
 */
function shapes(text: string): [string, number, string][] {
  const out: [string, number, string][] = []
  for (const m of text.matchAll(/<([A-Za-z_]{1,30})\s([^>\n]{1,60})>([^<\n]{1,64})<\/\1>/g)) {
    const at = (m.index ?? 0) + m[0].indexOf('>') + 1
    const value = m[3] as string
    // A link's path names a page, not a field: <a href="/health">.
    if (/^a$/i.test(m[1] as string)) continue
    out.push([m[1] as string, at, value])
    for (const a of (m[2] as string).matchAll(/=["']([^"'\n/]{1,40})["']/g))
      out.push([a[1] as string, at, value])
  }
  // YAML: "chronic_conditions:" then "- เบาหวาน" lines.
  for (const m of text.matchAll(
    /^([ \t]*)([A-Za-zก-๙][\wก-๙ ]{0,30}):[ \t]*\n((?:\1[ \t]+-[ \t]+[^\n]+\n?)+)/gm,
  )) {
    let at = (m.index ?? 0) + m[0].length - (m[3] as string).length
    for (const line of (m[3] as string).split('\n')) {
      const item = /^([ \t]+-[ \t]+)(.*?)\s*$/.exec(line)
      if (item !== null)
        out.push([m[2] as string, at + (item[1] as string).length, item[2] as string])
      at += line.length + 1
    }
  }
  for (const m of text.matchAll(/"([^"\n]{1,40})"\s*:\s*\[([^\]\n]{1,200})\]/g)) {
    const inner = (m.index ?? 0) + m[0].indexOf('[') + 1
    for (const v of (m[2] as string).matchAll(/"([^"\n]{1,64})"/g))
      out.push([m[1] as string, inner + (v.index ?? 0) + 1, v[1] as string])
  }
  for (const m of text.matchAll(
    /<select[^>\n]*name=["']([^"'\n]{1,40})["'][^]*?<option[^>\n]*\sselected[^>\n]*>([^<\n]{1,64})</g,
  ))
    out.push([
      m[1] as string,
      (m.index ?? 0) + m[0].length - 1 - (m[2] as string).length,
      m[2] as string,
    ])
  return out
}

/**
 * A table — CSV, tab-separated or markdown — as fields: each cell under a
 * header, as [header, start, value]. A row with a different number of cells
 * ends the table.
 */
function columns(text: string): [string, number, string][] {
  const out: [string, number, string][] = []
  let header: string[] | undefined
  let sep = ''
  let at = 0
  for (const line of text.split('\n')) {
    const from = at
    at += line.length + 1
    const s =
      header === undefined ? (/\|.*\|/.test(line) ? '|' : line.includes('\t') ? '\t' : ',') : sep
    const cells: [number, string][] = []
    let c = from
    // A quoted CSV cell may hold the separator: 12,"เบาหวาน, ไตวาย".
    for (const cell of s === ','
      ? (line.match(/\s*"[^"]*"\s*|[^,]+|(?<=,|^)(?=,|$)/g) ?? [])
      : line.split(s)) {
      const lead = cell.length - cell.trimStart().length
      const quoted = /^\s*".*"\s*$/.test(cell)
      cells.push([c + lead + (quoted ? 1 : 0), cell.trim().replace(/^"(.*)"$/, '$1')])
      c += cell.length + 1
    }
    // "| a | b |": the empty cells outside the bars are not columns.
    if (s === '|') {
      if (cells[0]?.[1] === '') cells.shift()
      if (cells[cells.length - 1]?.[1] === '') cells.pop()
    }
    if (cells.length < 2) {
      header = undefined
      continue
    }
    if (header === undefined || cells.length !== header.length) {
      header = cells.map(([, v]) => v)
      sep = s
      continue
    }
    if (cells.every(([, v]) => /^:?-+:?$/.test(v))) continue
    cells.forEach(([start, v], k) => out.push([header?.[k] as string, start, v]))
  }
  return out
}

/**
 * The clause holding `at` opens with a person: after a sentence end, a
 * polite ending and a space, or a label's colon. "Opens" is the first word;
 * a person named later in the clause may be anyone.
 */
function opensWithSomeone(cues: Node<number>, text: string, at: number): boolean {
  let from = at
  while (from > 0 && at - from < 80 && !isHardStop(text, from - 1) && text[from - 1] !== ':') from--
  const tokens = tokenise(cues, text, from, at)
  let first: Token | undefined
  let whole = false
  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t] as Token
    if (tok.bits === SPACE) continue
    if (first === undefined) {
      first = tok
      // A whole word: "ตา" opens "ตามหลัก…" and "อา" "อากาศ…", so the word
      // must end at a space or another known word.
      const next = tokens[t + 1]
      whole = next === undefined || next.bits !== 0
    }
    // A polite ending and a space: a new clause starts after it.
    if (tok.bits > 0 && (tok.bits & END) !== 0 && tokens[t + 1]?.bits === SPACE) first = undefined
    // "but", "because": what follows is not the opening's.
    if (tok.bits > 0 && (tok.bits & (STOP | GENERIC | HYPO | NEG)) !== 0) return false
  }
  return whole && first !== undefined && first.bits > 0 && (first.bits & WHO) !== 0
}

/** Some listed term stands in `text`. */
function names(L: Compiled, text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const m = longest(L.terms, text, i)
    if (m !== undefined && m[0].kind !== DECOY && m[0].kind !== INTRO && m[0].kind !== BLOOD)
      return true
  }
  return false
}

/**
 * "ผมนับถือ\nศาสนาอิสลาม": a line that ends on "is" or "believes in" goes on
 * in the next one. Such a break is read as a space; offsets do not move.
 */
function joinBroken(L: Compiled, text: string): string {
  if (!text.includes('\n')) return text
  let out = text
  for (let k = text.indexOf('\n'); k !== -1; k = text.indexOf('\n', k + 1)) {
    const w = longestBack(L.cuesBack, text, k, Math.max(0, k - 16))
    if (w !== undefined && (w[0] & STATE) !== 0 && (w[0] & END) === 0 && isThai(text[k + 1]))
      out = `${out.slice(0, k)} ${out.slice(k + 1)}`
  }
  return out
}

/**
 * A box on a form: ticked is the answer, left empty is an option not taken
 * (benchmark, 18 Dec). A denial may sit between the box and the term: "☑ ไม่เคย…".
 */
const TICK = String.raw`(?:[☑☒✅✔✓]|\[\s*[xX✓✔]\s*\]|\(\s*[xX✓✔]\s*\))`
const EMPTY_BOX = String.raw`(?:[☐□⬜]|\[\s*\]|\(\s*\))`
const DENIAL_BEFORE = String.raw`\s*(?:ไม่เคย|ไม่ได้|ไม่|never|not|no)?\s*$`
const TICKED = new RegExp(TICK + DENIAL_BEFORE, 'i')
const UNTICKED = new RegExp(EMPTY_BOX + DENIAL_BEFORE, 'i')
const BOX_LEAD = new RegExp(`^(?:(${TICK})|${EMPTY_BOX})\\s*`, 'i')
const OTHER_BOX = new RegExp(`${TICK}|${EMPTY_BOX}`, 'i')
/** The first ticked option's word in a line of options. */
const TICKED_OPTION = new RegExp(`${TICK}\\s*([^\\s☐□☑☒✅✔✓\\[(]+)`, 'i')

/** A question, then its answer in the same text: "…? No", "…หรือไม่: เคย". */
const INLINE_QA =
  /^([^\n?？:：]{6,120}(?:[?？]|(?:หรือไม่|หรือเปล่า|ไหม|มั้ย)(?=[ \t:：])))[ \t]*[:：]?[ \t]*([^\n]{1,40})$/

const IF_OPENS = /^\s*(?:ถ้า|หาก|สมมติ|สมมุติ|เผื่อ|if\b|in case\b|suppose\b|assume\b)/i

/**
 * Whether a new clause opens in text[from, to): "if" or a denial no longer
 * holds for what follows it. A clause opens at "but", after a polite ending or
 * a question word and a space, after a gap of two spaces, or at a space
 * followed by someone and a state word, with or without a connective first
 * ("ถ้าเป็นเบาหวานก็ต้องคุมอาหาร ซึ่งผมเป็น…"). Benchmark, 17 Dec: a supposition
 * ran on into the next sentence and hid nothing of what was said as fact.
 */
function opensClause(cues: Node<number>, text: string, from: number, to: number): boolean {
  const tokens = tokenise(cues, text, from, to)
  for (let t = 0; t < tokens.length; t++) {
    const tok = tokens[t] as Token
    if (tok.bits === SPACE) {
      // "ถ้า ผมเป็น…": a space right after the "if" is not a break.
      if (t === 0) continue
      if (tok.end - tok.start > 1) return true
      const before = tokens[t - 1] as Token
      if (before.bits > 0 && (before.bits & (END | QUESTION)) !== 0) return true
      // Only in Thai is a space a break: "If my mom has…" and "If a guest is…"
      // have spaces inside one clause. And a person or an "if" right before it
      // is still the same clause's.
      if (!isThai(text[before.end - 1])) continue
      if (before.bits > 0 && (before.bits & (WHO | TITLE | HYPO | NEG)) !== 0) continue
      if (hasOwnSubject(tokens, t + 1)) return true
      continue
    }
    // Not "เพราะ": a cause is part of the sentence it is in.
    if (tok.bits > 0 && (tok.bits & (STOP | CAUSE)) === STOP) return true
  }
  return false
}

/** From tokens[at]: a connective or two, then a person and a state word. */
function hasOwnSubject(tokens: Token[], at: number): boolean {
  let t = at
  // "ซึ่ง", "ตอนนี้", "จริงๆ": a short word, or one the list knows only as a bridge.
  for (let skipped = 0; skipped < 2 && t < tokens.length; skipped++) {
    const tok = tokens[t] as Token
    if ((tok.bits === 0 && tok.end - tok.start <= 5) || tok.bits === BRIDGE) t++
    else break
  }
  const who = tokens[t]
  if (who === undefined || who.bits <= 0 || (who.bits & (WHO | TITLE)) === 0) return false
  for (t++; t < tokens.length; t++)
    if ((tokens[t] as Token).bits > 0 && ((tokens[t] as Token).bits & STATE) !== 0) return true
  return false
}

function stopBetween(text: string, from: number, to: number): boolean {
  for (let k = from; k < to; k++) if (isHardStop(text, k)) return true
  return false
}

/** The word right before `at` is a person or a state word: หนูท้อง, กำลังท้อง. */
function pressedAgainst(back: Node<number>, text: string, at: number, by: number): boolean {
  const tokens = tokeniseBack(back, text, Math.max(0, at - 24), at)
  // "is Black": English puts a space between.
  const spaced = tokens[tokens.length - 1]?.bits === SPACE && isAsciiLetter(text[at])
  const last = tokens[tokens.length - (spaced ? 2 : 1)]
  return (
    last !== undefined &&
    last.bits > 0 &&
    (last.bits & by) !== 0 &&
    last.end === at - (spaced ? 1 : 0)
  )
}

/** Two terms with only "and", a comma or a space between them. */
function linked(cues: Node<number>, text: string, end: number, next: number): boolean {
  if (next - end > LINK_GAP) return false
  for (const tok of tokenise(cues, text, end, next)) {
    if (tok.bits === SPACE) continue
    if (tok.bits === 0 && /^\d{1,2}[.)]?$/.test(text.slice(tok.start, tok.end))) continue
    if (tok.bits <= 0) return false
    if ((tok.bits & (CONN | BRIDGE)) === 0 || (tok.bits & (STATE | END | STOP)) !== 0) return false
  }
  return true
}

/**
 * After "เป็นโรค": a listed term, a listed decoy, or — read as a condition
 * though it is not listed — the word that follows, up to a space, a digit, a
 * Latin letter, a polite ending or 12 characters.
 */
function readIntro(L: Compiled, text: string, at: number, end: number, raws: Raw[]): number {
  let j = end
  while (j < text.length && /[\s:：\-]/.test(text[j] as string)) j++
  if (text.startsWith('ว่า', j)) j += 3
  // "เป็นโรคไต", "นับถือศาสนาพุธ": the term may begin inside the intro.
  const inside: number[] = []
  for (let k = at + 1; k < end; k++) if ((longest(L.terms, text, k)?.[1] ?? 0) > end) inside.push(k)
  for (const from of [...inside, j]) {
    const m = longest(L.terms, text, from)
    if (m === undefined) continue
    if (m[0].kind === DECOY) return m[1]
    if (m[0].kind !== INTRO && m[0].kind !== BLOOD) {
      const [start, to] = widen(L, text, from, m[1])
      raws.push({
        start,
        end: to,
        // "มีเชื้อสายอินเดีย": a carrier read inside an intro names it, as anywhere.
        kind: m[0].kind === CARRIER || m[0].kind === RESULT ? MAJOR : m[0].kind,
        anchor: end,
        forced: true,
        e: fresh(),
        ...(m[0].name === undefined ? {} : { name: m[0].name }),
      })
      return to
    }
  }
  if (longest(L.openStops, text, j) !== undefined) return j
  let k = j
  while (k < text.length && k - j < OPEN_MAX && isThai(text[k])) {
    if (k > j && longest(L.cues, text, k) !== undefined) {
      const bits = (longest(L.cues, text, k) as [number, number])[0]
      if ((bits & (END | CONN | BRIDGE | STOP | NEG_AFTER | QUESTION)) !== 0) break
    }
    k++
  }
  const thai = [...text.slice(j, k)].filter(isThai).length
  if (thai < 2) return Math.max(end, k)
  // "เป็นโรคอ่อนเพลียเรื้อรัง": what narrows it is hidden with it.
  const [, to] = widen(L, text, j, k)
  raws.push({
    // "เป็นโรคปลอกประสาทอักเสบ": โรค is hidden with the name.
    start: text.startsWith('โรค', j - 3) ? j - 3 : j,
    end: to,
    kind: -1,
    anchor: end,
    forced: true,
    e: fresh(),
  })
  return to
}

function score(
  L: Compiled,
  text: string,
  r: Raw,
  asked: boolean,
): { confidence: number; qualifier?: Qualifier } | undefined {
  const e = r.e
  if (e.animal) return undefined
  if (r.kind === ABBR && !e.state) return undefined
  if (r.result === true && !e.report) return undefined
  if (e.generic) e.who = false
  const major = r.kind === MAJOR || r.kind === ABBR || r.kind === -1
  // "แม่มะเร็ง": a person pressed against a named condition says they have it.
  if (e.who && !e.state && (r.kind === MAJOR || r.kind === ABBR) && !e.place && !e.slang)
    e.state = true
  if (e.place && e.visit) {
    e.state = true
    e.place = false
  }
  let points = major ? BASE_MAJOR : BASE_MINOR
  if (e.who) points += WHO_POINTS
  if (e.state) points += STATE_POINTS
  if (asked) points += ASKED_POINTS
  // "ถ้าเป็นเบาหวานกินได้ไหม": a supposition is asked, as a rule.
  if (e.question && !e.hypo) points -= AGAINST
  if (e.place) points -= AGAINST
  if (e.service) points -= AGAINST
  if (e.brief) points -= AGAINST
  if (e.generic) points -= AGAINST
  if (aboutNews(L, text, r)) points -= AGAINST
  const ceiling = r.kind === MAJOR || r.kind === ABBR ? 100 : MINOR_CEILING
  points = Math.min(points, ceiling)
  let qualifier: Qualifier | undefined
  if (e.neg || e.hypo) {
    points = Math.min(points, QUALIFIED_CEILING)
    qualifier = e.neg ? 'negated' : 'hypothetical'
  }
  if (points < REPORT_FROM) return undefined
  return qualifier === undefined
    ? { confidence: points / 100 }
    : { confidence: points / 100, qualifier }
}

/**
 * The rest of the sentence after a term asks something. The sentence ends at
 * a full stop, a line break, or a polite ending followed by a space:
 * "ตั้งครรภ์ 3 เดือนค่ะ ขอเลื่อนคลาสได้ไหม" asks only about the class.
 */
/** "…, right?" right after a term. */
const CONFIRM_TAG =
  /^\s?(?:อยู่|แล้ว|มาก่อน)?\s?(?:นะ(?:คะ|ครับ)?\s?)?(?:ใช่ไหม|ใช่มั้ย|ใช่มั๊ย|ใช่หรือไม่|ใช่หรือเปล่า|ใช่รึเปล่า|ใช่ป่าว|ใช่มะ)/u

/** A reply that says it is repeating what it was told, not confirming an order or a payment (blind test, 23 Dec). */
const CONFIRMING =
  /(?:ยืนยัน|ทวน|confirm)(?!\s?(?:ออเดอร์|order|คำสั่งซื้อ|การสั่ง|การชำระ|การโอน|ยอด|การจอง|นัด|การจัดส่ง|payment))/iu

function asksAfter(L: Compiled, text: string, end: number): boolean {
  let to = end
  while (
    to < text.length &&
    to - end < 60 &&
    (!isHardStop(text, to) || text[to] === '?' || text[to] === '？')
  )
    to++
  let rest = text.slice(end, to)
  const polite = /(ครับ|ค่ะ|ค่า|คับ|จ้า|จ้ะ|ฮะ)\s/.exec(rest)
  if (polite !== null) rest = rest.slice(0, polite.index)
  rest = rest.toLowerCase()
  return L.asks.test(rest)
}

/** News, statistics or advice in the same sentence: "ผู้ป่วยโควิด 500 ราย". */
function aboutNews(L: Compiled, text: string, r: Raw): boolean {
  let from = r.anchor
  while (from > 0 && r.anchor - from < 60 && !isHardStop(text, from - 1)) from--
  let to = r.end
  while (to < text.length && to - r.end < 60 && !isHardStop(text, to)) to++
  const sentence = text.slice(from, to)
  // Folded: "Feels like I'm in jail" opens with a capital (benchmark, 18 Dec).
  return L.news.test(sentence.toLowerCase()) || /\d\s*ราย(?![ก-๎])/.test(sentence)
}
