import type { SensitiveLexicon } from '../detectors/sensitive.js'
import { PERSON_CUES } from './person-cues.js'

/**
 * Words that say a person has a disability, for the DISABILITY entity (PDPA
 * section 26 names "ความพิการ" beside health data).
 *
 * Self-written for this package (data/LICENCES.md). The line with HEALTH is
 * the seven kinds of disability in Thai disability law: seeing, hearing or
 * speaking, moving, mind or behaviour, intellect, learning, and autism. A
 * diagnosis that causes one (a stroke, glaucoma, depression) stays health data.
 *
 * Read the same way as HEALTH_LEXICON: it counts when the sentence ties it to
 * someone. A wheelchair or a cane may be for a week, so using one is reported
 * under the default threshold; a disability card, a white cane, a prosthesis
 * or sign language says it outright. Slurs are left out.
 */
export const DISABILITY_LEXICON: SensitiveLexicon = {
  id: 'disability',
  licence: 'MIT (self-written)',
  version: '0.1',
  entity: 'DISABILITY',

  // One kind per entry, every way it is written; the first is its name.
  major: [
    'ตาบอด|ตาบอดสนิท|สูญเสียการมองเห็น|เสียการมองเห็น|blindness|congenital blindness|ตาเทียม|visual impairment|vision impairment|สายตาเลือนราง|บกพร่องทางการมองเห็น|พิการทางการมองเห็น|พิการทางสายตา|blind|legally blind|visually impaired|low vision',
    'หูหนวก|หูตึง|หูไม่ได้ยิน|สูญเสียการได้ยิน|เสียการได้ยิน|ใบ้|profoundly deaf|deafness|พูดไม่ได้ตั้งแต่เกิด|hearing loss|deaf-blind|บกพร่องทางการได้ยิน|พิการทางการได้ยิน|เป็นใบ้|หูหนวกเป็นใบ้|พิการทางการสื่อความหมาย' +
      '|deaf|hard of hearing|hearing impaired',
    'พิการ|คนพิการ|ผู้พิการ|ขาพิการ|แขนพิการ|พิการแขนขา|พิการทางการเคลื่อนไหว|พิการทางร่างกาย|ทุพพลภาพ' +
      '|ขาขาด|แขนขาด|ขาด้วน|แขนด้วน|ขาเทียม|แขนเทียม|มือเทียม|อัมพาต|อัมพฤกษ์|double amputee|paralysed from the waist down|paralyzed from the waist down|paralysed on the|paralyzed on the|paralysed down|paralyzed down|paraplegic|quadriplegic|tetraplegic|amputee' +
      '|has a disability|have a disability|with a disability|with disabilities' +
      '|disabled person|physically disabled|mentally disabled',
    'พิการทางจิต|พิการทางจิตใจ|ความพิการทางจิต|psychosocial disability',
    "บกพร่องทางสติปัญญา|พิการทางสติปัญญา|ปัญญาอ่อน|intellectually disabled|ดาวน์ซินโดรม|ดาวน์ซินโดรมส์|ดาวซินโดรม|ดาวน์ซินโดม|down syndrome|down's syndrome|down’s syndrome|downs syndrome|intellectual disability",
    'บกพร่องทางการเรียนรู้|พิการทางการเรียนรู้|ดิสเล็กเซีย|ดิสเลกเซีย|ดิสแคลคูเลีย|dyslexia|dyslexic|dyscalculia|learning disability',
    'ออทิสติก|ออทิซึม|ออทิสซึม|ออติสติก|ออทิสติด|ออทิสติค|กลุ่มอาการออทิสติก|autism|autistic|on the spectrum|autism spectrum|autism spectrum disorder|asd',
    'สมองพิการ|cerebral palsy',
  ],

  // Say it outright, with someone: a card, a benefit, a prosthesis, sign language.
  carriers: [
    'บัตรคนพิการ|บัตรผู้พิการ|บัตรประจำตัวคนพิการ|ใส่ตาเทียม|disabled parking permit|disabled badge|ทำบัตรคนพิการ|ได้เบี้ยคนพิการ|รับเบี้ยคนพิการ|เบี้ยความพิการ|รับเบี้ยความพิการ|ได้เบี้ยความพิการ|จดทะเบียนคนพิการ|ขึ้นทะเบียนคนพิการ' +
      '|ใส่ขาเทียม|ใส่แขนเทียม|ใช้ขาเทียม|ใช้แขนเทียม|ใช้ไม้เท้าขาว|ถือไม้เท้าขาว|ไม้เท้าขาว|communicates in sign language|ใช้ภาษามือ|คุยภาษามือ|สื่อสารด้วยภาษามือ' +
      '|uses sign language|prosthetic leg|prosthetic arm|white cane|disability card',
  ],

  pressed: '',

  minor: [],

  // A device that may be for a while: reported, not hidden, at the default threshold.
  signs:
    'wheelchair user|wheelchair-bound|นั่งวีลแชร์|ใช้วีลแชร์|นั่งรถเข็น|ใช้รถเข็น|ใช้ไม้เท้า|ใช้ไม้ค้ำ|ใช้ไม้ค้ำยัน|ใส่เครื่องช่วยฟัง|ใช้เครื่องช่วยฟัง|ใช้วอล์คเกอร์' +
    '|uses a wheelchair|in a wheelchair|uses a cane|wears a hearing aid|hearing aid',

  abbreviations: '',

  // Longer words that start like one and are not: idioms, health conditions,
  // places and services named for disabled people, and English senses of
  // "blind" and "deaf" that are no one's.
  decoys:
    'ใบ้หวย|คำใบ้|ให้ใบ้|บอกใบ้|ใบ้ให้|ใบ้คำ|เกมใบ้|ตาบอดสี|ตาบอดคลำช้าง|ตาบอดได้แว่น|อัมพาตใบหน้า|หัวใจพิการ|หูหนวกตาบอด|อึ้งเป็นใบ้|นิ่งเป็นใบ้|เงียบเป็นใบ้' +
    '|ทางลาดคนพิการ|ห้องน้ำคนพิการ|ที่จอดรถคนพิการ|ลิฟต์คนพิการ|มูลนิธิคนพิการ|ศูนย์บริการคนพิการ|กีฬาคนพิการ|สมาคมคนพิการ' +
    '|สมาคมคนตาบอด|โรงเรียนสอนคนตาบอด|โรงเรียนคนตาบอด|โรงเรียนโสตศึกษา|พิการทางสมอง' +
    '|color blind|colour blind|colorblind|blind spot|blind date|double-blind|double blind|blindfold|deaf ears' +
    '|turn a blind eye|turned a blind eye|fell on deaf ears|falls on deaf ears',

  // Narrow a disability and are hidden with it: ตาบอด|ทั้งสองข้าง, อัมพาต|ครึ่งล่าง.
  parts: {
    after:
      'แต่กำเนิด|ตั้งแต่เกิด|ทั้งสองข้าง|ข้างเดียว|ข้างซ้าย|ข้างขวา|ถาวร|ครึ่งล่าง|ครึ่งซีก|ครึ่งตัว|ทั้งตัว|ช่วงล่าง' +
      '|ทางการเคลื่อนไหว|ทางการมองเห็น|ทางการได้ยิน|ทางสติปัญญา|ทางการเรียนรู้|ทางจิต|ทางร่างกาย|ทางสายตา',
    before: 'severe|profound|partial|total',
    lead: 'ผู้|คน',
    counted: 'ระดับ|ประเภทที่|ประเภท|level',
  },

  // "Disabled in …": what follows is read as a disability even when it is not listed.
  intros: 'พิการทาง|บกพร่องทาง|ความพิการประเภท|ความพิการทาง|พิการด้าน',

  openStops: 'อะไร|ไหน|ใด|นี้|นั้น|ไหม|มั้ย|หรือ|และ|กับ|ไหม|บ้าง',

  cues: {
    // Patients and the elderly are people here: nothing about health hangs on
    // "ผู้ป่วย" in this list.
    who:
      PERSON_CUES.who +
      "|you are|you're|you’re|เมีย|ผู้ป่วย|คนไข้|ผู้สูงอายุ|คนในบ้าน|คนในครอบครัว|สมาชิกในครอบครัว|ในครอบครัว|ผู้รับ|ผู้เดินทาง|ผู้เข้าพัก|ผู้ใช้บริการ|pax|เด็ก|เด็กหญิง|เด็กชาย|กู|กุ|ป้อ|ป้อเฮา|beneficiary|client|child|employees|colleagues|ไกด์|คนขับ|แม่บ้าน|driver|cook|guide|nanny|maid|worker|our",
    titles: PERSON_CUES.titles,
    state:
      PERSON_CUES.state +
      '|เป็นคน|กลายเป็น|ถือ|turns out to be|turned out to be|อยู่ใน|อยู่ในกลุ่ม|ได้รับบาดเจ็บจน|is|are|was|became|has been|identifies as',
    report: 'บัตรระบุว่า|ทะเบียนระบุว่า|ความพิการ|disability|as a|as an',
    bridge:
      PERSON_CUES.bridge +
      '|ที่|ที่เป็น|ตั๋ว|ตั๋วเอง|เนี่ย|ตอนนี้|ทุกวันนี้|แล้ว|จน|ภาวะ|เป็นภาวะ|คนโต|คนเล็ก|คนกลาง|คนแรก|คนสุดท้อง|มือ|เท้า|แขน|ขา|ตา|หู|ซ้าย|ขวา|เกิดมา|มีความ|มีภาวะ|ข้าง|ตั้งแต่เกิด|มาแต่กำเนิด|ตามวัย|ตั้งแต่เด็ก|หลังอุบัติเหตุ|หลังผ่าตัด',
    connector: PERSON_CUES.connector,
    end: PERSON_CUES.end,
    terminator: PERSON_CUES.terminator,
    cause: 'เพราะ|เพราะว่า|เนื่องจาก|because|due to',
    // "ไม่เคยหูหนวก": here the term is the state itself, so "never" denies it;
    // in health it may be "never treated" (benchmark, 17 Dec).
    neg: PERSON_CUES.neg + '|ไม่ได้พิการ|ไม่พิการ|ไม่ได้เป็นคนพิการ|ไม่เคย',
    negAfter: PERSON_CUES.negAfter,
    hypo: PERSON_CUES.hypo,
    // "…ใช่ไหมคะ": a bot checking what it heard asks.
    question: PERSON_CUES.question + '|ใช่ไหม|ใช่มั้ย|ใช่หรือไม่|ใช่หรือเปล่า',
    // A place, service, product or story named right before the term.
    place:
      'หอผู้ป่วย|แผนก|คลินิก|วอร์ด|ส่วนลด|ทางลาด|ห้องน้ำ|ที่จอดรถ|ลิฟต์|ที่นั่ง|ห้องพัก|มูลนิธิ|ศูนย์|สมาคม|ชมรม|กีฬา|โรงเรียน|ร้าน|สินค้า|อุปกรณ์|ทัวร์' +
      '|หนังสือ|บทความ|ภาพยนตร์|หนัง|ละคร|โครงการ|สวัสดิการ|กองทุน|สิทธิ|นโยบาย|ข่าว' +
      '|toilet|parking|ramp|seat|room|school|charity|foundation|sport|sports|film|movie',
    visit: '',
    service: 'สำหรับ|เหมาะกับ|เหมาะสำหรับ|ให้บริการ|รองรับ|ต้อนรับ|ช่วยเหลือ|for|accessible',
    // "ลูกที่เป็นออทิสติก" is one child: ที่เป็น is a bridge here.
    generic:
      PERSON_CUES.generic
        .split('|')
        .filter((w) => w !== 'ที่เป็น' && w !== 'ที่ป่วย')
        .join('|') + '|ทั่วไป|ส่วนใหญ่|ทั่วประเทศ|ทุกประเภท|ผู้พิการที่|คนพิการที่',
    slang: '',
    animal: PERSON_CUES.animal,
  },

  // Read anywhere in the sentence: news, statistics, law.
  news: PERSON_CUES.news + '|ทั่วประเทศ|ล้านคน|พ.ร.บ.|กฎหมาย|ประกาศกระทรวง|statistics',

  asking: PERSON_CUES.asking,
  defines: PERSON_CUES.defines,

  // The other side's last message asked about it.
  asked:
    'พิการ|ความพิการ|ทุพพลภาพ|disab|ความต้องการพิเศษ|โรคประจำตัว|ความช่วยเหลือ|assistance|should know|ประวัติ|ภาษาอะไร|สื่อสาร',

  // A field whose value is a disability.
  keys: 'disabilit|ความพิการ|ประเภทความพิการ|=พิการ|บัตรคนพิการ|บัตรผู้พิการ|specialneeds|=accessibilityneeds|ความต้องการพิเศษ|impairment',
  minorKeys: '',

  // A label with no colon, or with "=": "ความพิการ=ทางการเห็น" in a log line.
  labels: 'ความพิการ|ประเภทความพิการ',

  // "ยายเป็นชาวมอญ หูตึง": traits listed with a space.
  spaceLists: true,

  // A value that says nothing, "ไม่มี" included: having none tells nothing sensitive.
  none: '-|n/a|na|null|nil|none|no|ไม่มี|ไม่ระบุ|ไม่ต้องการระบุ|prefer not to say',

  // The answer to "what kind of disability?" is the data.
  nothing:
    'ทางการเห็น|ทางการมองเห็น|ทางสายตา|ทางการได้ยิน|ทางการได้ยินหรือสื่อความหมาย|ทางการสื่อความหมาย|ทางการเคลื่อนไหว|ทางร่างกาย' +
    '|ทางจิต|ทางจิตใจ|ทางพฤติกรรม|ทางสติปัญญา|ทางการเรียนรู้|ออทิสติก|ภาษามือ|hearing|visual|vision|mobility|physical|intellectual|learning|autism',

  blood: '',
}
