import type { SensitiveLexicon } from '../detectors/sensitive.js'
import { PERSON_CUES } from './person-cues.js'

/** "โดน" and "ถูก" before each word: the passive says it happened to someone. */
const passive = (words: string): string =>
  words
    .split('|')
    .flatMap((w) => [`โดน${w}`, `ถูก${w}`])
    .join('|')

/** A prison, said as a place a person goes into, stays in or comes out of. */
const inside = (verbs: string): string =>
  verbs
    .split('|')
    .flatMap((v) => [`${v}คุก`, `${v}เรือนจำ`, `${v}ทัณฑสถาน`, `${v}ซังเต`, `${v}ตะราง`, `${v}ห้องขัง`])
    .join('|')

/** An arrest by an agency: "โดนตำรวจจับ", "ถูก ปปส. จับกุม", with or without the spaces. */
const arrestedBy = (agencies: string, acts: string): string =>
  ['โดน', 'ถูก']
    .flatMap((p) =>
      agencies
        .split('|')
        .flatMap((a) => acts.split('|').flatMap((v) => [`${p}${a}${v}`, `${p} ${a} ${v}`])),
    )
    .join('|')

/**
 * The commonest slips, one at a time (benchmark, 18 Dec): a tone mark dropped
 * or swapped for its look-alike, a vowel mark dropped or swapped for one that
 * looks like it, the last vowel dropped or stretched. Only for
 * the words a person is likely to hurry: each adds about ten spellings.
 */
const LOOK_ALIKE = ['่้', 'ิีึื', 'ุู']
const slips = (words: string): string =>
  words
    .split('|')
    .flatMap((w) => {
      const chars = [...w]
      const out = chars.flatMap((ch, i) => {
        const set = LOOK_ALIKE.find((s) => s.includes(ch))
        if (set === undefined) return []
        return [...set, '']
          .filter((o) => o !== ch)
          .map((o) => chars.map((c, k) => (k === i ? o : c)).join(''))
      })
      // The last vowel dropped or stretched; a doubled consonant would eat the "ก" of "ก็".
      // "โทษ" written as it sounds.
      if (w.includes('โทษ')) out.push(w.replace('โทษ', 'โทด'))
      if (/[าะ]$/.test(w)) out.push(chars.slice(0, -1).join(''), w + chars.at(-1))
      return out
    })
    .join('|')

/** A court, and what it does to a case: the words that stand between it and the sentence. */
const court = (acts: string): string =>
  ['ศาล', 'ศาลชั้นต้น', 'ศาลอุทธรณ์', 'ศาลฎีกา', 'ศาลอาญา', 'ศาลแขวง', 'ศาลจังหวัด']
    .flatMap((c) => acts.split('|').map((a) => `${c}${a}`))
    .join('|')

/** "คดี" before each of the words: the case, then what it is about. */
const withWords = (head: string, tails: string): string =>
  tails
    .split('|')
    .map((t) => `${head}${t}`)
    .join('|')

// Offences, read after a term to narrow it: "ติดคุกคดียาเสพติด".
const OFFENCES =
  'ยาเสพติด|ยาบ้า|ยาเสพย์ติด|ยา|ลักทรัพย์|ลักรถ|ขโมย|ชิงทรัพย์|ปล้น|ฉ้อโกง|โกงเงิน|ยักยอก|ทำร้ายร่างกาย|ฆ่าคนตาย|ฆาตกรรม|พยายามฆ่า' +
  '|ข่มขืน|อนาจาร|เมาแล้วขับ|ขับรถขณะเมา|ขับรถประมาท|การพนัน|พนัน|ปลอมแปลงเอกสาร|ค้ามนุษย์|อาวุธปืน|พกปืน|พกอาวุธ|บุกรุก|หมิ่นประมาท' +
  '|ฟอกเงิน|แชร์ลูกโซ่|ค้ายา|จำหน่ายยาเสพติด|ครอบครองยาเสพติด|เสพยา|อาญา|ความผิดอาญา|ทุจริต|รับสินบน|ติดสินบน|ใช้ยาเสพติด|ทะเลาะวิวาท|วิ่งราว|ลักพาตัว|วางเพลิง|รีดไถ|หลอกลวง|พนันออนไลน์|fraud|theft|armed robbery'
