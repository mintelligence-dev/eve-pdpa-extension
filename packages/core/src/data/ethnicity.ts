import type { SensitiveLexicon } from '../detectors/sensitive.js'
import { PERSON_CUES } from './person-cues.js'

// Names of peoples that are also names of countries: นักท่องเที่ยวจีน is a
// nationality, not section 26 data. They are read only where a word says
// descent (เชื้อสายจีน, of Chinese descent), as a form's ethnicity value, or
// as the answer to a question about it.
const NATIONS_TH =
  'จีน|ญี่ปุ่น|เกาหลี|เวียดนาม|ญวน|ลาว|เขมร|กัมพูชา|พม่า|เมียนมา|อินเดีย|ไทย|มาเลย์|อินโดนีเซีย|ฟิลิปปินส์' +
  '|ฝรั่ง|ยุโรป|อเมริกัน|แอฟริกัน|อาหรับ|เปอร์เซีย|ปากีสถาน|เนปาล|ฝรั่งเศส|อังกฤษ|เยอรมัน|รัสเซีย|มอญ|ฮ่อ'
const NATIONS_EN =
  'chinese|japanese|korean|vietnamese|lao|laotian|khmer|cambodian|burmese|indian|thai|malay|indonesian|filipino' +
  '|european|african|arab|persian|pakistani|nepali|french|british|german|russian|mexican|irish|italian'

/** Every prefix joined to every name, with and without a space. */
const join = (prefixes: string, names: string, space: boolean): string =>
  prefixes
    .split('|')
    .flatMap((p) => names.split('|').flatMap((n) => (space ? [p + n, `${p} ${n}`] : [`${p} ${n}`])))
    .join('|')

/** Every name with each suffix after a space: "chinese descent". */
const before = (names: string, suffixes: string): string =>
  names
    .split('|')
    .flatMap((n) => suffixes.split('|').map((s) => `${n} ${s}`))
    .join('|')

/**
 * Words that say a person's race or ethnic origin, for the ETHNICITY entity
 * (PDPA section 26: "เชื้อชาติ เผ่าพันธุ์").
 *
 * Self-written for this package (data/LICENCES.md). Read the same way as
 * HEALTH_LEXICON and RELIGION_LEXICON: it counts when the sentence ties it to
 * someone. Nationality is not section 26 data, and the same word names both
 * (ลูกค้าคนจีน is most likely a tourist), so a country's name alone is never
 * read; only peoples that are no country's name (ม้ง, กะเหรี่ยง, มลายู) are.
 *
 * Short names that sit in other words are read only with ชาว or เผ่า before
 * them: เย้า in หยอกเย้า, ส่วย in เก็บส่วย, กุย in กุยช่าย, มานิ in มานิตย์.
 * Slurs are left out: they say what the speaker thinks, and แขก is a guest.
 */
