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
  readonly signs: string
  readonly abbreviations: string
  readonly decoys: string
  readonly intros: string
  readonly openStops: string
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
const REPORT_FROM = 50

const BACK = 50
const AHEAD = 20
const LINK_GAP = 12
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
  readonly news: readonly string[]
  readonly asking: readonly string[]
  readonly defines: readonly string[]
  readonly asked: readonly string[]
  readonly keys: readonly string[]
  readonly minorKeys: readonly string[]
  readonly none: ReadonlySet<string>
  readonly abbreviations: ReadonlySet<string>
  readonly pressed: ReadonlySet<string>
}

const isAsciiLetter = (ch: string | undefined): boolean =>
  ch !== undefined && ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z'))
const isAsciiWord = (ch: string | undefined): boolean =>
  isAsciiLetter(ch) || (ch !== undefined && ch >= '0' && ch <= '9')
const isThai = (ch: string | undefined): boolean => ch !== undefined && ch >= 'ก' && ch <= '๎'
const isSpace = (ch: string | undefined): boolean => ch === ' ' || ch === '\t'
const lower = (ch: string): string => (ch >= 'A' && ch <= 'Z' ? ch.toLowerCase() : ch)

function insert<T>(root: Node<T>, word: string, value: T, merge?: (a: T, b: T) => T): void {
  let node = root
  for (const ch of word.toLowerCase()) {
    let child = node.next.get(ch)
    if (child === undefined) {
      child = { next: new Map() }
      node.next.set(ch, child)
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

  const result: Compiled = {
    terms,
    cues,
    cuesBack,
    openStops,
    news: split(lexicon.news),
    asking: split(lexicon.asking),
    defines: split(lexicon.defines ?? ''),
    asked: split(lexicon.asked),
    keys: split(lexicon.keys),
    minorKeys: split(lexicon.minorKeys),
    none: new Set(split(lexicon.none)),
    abbreviations: new Set(split(lexicon.abbreviations)),
    pressed: new Set(split(lexicon.pressed)),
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
}

/** Read back from `anchor` along the unbroken run of known words. */
function readBack(
  back: Node<number>,
  text: string,
  anchor: number,
  e: Evidence,
  carries: boolean,
  asks: boolean,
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
  for (let t = tokens.length - 1; t >= 0; t--) {
    const tok = tokens[t] as Token
    if (tok.bits === SPACE) {
      const before = tokens[t - 1]
      if (before !== undefined && before.bits > 0 && (before.bits & END) !== 0) {
        reachedStart = true
        break
      }
      continue
    }
    if (tok.bits === 0) {
      // A list number, or a small number inside a phrase: "1. เบาหวาน", "type 2".
      if (/^\d{1,2}[.)]?$/.test(text.slice(tok.start, tok.end))) continue
      // A name after a title, with or without a surname: คุณสมชาย, นายสมชาย ใจดี.
      let k = t
      if (isName(text, tokens[k]) && tokens[k - 1]?.bits === SPACE && isName(text, tokens[k - 2]))
        k -= 2
      const before = tokens[k - 1]
      if (
        isName(text, tokens[k]) &&
        before !== undefined &&
        before.bits > 0 &&
        (before.bits & TITLE) !== 0
      ) {
        e.who = true
        earliest = before.bits
        onlyBridges = false
        t = k - 1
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
      break
    }
    if ((tok.bits & (END | STOP)) !== 0) {
      reachedStart = true
      break
    }
    if ((tok.bits & CHAIN) === 0) {
      reachedStart = false
      break
    }
    const b = tok.bits
    if ((b & (WHO | TITLE)) !== 0) e.who = true
    if ((b & STATE) !== 0) e.state = true
    if ((b & REPORT) !== 0) e.who = e.state = true
    if ((b & NEG) !== 0) e.neg = true
    if ((b & HYPO) !== 0) e.hypo = true
    // "สวัสดีทุกคน เพิ่งรู้ว่าตัวเองมี…": anyone, only when no one nearer was named.
    if ((b & GENERIC) !== 0 && !e.who) e.generic = true
    if ((b & SERVICE) !== 0) e.service = true
    if ((b & VISIT) !== 0) e.visit = true
    if ((b & ANIMAL) !== 0) e.animal = true
    if (nearest && (b & PLACE) !== 0 && (b & (STATE | WHO)) === 0) e.place = true
    nearest = false
    earliest = b
    if ((b & ~BRIDGE) !== 0) onlyBridges = false
    if (t === 0) reachedStart = atStart
  }
  if (tokens.length === 0) reachedStart = atStart
  // A sentence that starts with "is", "if" or "not" speaks of the writer.
  if (reachedStart && !e.who && (earliest & (STATE | REPORT | NEG | HYPO | VISIT)) !== 0)
    e.who = true
  // "ฟอกไตสัปดาห์ละ 3 ครั้งค่ะ", "กรุ๊ปเลือด: A": a term that says "has it"
  // itself, opening the sentence, is the writer's own — unless the sentence
  // asks something: "ฟอกไตที่ไหนดีคะ" may be for anyone.
  if (reachedStart && !e.who && carries && onlyBridges && !asks) e.who = true
}

function isName(text: string, tok: Token | undefined): boolean {
  if (tok === undefined || tok.bits !== 0) return false
  const name = text.slice(tok.start, tok.end)
  return name.length <= NAME_MAX && [...name].every(isThai)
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
  e: Evidence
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
})

const BLOOD_GROUP =
  /^([\s:：]*(?:(?:คือ|เป็น|is)\s*)?)((?:ab|a|b|o|เอบี|เอ|บี|โอ)(?:\s?(?:rh)?\s?[+\-−]|\s?(?:บวก|ลบ))?)/i

/** A field and its value: JSON, a form line or query string, an XML element. */
/** Field shapes, each with how many characters follow the value in a match. */
const FIELDS: readonly [RegExp, (key: string) => number][] = [
  [/"([^"\n]{1,40})"\s*:\s*"([^"\n]{1,64})"/g, () => 1],
  [
    /(?:^|[\n;&|,{])[ \t]*([A-Za-zก-๙][A-Za-zก-๙_ .\-]{0,29}?)[ \t]*[=:：][ \t]*([^\s;&|,<>"'][^\n;&|,<>"']{0,63})/g,
    () => 0,
  ],
  [/<([A-Za-z_]{1,30})>([^<\n]{1,64})<\/\1>/g, (key) => key.length + 3],
  // {'religion': 'Hindu'}, as Python prints a dict.
  [/'([^'\n]{1,40})'\s*:\s*'([^'\n]{1,64})'/g, () => 1],
  // religion: "Christian"
  [
    /(?:^|[\n;&|,{])[ \t]*([A-Za-zก-๙][A-Za-zก-๙_ .\-]{0,29}?)[ \t]*[=:：][ \t]*["']([^"'\n]{1,64})["']/g,
    () => 1,
  ],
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
      const text = input.text
      const out: Candidate[] = []
      const asked =
        ctx.previous !== undefined &&
        L.asked.some((w) => ctx.previous?.includes(w)) &&
        // An article that names a condition did not ask about the reader's.
        L.asking.some((w) => ctx.previous?.includes(w)) &&
        isAnswer(text, ctx.previous)

      // A field named for health holds health, whatever its value.
      const keyed: [number, number][] = []
      for (const [re, tail] of FIELDS) {
        if (!/["=:：<]/.test(text)) break
        re.lastIndex = 0
        for (let m = re.exec(text); m !== null; m = re.exec(text)) {
          const key = (m[1] as string).toLowerCase().replace(/[\s_\-.]/g, '')
          // "dx" is a whole key; "idx" is not a diagnosis.
          if (
            !L.keys.some((k) => (k.length < 4 && /^[a-z]+$/.test(k) ? key === k : key.includes(k)))
          )
            continue
          const value = (m[2] as string).trimEnd()
          const start = m.index + m[0].length - (m[2] as string).length - tail(m[1] as string)
          const end = start + value.length
          if (keyed.some(([s]) => s === start)) continue
          keyed.push([start, end])
          const none = L.none.has(value.trim().toLowerCase())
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
                  confidence: L.minorKeys.some((k) => key.includes(k)) ? MINOR_CEILING / 100 : 1,
                  detector: id,
                },
          )
        }
      }
      const inKeyed = (at: number): boolean => keyed.some(([s, e]) => at >= s && at < e)

      const raws: Raw[] = []
      let i = 0
      while (i < text.length) {
        const ch = text[i] as string
        if (!isThai(ch) && !isAsciiLetter(ch)) {
          i++
          continue
        }
        const m = longest(L.terms, text, i)
        if (m === undefined || inKeyed(i)) {
          i++
          continue
        }
        const [term, end] = m
        if (term.kind === DECOY) {
          i = end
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
          if (g !== null && !isThai(text[groupEnd]) && !isAsciiLetter(text[groupEnd])) {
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
          !pressedAgainst(L.cuesBack, text, i)
        ) {
          i = end
          continue
        }
        const carries = term.kind === SIGN || term.kind === CARRIER
        raws.push({
          start: i,
          end,
          kind: carries && term.kind === CARRIER ? MAJOR : term.kind,
          anchor: i,
          forced: carries,
          e: fresh(),
          ...(term.name === undefined ? {} : { name: term.name }),
        })
        i = end
      }

      // The answer to "what blood group?" may be the group alone.
      if (
        asked &&
        raws.length === 0 &&
        lexicon.blood !== '' &&
        /กรุ๊ปเลือด|หมู่เลือด|blood/.test(ctx.previous ?? '')
      ) {
        const g = /^\s*(ab|a|b|o|เอบี|เอ|บี|โอ)(?:\s?[+\-−])?(?![A-Za-zก-๎]|\s*[A-Za-z])/i.exec(text)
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

      for (const r of raws) {
        // A reply going out (a bot's answer, an article) explains a treatment;
        // only the person writing in says "ฟอกไตสัปดาห์ละ 3 ครั้งค่ะ" of themselves.
        const forAnyone = r.forced && (ctx.boundary === 'outbound' || asksAfter(L, text, r.end))
        readBack(L.cuesBack, text, r.anchor, r.e, r.forced, forAnyone)
        readAhead(L.cues, text, r.end, r.e)
        if (r.forced) r.e.state = true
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
          !stopBetween(text, prev.end, r.start)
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
          }
          for (let k = a; k <= b; k++) {
            const e = (raws[k] as Raw).e
            e.who = shared.who
            e.state = shared.state
            e.neg = shared.neg
            e.hypo = shared.hypo
            e.question = shared.question
            e.generic = shared.generic
          }
        }
        a = b + 1
      }

      for (const r of raws) {
        if (inKeyed(r.start)) continue
        const c = score(L, text, r, asked)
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

function stopBetween(text: string, from: number, to: number): boolean {
  for (let k = from; k < to; k++) if (isHardStop(text, k)) return true
  return false
}

/** The word right before `at` is a person or a state word: หนูท้อง, กำลังท้อง. */
function pressedAgainst(back: Node<number>, text: string, at: number): boolean {
  const tokens = tokeniseBack(back, text, Math.max(0, at - 12), at)
  const last = tokens[tokens.length - 1]
  return (
    last !== undefined &&
    last.bits > 0 &&
    (last.bits & (WHO | STATE | BRIDGE)) !== 0 &&
    last.end === at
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
  // "เป็นโรคไต": the term may begin with the intro's own โรค.
  for (const from of text.slice(at, end).endsWith('โรค') ? [end - 3, j] : [j]) {
    const m = longest(L.terms, text, from)
    if (m === undefined) continue
    if (m[0].kind === DECOY) return m[1]
    if (m[0].kind !== INTRO && m[0].kind !== BLOOD) {
      raws.push({
        start: from,
        end: m[1],
        kind: m[0].kind,
        anchor: end,
        forced: true,
        e: fresh(),
        ...(m[0].name === undefined ? {} : { name: m[0].name }),
      })
      return m[1]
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
  raws.push({ start: j, end: k, kind: -1, anchor: end, forced: true, e: fresh() })
  return k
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
  if (e.question) points -= AGAINST
  if (e.place) points -= AGAINST
  if (e.service) points -= AGAINST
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
  return [...L.asking, ...L.defines].some((w) => rest.includes(w))
}

/** News, statistics or advice in the same sentence: "ผู้ป่วยโควิด 500 ราย". */
function aboutNews(L: Compiled, text: string, r: Raw): boolean {
  let from = r.anchor
  while (from > 0 && r.anchor - from < 60 && !isHardStop(text, from - 1)) from--
  let to = r.end
  while (to < text.length && to - r.end < 60 && !isHardStop(text, to)) to++
  const sentence = text.slice(from, to)
  return L.news.some((w) => sentence.includes(w)) || /\d\s*ราย(?![ก-๎])/.test(sentence)
}