const BEFORE_OFFENCE = 'คดี|ข้อหา|ในคดี|ในข้อหา|ด้วยข้อหา|ฐาน|ความผิดฐาน|ด้วยคดี|เพราะ|จากคดี'

// Who arrests: the police and the agencies that bring their own cases.
const AGENCIES =
  'ตำรวจ|ตร.|ตำรวจนครบาล|ตำรวจภูธร|ตำรวจจราจร|ตำรวจท่องเที่ยว|ตำรวจปราบปราม|ปปส.|ปปส|ป.ป.ส.|ปปง.|ปปง|ป.ป.ช.|ปปช.|ปปช|DSI|ดีเอสไอ|ทหาร|เจ้าหน้าที่|อัยการ|ศุลกากร|ปอท.|ปอท|CIB'
// What an agency does to someone: the arrest, the detention, the charge, the prosecution.
const AGENCY_ACTS =
  'จับ|จับกุม|รวบ|ควบคุมตัว|คุมตัว|ฟ้อง|ยื่นฟ้อง|ส่งฟ้อง|ตั้งข้อหา|แจ้งข้อหา|ตั้งข้อกล่าวหา|แจ้งข้อกล่าวหา|ดำเนินคดี|ออกหมายจับ'
// How a person goes into, stays in or comes out of a prison.
const GOES_INSIDE =
  'เข้า|เข้าออก|ส่งตัวเข้า|เข้าไปอยู่ใน|อยู่ใน|ออกจาก|ออกมาจาก|ติด|นอน|หนีออกจาก|ปล่อยตัวจาก|ปล่อยตัวออกจาก|ถูกปล่อยตัวจาก|ถูกปล่อยตัวออกจาก|release จาก'
// A civil suit said with "ฟ้องคดี": "ถูกฟ้องคดีหนี้" is no one's record.
const CIVIL =
  'แพ่ง|ผู้บริโภค|หนี้|แรงงาน|ปกครอง|มรดก|หย่า|เช่า|ละเมิด|ล้มละลาย|ครอบครัว|เรื่องหนี้|เรื่องเงิน|เรื่องที่ดิน'
// A timetable a person is stuck in: "ติดตารางสอบ" is no prison.
const TIMETABLE =
  'งาน|เรียน|นัด|สอน|สอบ|คิว|บิน|ประชุม|แข่ง|ถ่าย|ว่าง|เวร|ซ้อม|เวลา|เที่ยว|กิจกรรม|ผ่าตัด|ฝึก|ชีวิต|รถ'

/**
 * Words that say a person has a criminal record, for the CRIMINAL_RECORD
 * entity (PDPA section 26: "ประวัติอาชญากรรม").
 *
 * Self-written for this package (data/LICENCES.md). Read the same way as
 * HEALTH_LEXICON: it counts when the sentence ties it to a particular person.
 * A record here is a sentence served or being served, a court's ruling, and
 * an arrest, charge or criminal case not yet ended (design-criminal-record,
 * Q-C1). Traffic fines, civil suits and victims are not: "ผมโดนโกง แจ้งความ
 * แล้ว" is the victim's report, "โดนแจ้งความ" the accused's.
 *
 * "จับ" alone is "catch, hold": an arrest is read only as "โดนจับ" or "ถูกจับ"
 * and a few words that follow it are listed as decoys ("โดนจับได้", "โดนจับผิด").
 * Drug addiction and rehab stay HEALTH. The words "ศาลพิพากษา" and "ศาลสั่ง"
 * are no term: a court rules on debts too, so the sentence has to say what it
 * ruled ("จำคุก", "รอลงอาญา"), benchmark, 18 Dec.
 *
 * A bare "ฟ้อง" is no term either: a civil suit is one too. It is read as
 * "ฟ้องข้อหา", "ส่งฟ้อง" or "ฟ้องคดี", with the civil kinds as decoys. A case's
 * status field ("สถานะคดี") is not a key, since a civil case has one, and
 * letters spaced out to hide a word ("ติด ค ุ ก") are not read (round 2,
 * 18 Dec): both are product decisions.
 */