export const ETHNICITY_LEXICON: SensitiveLexicon = {
  id: 'ethnicity',
  licence: 'MIT (self-written)',
  version: '0.1',
  entity: 'ETHNICITY',

  // One people per entry, every way it is written; the first is its name.
  major: [
    'ชาวเขา|ชาวไทยภูเขา|hill tribe|hill-tribe',
    'ม้ง|ชาวม้ง|ชาวมง|ชาวแม้ว|เผ่าแม้ว|hmong|hmoong|mong',
    'กะเหรี่ยง|กระเหรี่ยง|กะเหรียง|กระเหรียง|ปกาเกอะญอ|ปกากะญอ|karen',
    'อาข่า|ชาวอีก้อ|เผ่าอีก้อ|akha',
    'ลีซู|ลีซอ|lisu',
    'ลาหู่|มูเซอ|lahu',
    'เมี่ยน|ชาวเย้า|เผ่าเย้า|iu mien',
    'ชาวลัวะ|เผ่าลัวะ|ละว้า|ชาวขมุ|เผ่าขมุ|มลาบรี',
    'มอแกน|มอแกลน|อูรักลาโว้ย|ชาวเล|moken',
    'ซาไก|ชาวมานิ|เผ่ามานิ|มันนิ',
    'มลายู|ชาวมลายู|malay',
    'ไทใหญ่|ไทยใหญ่|ไตใหญ่|ชาวไต|shan',
    'มอญ|ชาวมอญ|รามัญ|mon',
    'จีนฮ่อ|ชาวจีนฮ่อ|ชาวฮ่อ',
    'ไทลื้อ|ไทยลื้อ|ไทยวน|ไทพวน|ไทยพวน|ลาวพวน|ผู้ไท|ภูไท|ชาวญ้อ|ไทญ้อ|ชาวกูย|ชาวกวย|ชาวส่วย|ชาวโซ่|ชาวยอง|คนยอง|ไทยอง|ชาวชอง|ไทดำ|ลาวโซ่ง|ลาวครั่ง|ลาวเวียง|ไทเขิน|ไทยเขิน',
    'คนผิวดำ|คนผิวสี|คนผิวขาว|black|white|asian|african american|african-american|caucasian|hispanic|ฮิสแปนิก|latino|latina|native american|first nations',
    'ลูกครึ่ง|mixed race|mixed-race|mixed heritage|mixed-heritage|biracial|multiracial',
  ],

  // Descent said outright: เชื้อสายจีน, of Chinese descent. They say "has it" themselves.
  carriers: [
    join('เชื้อสาย|เชื่อสาย|สายเลือด|มีเลือด|ลูกครึ่ง', NATIONS_TH, true) +
      '|' +
      // With a space, เชื้อชาติ is a form label: `labels` reads it.
      join('เชื้อชาติ|ชาติพันธุ์', NATIONS_TH, false).replaceAll(' ', '') +
      '|' +
      before(NATIONS_EN, 'descent|ancestry|heritage|origin') +
      '|' +
      join('ethnically|ethnic|half', NATIONS_EN, false) +
      '|' +
      NATIONS_EN.split('|')
        .flatMap((n) => [`half-${n}`, `${n}-american`])
        .join('|'),
  ],

  // Black, White and Asian are also colours and markets: read only right
  // after a state word ("my wife is Black"). Karen is also a name, Mon a day,
  // Malay a language and a food.
  pressed: 'black|white|asian|karen|mon|mong|malay',
  pressedByState: true,

  minor: [],
  signs: '',
  abbreviations: '',

  // Longer words that start like a people's name and are not one.
  decoys:
    'ผ้าม้ง|ผ้าปักม้ง|ตลาดม้ง|ดอยม้ง|ม้งดอยปุย|หมู่บ้านม้ง|ชุดม้ง' +
    '|กะเหรี่ยงคอยาว|หมู่บ้านกะเหรี่ยง|ผ้ากะเหรี่ยง|ผ้าทอกะเหรี่ยง|ชุดกะเหรี่ยง' +
    '|สะพานมอญ|บางมอญ|เกาะมอญ|ข้าวแช่มอญ|ภาษามลายู|มลายูถิ่น|ภาษาไทใหญ่|ข้าวซอยไทใหญ่' +
    '|ลูกครึ่งชิวาวา|ลูกครึ่งปอม|ลูกครึ่งพุดเดิ้ล|ลูกครึ่งไซบีเรียน|ชาวเขาวง|ชาวเลย|ชาวเลียง|คนผิวขาวใส' +
    '|ครีมผิวขาว|ครีมผิวดำ',

  // Narrow a people and are hidden with it: ลูกครึ่ง|ไทย-ญี่ปุ่น, เชื้อสายจีน|แต้จิ๋ว.
  parts: {
    after:
      'แต้จิ๋ว|ไหหลำ|แคะ|ฮกเกี้ยน|กวางตุ้ง|ยูนนาน|ขาว|ดำ|สกอว์|โปว์|-' +
      NATIONS_TH.split('|').join('|-') +
      // ชาวเขา|เผ่าม้ง: the tribe named after the group.
      '|เผ่า' +
      'ม้ง|กะเหรี่ยง|อาข่า|อีก้อ|ลีซู|ลีซอ|ลาหู่|มูเซอ|เย้า|เมี่ยน|ลัวะ|ขมุ|มลาบรี|แม้ว'.split('|').join('|เผ่า'),
    before: '',
    lead: 'ชาว|เผ่า|ชนเผ่า|คน',
  },

  // "Of … descent", read even when the people is not listed.
  intros: 'มีเชื้อสาย|เชื้อสาย|เชื่อสาย|เชื้อชาติ|ชาติพันธุ์|กลุ่มชาติพันธุ์',

  // A form label with no colon: "เชื้อชาติ ไทย สัญชาติ ไทย" on an ID card.
  labels: 'เชื้อชาติ|เชื่อชาติ|เชือชาติ|เผ่าพันธุ์|ชาติพันธุ์',

  openStops: 'อะไร|ไหน|ใด|นี้|นั้น|ไหม|มั้ย|หรือ|และ|กับ|ข้อมูล|ศาสนา|เดียวกัน|สัญชาติ',

  cues: {
    // Patients, guides and a Chinese-Thai family's elders are people here:
    // nothing about health hangs on "ผู้ป่วย" in this list.
    who:
      PERSON_CUES.who +
      "|you are|you're|you’re|เมีย|ผู้ป่วย|คนไข้|ไกด์|คนขับ|แม่บ้าน|แม่ครัว|พ่อครัว|พี่เลี้ยง|คนสวน|เจ้าของบัตร|ผู้ถือบัตร|เฮา|บ่าว|อากง|อาม่า|เตี่ย|อาแปะ|อาซิ้ม|อาโกว" +
      '|driver|cook|guide|nanny|maid|worker|housekeeper|our',
    titles: PERSON_CUES.titles,
    state: PERSON_CUES.state + '|เป็นชาว|เป็นคน|เป็นเผ่า|เป็นลูกครึ่ง|เกิดเป็น|มีเชื้อ|is|are|was|identifies as',
    // A label: "เชื้อชาติ: ไทย" on a form line.
    report: 'บัตรระบุว่า|ทะเบียนระบุว่า|เชื้อชาติ|race|ethnicity|as a|as an',
    bridge:
      PERSON_CUES.bridge +
      '|ชาว|คน|เผ่า|ชนเผ่า|กลุ่มชาติพันธุ์|ไทย|คนไทย|ชาวไทย|เชื้อสาย|ลูกหลาน|อู้ว่า|บอกว่า|ว่า|คนสุดท้าย|คนแรก|คนใหม่|คนเก่า|คนนี้|คนนั้น|ท่านนี้|ท่านนั้น|รุ่นที่|ที่บ้านเป็น|พื้นเพ|พื้นเพเป็น',
    connector: PERSON_CUES.connector,
    end: PERSON_CUES.end,
    terminator: PERSON_CUES.terminator,
    cause: 'เพราะ|เพราะว่า|เนื่องจาก|because|due to',
    neg: PERSON_CUES.neg + '|ไม่ได้เป็นชาว|ไม่ใช่ชาว|ไม่ใช่คน|ไม่ได้มีเชื้อสาย',
    negAfter: PERSON_CUES.negAfter,
    hypo:
      PERSON_CUES.hypo +
      '|อาจจะเป็น|อาจเป็น|อาจจะ|เดาว่า|คาดว่า|น่าจะเป็น|น่าจะ|สงสัยว่า|คิดว่า|ไม่แน่ใจว่า|maybe|might be|probably|i think|i guess|not sure',
    // "ชาวม้งหรือชาวกะเหรี่ยงคะ": one or the other, asked.
    question: PERSON_CUES.question + '|หรือชาว|หรือคน|หรือเผ่า|ใช่ไหม|ใช่มั้ย|ใช่หรือไม่|ใช่หรือเปล่า',
    // A product, place, language or event named right before the people.
    place:
      'ผ้า|ผ้าทอ|ผ้าปัก|ชุด|ลาย|เครื่องเงิน|ของฝาก|สินค้า|ร้าน|ร้านอาหาร|อาหาร|เมนู|กาแฟ|ข้าว|ตลาด|หมู่บ้าน|ชุมชน|ดอย|บ้าน|ศูนย์' +
      '|พิพิธภัณฑ์|โฮมสเตย์|ทัวร์|ภาษา|เพลง|ระบำ|การแสดง|เทศกาล|ประเพณี|วัฒนธรรม|พิธี|งาน|ปีใหม่|หนังสือ|บทความ|ภาพยนตร์|หนัง' +
      '|food|restaurant|village|market|language|culture|festival|art|music|textile',
    visit: '',
    service: 'สำหรับ|เหมาะกับ|เหมาะสำหรับ|ให้บริการ|รองรับ|ต้อนรับ|for',
    // คนไทย is not "anyone" here: คนไทยเชื้อสายจีน is one person's descent.
    generic:
      PERSON_CUES.generic
        .split('|')
        .filter((w) => w !== 'คนไทย')
        .join('|') + '|ทั่วโลก|ส่วนใหญ่|หลายคน|ประชากร|ผู้อพยพ|ผู้ลี้ภัย',
    slang: '',
    animal: PERSON_CUES.animal + '|พันธุ์|สายพันธุ์|breed',
  },

  // Read anywhere in the sentence: news, history, culture.
  news: PERSON_CUES.news + '|ประวัติศาสตร์|ตั้งถิ่นฐาน|มีประชากร|ชนกลุ่มน้อย|นักวิจัย|history',

  asking: PERSON_CUES.asking,
  defines: PERSON_CUES.defines,

  // The other side's last message asked about origin.
  asked: 'เชื้อชาติ|เชื้อสาย|ชาติพันธุ์|เผ่า|race|ethnic|ethnicity|descent',

  // A field whose value is a race or people. Nationality (สัญชาติ) is not one.
  keys: '=race|=racial|ethnic|เชื้อชาติ|เชื่อชาติ|เชือชาติ|ชาติพันธุ์|เผ่าพันธุ์|=เผ่า|=tribe|เชื้อสาย',
  minorKeys: '',

  none: '-|n/a|na|null|nil|ไม่ระบุ|ไม่ต้องการระบุ|prefer not to say',

  // The answer to "what ethnicity?" is the data, a country's name included.
  nothing: `${NATIONS_TH}|${NATIONS_EN}|คนไทย|ชาวไทย|ไทยแท้|asian|black|white|mixed|ลูกครึ่ง`,

  blood: '',
}
