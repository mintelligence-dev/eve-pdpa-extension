import type { SensitiveLexicon } from '../detectors/sensitive.js'
import { PERSON_CUES } from './person-cues.js'

/**
 * Words that say a person's religion or belief, for the RELIGION entity
 * (PDPA section 26: "ความเชื่อในลัทธิ ศาสนาหรือปรัชญา").
 *
 * Self-written for this package (data/LICENCES.md). Read the same way as
 * HEALTH_LEXICON: a religion counts when the sentence ties it to someone
 * (`who`) and says they hold it (`state`). Words about the person come from
 * PERSON_CUES; the lists below add what is particular to belief.
 *
 * The matcher finds a word inside a longer one, so a short name that sits in
 * other words is left out (พระ in พระราม, ยิว in ยิวยิตสู, เจ in เจ๊) or
 * fenced by a longer decoy (พุทธ in พุทธมณฑล, คริสต์ in คริสต์มาส).
 */
export const RELIGION_LEXICON: SensitiveLexicon = {
  id: 'religion',
  licence: 'MIT (self-written)',
  version: '0.1',
  entity: 'RELIGION',

  // One religion per entry, every way it is written; the first is its name.
  // Clergy and those ordained belong to their religion.
  major: [
    'พุทธ|ศาสนาพุทธ|พุทธศาสนา|พระพุทธศาสนา|ชาวพุทธ|พุทธศาสนิกชน|พุทธศาสนิก|พุทธมามกะ|ศาสนาพุธ|buddhist|buddhism' +
      '|พระสงฆ์|ภิกษุ|ภิกษุณี|สามเณร|เณร|แม่ชี|เจ้าอาวาส|monk|novice monk',
    'อิสลาม|ศาสนาอิสลาม|มุสลิม|มุสลิมะห์|ชาวมุสลิม|อิสลามิกชน|มุสลีม|มุสริม|มัสลิม|อิสสลาม|ชีอะห์|ชีอะฮ์|ซุนนี|ซุนนีย์' +
      '|muslim|moslem|islam|islamic|shia|shiite|sunni|อิหม่าม|โต๊ะอิหม่าม|โต๊ะครู|ฮัจญี|ฮัจยี|ฮัจญะห์|ฮัจยะห์|บิหลั่น|คอเต็บ|imam|hajji',
    'คริสต์|คริส|ศาสนาคริสต์|คริสเตียน|ชาวคริสต์|คริสตชน|คาทอลิก|คาธอลิก|แคทอลิก|คริสเตี้ยน|คริสตัง|โปรเตสแตนต์|ออร์โธดอกซ์|christian|catholic|protestant|orthodox' +
      '|บาทหลวง|ศิษยาภิบาล|ศาสนาจารย์|ซิสเตอร์|มิชชันนารี|priest|pastor|nun|reverend',
    'ฮินดู|ศาสนาฮินดู|ชาวฮินดู|พราหมณ์|hindu|hinduism',
    'ซิกข์|ศาสนาซิกข์|ชาวซิกข์|sikh',
    'ยิว|ศาสนายิว|ชาวยิว|ยูดาห์|jewish|judaism|rabbi',
    'เต๋า|ลัทธิเต๋า|ขงจื๊อ|ลัทธิขงจื๊อ|ชินโต|บาไฮ|พยานพระยะโฮวา|มอรมอน|มอร์มอน|taoist|confucian|shinto|bahai|mormon' +
      "|jehovah's witness|jehovah's witnesses|jehovah witness",
  ],

  // Says "holds no religion" by itself: a belief under section 26, not a denial.
  carriers: [
    // "ไม่นับถือศาสนา" alone is left out: it starts "ไม่นับถือศาสนาพุทธ", a denial.
    'ไม่มีศาสนา|ไม่นับถือศาสนาใด|ไม่นับถือศาสนาใดๆ|ไม่ได้นับถือศาสนาใด|ไม่ได้นับถือศาสนาอะไร|ไม่นับถือศาสนาอะไร' +
      '|ไม่นับถือศาสนาค่ะ|ไม่นับถือศาสนาครับ|ไม่ได้นับถือศาสนาค่ะ|ไม่ได้นับถือศาสนาครับ|อเทวนิยม|ผู้ไม่นับถือศาสนา' +
      '|บ่มีศาสนา|บ่นับถือศาสนา|atheist|agnostic|no religion|not religious|non-religious',
    // Ordained, now: a Buddhist. เป็นพระ is fenced by the decoys below (เป็นพระคุณ, เป็นพระเอก).
    'บวชเป็นพระ|บวชพระ|บวชอยู่|ห่มผ้าเหลือง|จำพรรษา|เป็นพระ|บวชเป็นสามเณร|บวชเณร|บวชชี|บวชเป็นแม่ชี|ออกบวชเป็นแม่ชี|ออกบวชเป็นพระ|ออกบวชเป็นชี' +
      // Ordained, about to be, or once: leaving the robes is a Buddhist's too.
      '|บวช|ลาบวช|อุปสมบท|ลาอุปสมบท|บวชเป็นเณร|ลาสิกขา|สึกออกมา|เพิ่งสึก',
  ],

  // "คริส" is also a name (Chris): read only right after เป็น, นับถือ.
  pressed: 'คริส',
  pressedByState: true,

  minor: [],

  // Practice: tells a religion without naming it, and less surely (one may go
  // to church for a wedding). Read as minor, under the default threshold.
  signs:
    'ละหมาด|นมาซ|ถือศีลอด|ถือบวช|ไปฮัจญ์|ทำฮัจญ์|ไปอุมเราะห์|ทำอุมเราะห์|ไปมัสยิด|เข้ามัสยิด|ไปโบสถ์ทุกอาทิตย์|เข้าโบสถ์ทุกอาทิตย์|ไปมิสซา|เข้ามิสซา|รับศีลมหาสนิท|ถือศีลแปด|ถือศีล 8|pray five times|fasting for ramadan|go to church|goes to church|go to mass',

  abbreviations: '',

  // Longer words that start like a name and are not one. The longest match wins.
  decoys:
    'พุทธมณฑล|พุทธศักราช|พุทธชาด|พุทธรักษา|พุทธชินราช|พุทธบูชา|พุทธคุณ|พุทธศิลป์|พุทธประวัติ|พุทธรูป|พุทธิ|พุทธา|พุทธพร|พุทธินันท์' +
    '|คริสต์มาส|คริสมาส|คริสมัส|คริสต์มัส|คริสต์ศักราช|คริสต์ศตวรรษ|christmas' +
    '|ยิวยิตสู|jiu-jitsu|jiujitsu' +
    '|ธนาคารอิสลาม|สหกรณ์อิสลาม|ศูนย์อิสลาม|อาหารอิสลาม|อาหารมุสลิม|ร้านมุสลิม|ร้านอาหารมุสลิม|ข้าวหมกไก่มุสลิม' +
    '|โรงเรียนคริสเตียน|มหาวิทยาลัยคริสเตียน|christian dior' +
    '|บวชเป็น|เป็นพระคุณ|เป็นพระเอก|เป็นพระรอง|เป็นพระราช|เป็นพระบรม|เป็นพระมหา|เป็นพระองค์|เป็นพระเจ้า|เป็นพระประธาน|เป็นพระจันทร์|เป็นพระอาทิตย์',

  // Narrow a belief and are hidden with it: คริสต์|นิกายคาทอลิก, ศาสนา|บาไฮ.
  parts: {
    after:
      'นิกาย|คาทอลิก|โปรเตสแตนต์|ออร์โธดอกซ์|แอดเวนทิสต์|แบ๊บติสต์|ซุนนี|ชีอะห์|ชีอะฮ์|เถรวาท|มหายาน|ธรรมยุต|มหานิกาย|ภาคฤดูร้อน',
    before: '',
    lead: 'ศาสนา|ผู้',
  },

  // "Believes in …": what follows is read as a belief even when it is not listed.
  intros: 'นับถือศาสนา|เข้ารีตศาสนา',

  openStops: 'อะไร|ไหน|ใด|นี้|นั้น|ไหม|มั้ย|หรือ|เดียวกัน|ประจำชาติ',

  cues: {
    // A reply restating what the customer said: "you are Buddhist".
    who: PERSON_CUES.who + "|you are|you're|you’re",
    titles: PERSON_CUES.titles,
    state:
      PERSON_CUES.state +
      '|นับถือ|ถือ|เป็นชาว|เป็นคน|เป็นศาสนิก|เข้ารีต|เข้าศาสนา|เปลี่ยนมาเป็น|มาเป็น|ศรัทธา|ออกบวช|บวช' +
      '|converted to|practising|practicing|follow|follows|hold|holds|is|are|was|ordained|ordained as',
    // A label: "ศาสนา: พุทธ" on a form line, "my religion is …".
    // Converting is always someone's: "เพิ่งเปลี่ยนศาสนามาเป็นพุทธ".
    report:
      'ทะเบียนระบุว่า|บัตรระบุว่า|ศาสนา|religion|as a|as an|เปลี่ยนศาสนา|เปลี่ยนจาก|เปลี่ยนไปนับถือ|เปลี่ยนมานับถือ|converted to',
    bridge: PERSON_CUES.bridge + '|ลัทธิ|นิกาย|ชาว|คน|ใหม่|เคร่ง|เคร่งครัด|ตั้งแต่เกิด|มาตั้งแต่เกิด|faith',
    connector: PERSON_CUES.connector,
    end: PERSON_CUES.end,
    terminator: PERSON_CUES.terminator,
    cause: 'เพราะ|เพราะว่า|เนื่องจาก|because|due to',
    neg: PERSON_CUES.neg + '|ไม่ได้นับถือ|ไม่นับถือ|ไม่ได้นับถือศาสนา|ไม่นับถือศาสนา|ไม่ได้เป็นชาว',
    negAfter: PERSON_CUES.negAfter,
    hypo: PERSON_CUES.hypo,
    question: PERSON_CUES.question,
    // A place, product or service named right before the name.
    place:
      'วัด|มัสยิด|สุเหร่า|โบสถ์|โบสถ์คริสต์|วิหาร|เทวสถาน|ศาลเจ้า|ร้าน|ร้านอาหาร|อาหาร|เมนู|ห้องอาหาร|ครัว|โรงเรียน|มหาวิทยาลัย|ธนาคาร|สหกรณ์|ประกัน|ทัวร์|สินค้า|ชุด|หนังสือ|บทความ|เพลง|ภาพยนตร์|หนัง|เทศกาล|งาน|พิธี|สุสาน|ป่าช้า|ชุมชน|หมู่บ้าน|ประเทศ|church|mosque|temple|restaurant|food|school|bank',
    visit: 'ไป|ไปที่|เข้า|ไปทำบุญที่',
    service: 'สำหรับ|เหมาะกับ|เหมาะสำหรับ|ให้บริการ|รองรับ|ต้อนรับ|for',
    generic: PERSON_CUES.generic + '|ชาว|ศาสนิกชน|ผู้นับถือ|ทั่วโลก',
    slang: '',
    animal: PERSON_CUES.animal,
  },

  // Read anywhere in the sentence: news, teaching, history.
  news: PERSON_CUES.news + '|สอนว่า|หลักคำสอน|ประวัติศาสตร์|ก่อตั้ง|ศาสดา|คัมภีร์',

  asking: PERSON_CUES.asking,
  defines: PERSON_CUES.defines,

  // The other side's last message asked about belief.
  asked: 'ศาสนา|นับถือ|religion|religious|faith',

  // A field whose value is a religion, in JSON or a form.
  keys: 'religion|religious|faith|belief|ศาสนา|ความเชื่อ',
  minorKeys: '',

  // A value that says nothing. "ไม่มี" is left out: holding no religion is a belief.
  none: '-|n/a|na|null|nil|ไม่ระบุ|ไม่ต้องการระบุ|prefer not to say',

  // An answer to "what religion?" that says none.
  nothing: 'ไม่มี|ไม่มีศาสนา|ไม่นับถือ|ไม่ได้นับถือ|none|no religion',

  blood: '',
}