export const CRIMINAL_RECORD_LEXICON: SensitiveLexicon = {
  id: 'criminal-record',
  licence: 'MIT (self-written)',
  version: '0.2',
  entity: 'CRIMINAL_RECORD',

  // A status that needs a state word: "เป็นผู้ต้องหา", "มีประวัติอาชญากรรม".
  major: [
    `ประวัติอาชญากรรม|ประวัติอาชญกรรม|ประวัติอาชยากรรม|ประวัติต้องโทษ|ประวัติการต้องโทษ|ประวัติโทษ|ประวัติคดีอาญา|ประวัติคดี|ประวัติติดคุก|ประวัติเสีย|ประวัติการกระทำความผิด|ประวัติการกระทำผิด|criminal record|criminal history|police record|rap sheet|${slips('ประวัติอาชญากรรม')}`,
    `ผู้ต้องหา|ผู้ต้องสงสัย|จำเลย|จำเลยคดีอาญา|suspect|defendant|accused|${slips('ผู้ต้องหา|จำเลย')}`,
    `ผู้ต้องขัง|นักโทษ|อดีตนักโทษ|อดีตผู้ต้องขัง|ผู้พ้นโทษ|นักโทษเด็ดขาด|ผู้ต้องโทษ|ผู้ถูกคุมประพฤติ|inmate|prisoner|ex-convict|ex-con|convict|felon|ex-offender|parolee|jailbird|${slips('ผู้ต้องขัง|นักโทษ')}`,
  ],

  // An act that says "has it" itself: a sentence, a ruling, an arrest.
  carriers: [
    `ติดคุก|ติดคุ|ตดคุก|ติกคุก|ติดคุด|ติดตาราง|ติดคุกติดตาราง|${inside(`${GOES_INSIDE}|${slips('ปล่อยตัวจาก|ปล่อยตัวออกจาก')}`)}` +
      `|${slips('ติดคุก|ต้องโทษ|จำคุก|รอลงอาญา|พ้นโทษ|รับโทษ|ประกันตัว|คุมประพฤติ|จับกุม|ตั้งข้อหา|แจ้งข้อหา|โดนจับ|ถูกจับ')}` +
      `|${passive('คุมขัง|จำคุก|ตัดสินจำคุก|ลงโทษจำคุก')}|ต้องโทษ|ต้องโทด|ต้องโทษจำคุก|จำคุก|พ้นโทษ|รับโทษ|ได้รับโทษ|ติดโทษ|คุมขัง` +
      '|รอลงอาญา|คุมประพฤติ|พักโทษ|ลดโทษ|อภัยโทษ' +
      `|${passive('รอลงอาญา|คุมประพฤติ|พิพากษาจำคุก')}` +
      `|${passive('จับ|จับกุม|รวบ|จับข้อหา|จับคดี|จับในคดี|จับฐาน|จับเพราะ')}|${arrestedBy(AGENCIES, AGENCY_ACTS)}|เมาแล้วขับโดนจับ|เมาแล้วขับถูกจับ` +
      `|${passive('แจ้งข้อหา|ตั้งข้อหา|ข้อหา|แจ้งความ|แจ้งความดำเนินคดี|ดำเนินคดี|ดำเนินคดีอาญา|ฟ้องคดีอาญา|ฟ้องอาญา')}|ตั้งข้อหา|แจ้งข้อหา|ต้องคดี|ต้องคดีอาญา|ติดคดีอาญา|มีคดีอาญา` +
      // The prosecutor's and the court's steps, each before the sentence (benchmark, 18 Dec).
      `|${passive('คดี|คดีอาญา|ตั้งข้อกล่าวหา|แจ้งข้อกล่าวหา|ฟ้องคดี|ฟ้องข้อหา|ฟ้องในข้อหา|ฟ้องฐาน|ส่งฟ้อง|ฝากขัง|คุมตัว|ควบคุมตัว|กักขัง|ใส่กุญแจมือ|ใส่ตรวน')}` +
      '|สั่งฟ้อง|ส่งฟ้อง|ฝากขัง|หมายเรียกผู้ต้องหา|หมายเรียกผู้ต้องสงสัย|หมายเรียกจำเลย|พิจารณาคดีอาญา|ฎีกาข้อหา|ฎีกาคดีอาญา|อุทธรณ์ข้อหา|อุทธรณ์คดีอาญา' +
      '|ประกันตัว|มอบตัว|หมายจับ|ติดหมายจับ|หนีหมายจับ' +
      // What a clearance finds, and what slang says (benchmark, 18 Dec).
      '|พบประวัติการกระทำความผิด|พบประวัติการกระทำผิด|พบประวัติอาชญากรรม|พบประวัติคดี|พบประวัติต้องโทษ|พบประวัติการต้องโทษ|พบประวัติเสีย' +
      '|ใส่ชุดนักโทษ|กินข้าวแดง|กินข้าวคุก',
    `served time|serving time|serving a sentence|served a sentence|did time|doing time|done time|did a stretch|doing a stretch|went to prison|went to jail|in prison|in jail|behind bars|locked up|been inside` +
      '|convicted|arrested|sentenced|jailed|incarcerated|imprisoned|indicted|prosecuted|remanded|on remand|awaiting trial|pleaded guilty|pled guilty|found guilty|plead guilty|lost the appeal|lost his appeal|lost her appeal|charged with|was charged|been charged|got charged|on parole|on probation|on bail|out on bail|got bail|granted bail|posted bail' +
      `|${passive(' arrest| arrested| charged| charge| jail| jailed| sentence| sentenced')}|ได้ bail|ได้bail|เคย jail|ติด jail|has a record|have a record|had a record|has priors|has a felony|a felony conviction|arrest warrant|warrant for|warrant out for|record found|criminal record found|criminal records found|out of jail|out of prison|released from prison|released from jail|release from prison|release from jail|life sentence|prison sentence|jail sentence|prison term|jail term|death row|criminal conviction|criminal convictions|prior conviction|previous conviction|felony conviction`,
  ],

  pressed: '',
  minor: [],

  // Under the threshold: a case that may be civil, a court date.
  signs:
    'มีคดี|มีคดีติดตัว|คดีความ|คดีติดตัว|ติดคดี|ขึ้นศาล|ไปศาล|ต้องไปศาล|ศาลนัด|นัดศาล|ไปรายงานตัว|court date|has a case|pending case|legal trouble',
  // A clearance's result: bare, "พบประวัติ" is any finding ("พบประวัติแพ้ยา").
  results: 'พบประวัติ',
  abbreviations: '',

  // Longer words that start like a term and are not one.
  decoys:
    'ติดคุกโซเชียล|คุกโซเชียล|คุกทางใจ|ติดคุกทางใจ|นักโทษทางใจ|นักโทษรัก|prisoner of love|suspect that|suspect he|suspect she|suspect it|suspect they|suspect there|suspect you|suspect we|suspect the|suspect this|accused him|accused her|accused me|accused them|accused you|ติดคุกความรัก|ติดคุกความเหงา|ติดคุกความคิด|ติดคุกความทรงจำ|ติดคุกความเศร้า|คุกแห่งรัก|ติดคุกในใจ|ติดคุกในความ' +
    `|${withWords('ติดตาราง', TIMETABLE)}|ตารางเวลา|ผู้คุมประพฤติ|พนักงานคุมประพฤติ|เจ้าหน้าที่คุมประพฤติ|สำนักงานคุมประพฤติ|ศูนย์คุมประพฤติ|กรมคุมประพฤติ` +
    '|ประกันตัวรถ|ประกันตัวถัง|จำเลยรัก|จำเลยหัวใจ|in jail (monopoly)|get out of jail free|จับผิด|จับได้|จับมือ|จับปลา|จับรางวัล|จับฉลาก|จับคู่|จับจ่าย|จับกุ้ง|จับไม่ได้' +
    `|${passive('จับได้|จับผิด|จับตา|จับมือ|จับคู่|จับฉลาก|จับปรับ|จับโกหก')}|รับโทษทางวินัย|ได้รับโทษทางวินัย|รับโทษปรับ|ได้รับโทษปรับ` +
    `|${passive(withWords('ฟ้องคดี', CIVIL))}|${passive(withWords('คดี', CIVIL))}`,

  parts: {
    after:
      // Read one after another: "ติดคุก|คดี|ยาเสพติด", "โดนจับข้อหา|ลักทรัพย์".
      `${BEFORE_OFFENCE}|${BEFORE_OFFENCE.split('|').join('| ')}|${OFFENCES}` +
      '|อาญา|คดีอาญา|ในเรือนจำ|ในคุก|มาแล้ว|มา|อยู่|ตลอดชีวิต|ประหารชีวิต|จำคุก|รอลงอาญา| for drugs| for theft| for fraud| for assault| for dui| for drunk driving| for robbery| for murder',
    before: 'previously|formerly|former',
    lead: 'เคย|อดีต|เพิ่ง|เมาแล้วขับ|เมาขับ',
    counted: '',
    // How long: "จำคุก 2 ปี 6 เดือน", "served 2 years".
    span: ' ?[0-9]+ ?(?:ปี|เดือน|วัน|years?|months?)(?: ?[0-9]+ ?(?:เดือน|วัน|months?))*',
  },

  intros: '',
  labels: 'ประวัติอาชญากรรม|ประวัติต้องโทษ',
  openStops: 'อะไร|ไหน|ใด|นี้|นั้น|ไหม|มั้ย|หรือ|และ|กับ|บ้าง',

  cues: {
    who:
      PERSON_CUES.who +
      "|you are|you're|you’re|เมีย|ผู้ต้องหา|ผู้ต้องสงสัย|จำเลย|ผู้ต้องขัง|นักโทษ|อดีตนักโทษ|แม่เลี้ยง|พ่อเลี้ยง|ลูกเลี้ยง|พ่อบุญธรรม|แม่บุญธรรม|ลูกบุญธรรม|อดีตสามี|อดีตภรรยา|แฟนเก่า|อดีตแฟน|พี่เขย|น้องเขย|ลูกพี่ลูกน้อง|เจ้าของ|ผู้จัดการ|ผู้ช่วย|ช่าง|ยาม|คนสวน|พ่อค้า|แม่ค้า|เถ้าแก่|ผู้รับเหมา|supplier|owner|manager|driver|bro|dude|mate|buddy|coworker|co-worker|boyfriend|girlfriend|ผู้สมัคร|ผู้เช่า|ผู้กู้|ผู้กู้ร่วม|ผู้กู้หลัก|ผู้ค้ำ|ผู้ค้ำประกัน|ผู้ขับขี่|ผู้ขับรถ|แม่บ้าน|คนขับรถ|พี่เลี้ยง|ลูกจ้าง|พนักงาน|คนงาน|ผู้ขอ|ผู้ขอวีซ่า|applicant|tenant|borrower|employee|candidate|worker|our",
    titles: PERSON_CUES.titles,
    state:
      PERSON_CUES.state +
      '|เป็นผู้|ตกเป็น|ตกเป็นผู้ต้องหา|กลายเป็น|ยังเป็น|โดน|ถูก|ในฐานะ|พบ|is|are|was|were|been|has been|have been|gets|get|getting',
    report:
      'ผลตรวจระบุว่า|ผลการตรวจประวัติ|ผลตรวจประวัติ|ผลการตรวจสอบ|ผลตรวจสอบ|ผลการตรวจ|ผลตรวจ|ประวัติอาชญากรรม|criminal record|police clearance|police clearance result|police clearance certificate|background check|records show|down as|as a|as an|สถานะ|สถานะคดี|status|case status|ผล|result',
    bridge:
      PERSON_CUES.bridge +
      '|ที่|เคย|เพิ่ง|เพราะ|จน|มาแล้ว|ตอนหนุ่ม|ตอนเด็ก|สมัยก่อน|เมื่อก่อน|เมื่อหลายปีก่อน|หลายปีก่อน|ปีที่แล้ว|ตอนนั้น|ครั้งหนึ่ง|เข้าไป|เมาแล้วขับ|ศาลพิพากษา|ศาลสั่ง|ศาลตัดสิน|ศาลลงโทษ|ลงโทษ|once|previously|former|years ago|last year' +
      // The court and prosecutor between a person and the sentence (benchmark, 18 Dec).
      `|${court('พิพากษา|ตัดสิน|สั่ง|ลงโทษ|อนุญาต|ให้|ยืน|มีคำพิพากษา')}|${court('ยืนตาม')}|ศาลsentence|ศาล sentence|sentence|sentenced|เมื่อปี|ในปี|พ.ศ.|ค.ศ.|เมื่อปีก่อน|ปีก่อน|เมื่อเดือนก่อน|เดือนก่อน|เมื่อสัปดาห์ก่อน|สัปดาห์ก่อน|เมื่อคืน|เมื่อวานซืน|เมื่อไม่นานมานี้|เมื่อไม่กี่ปีก่อน|ตอนอายุ|คดี|อัยการ|พนักงานอัยการ|ได้รับ|อยู่ระหว่าง|อยู่ระหว่างการ|ยื่นอุทธรณ์|ยื่นฎีกา|ยื่นประกัน`,
    connector: PERSON_CUES.connector,
    end: PERSON_CUES.end,
    terminator: PERSON_CUES.terminator,
    cause: 'เพราะ|เพราะว่า|เนื่องจาก|because|due to',
    // "ไม่เคยติดคุก": the act is the record, so "never" denies it.
    neg:
      PERSON_CUES.neg +
      '|ไม่|ไม่เคย|ไม่ได้ติด|ไม่เคยติด|ไม่เคยโดน|ไม่เคยถูก|ไม่เคยมีคดี|ไม่มีคดี|ไม่พบ|ไม่พบประวัติ|ไม่ปรากฏ|ไม่ปรากฏประวัติ|ประวัติขาว|no record|clean record',
    negAfter: PERSON_CUES.negAfter,
    hypo: PERSON_CUES.hypo,
    question: PERSON_CUES.question,
    // A place, story or service named right before the term.
    place:
      'สถานีตำรวจ|โรงพัก|เรือนจำ|ทัณฑสถาน|ศาล|สำนักงานคุมประพฤติ|ซีรีส์|ละคร|หนัง|ภาพยนตร์|นิยาย|เกม|ข่าว|บทความ|รายการ|สารคดี|การ์ตูน' +
      '|series|movie|film|novel|game|show|news|documentary|episode',
    visit: '',
    service: 'สำหรับ|เหมาะกับ|รับว่าความ|ว่าความ|รับทำ|รับยื่น|บริการ|ช่วยเหลือ|for',
    generic: PERSON_CUES.generic + '|ทั่วไป|ส่วนใหญ่|หลายคน|คนที่|ผู้ที่|ใครที่|anyone|people who|those who',
    slang: '',
    animal: PERSON_CUES.animal,
  },

  // Read anywhere in the sentence: news, crime stories, statistics, law.
  news:
    PERSON_CUES.news +
    '|ตำรวจแถลง|แถลงข่าว|รวบตัว|ทลาย|แก๊ง|ขบวนการ|สถิติ|ระวางโทษ|กำหนดโทษ|ประมวลกฎหมาย|มาตรา|ซีรีส์|ละคร|นิยาย|ตัวละคร|พระเอก|นางเอก|ตัวร้าย|เกม|character|plot|season|game|feels like|feel like|felt like|เหมือนถูก|เหมือนโดน|ราวกับถูก|ราวกับโดน|วิ.อาญา|วิชา|ตามกฎหมาย|ผู้พิพากษา',

  asking: PERSON_CUES.asking,
  defines: PERSON_CUES.defines,

  // The other side's last message asked about it.
  asked:
    'ประวัติอาชญากรรม|ต้องโทษ|ติดคุก|จำคุก|คดีอาญา|มีคดี|ประวัติ|criminal|convicted|arrested|record|felony',

  // A field whose value is a record.
  keys: 'criminal|conviction|=offence|=offense|ประวัติอาชญากรรม|ประวัติต้องโทษ|ประวัติโทษ|เคยต้องโทษ|เคยถูกจับ|เคยจำคุก|เคยติดคุก|ต้องโทษ|ประวัติคดี|คดีอาญา|ประวัติการถูกจับ|สถานะผู้ต้องขัง|สถานะผู้ต้องหา|สถานะนักโทษ|สถานะการประกันตัว|สถานะการคุมประพฤติ|ผลตรวจประวัติ|ผลการตรวจประวัติ|สถานะการต้องโทษ|สถานะการคุมขัง|สถานะการดำเนินคดีอาญา',
  minorKeys: '',

  // A value that says there is none, or that answers "no".
  none: '-|n/a|na|null|nil|none|no|false|ไม่|ไม่มี|ไม่เคย|ไม่พบ|ไม่พบประวัติ|ไม่ใช่|clear|สะอาด|ประวัติขาว|ไม่มีประวัติ|no record|no record found|ไม่ระบุ|ไม่ต้องการระบุ|prefer not to say',
  // A field named for a record holds its answer even when it is a bare "yes".
  answers: 'yes|no|true|false',
  // The whole of a short reply to a question about it: "เคยค่ะ", "ไม่เคยครับ".
  nothing: 'เคย|มี|ใช่|yes|no|none|ไม่|ไม่เคย|ไม่มี|ไม่ใช่',

  blood: '',
}
