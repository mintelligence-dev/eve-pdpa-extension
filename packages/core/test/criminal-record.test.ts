import { describe, expect, it } from 'vitest'
import { CRIMINAL_RECORD_LEXICON } from '../src/data/criminal-record.js'
import { createSensitiveDetector } from '../src/detectors/sensitive.js'
import { createGuard } from '../src/guard.js'
import { normalise } from '../src/normalise.js'
import { definePolicy } from '../src/policy.js'
import type { Candidate } from '../src/types.js'

const detector = createSensitiveDetector(CRIMINAL_RECORD_LEXICON)

/** Every candidate as `span:confidence`, with `/n` negated or `/h` hypothetical. */
function read(text: string, previous?: string): string[] {
  const n = normalise(text)
  const found = detector.detect(n, {
    sessionId: 'test',
    boundary: 'inbound',
    ...(previous === undefined ? {} : { previous }),
  }) as Candidate[]
  return found.map(
    (c) =>
      `${n.text.slice(c.start, c.end)}:${c.confidence}${c.qualifier === undefined ? '' : `/${c.qualifier[0]}`}`,
  )
}

/** What would be hidden at the default 0.95: no denial, no supposition. */
const hidden = (text: string, previous?: string): string[] =>
  read(text, previous).filter((c) => !c.includes('/') && Number(c.split(':').at(-1)) >= 0.95)

type Case = readonly [text: string, expected: readonly string[], previous?: string]

function table(cases: readonly Case[]): void {
  for (const [text, expected, previous] of cases)
    it(previous === undefined ? text : `${text} (after: ${previous})`, () =>
      expect(read(text, previous)).toEqual(expected),
    )
}

describe('someone has a record: hidden at the default 0.95', () => {
  table([
    ['ผมเคยติดคุกคดียาเสพติดครับ', ['เคยติดคุกคดียาเสพติด:1']],
    ['พ่อพ้นโทษมาได้ 2 ปีแล้ว', ['พ้นโทษมา:1']],
    ['ผมโดนรอลงอาญา สมัครงานราชการได้ไหม', ['โดนรอลงอาญา:1']],
    ['ประวัติอาชญากรรม: เคยต้องโทษ', ['เคยต้องโทษ:1']],
    ['my brother served time for drugs', ['served time for drugs:1']],
  ])
})

describe('an arrest or charge not yet ended counts (Q-C1)', () => {
  table([['น้องชายโดนจับข้อหาลักทรัพย์', ['โดนจับข้อหาลักทรัพย์:1']]])
})

describe('reported under the threshold', () => {
  table([
    // May be a civil case.
    ['ผมมีคดีติดตัวอยู่', ['มีคดีติดตัวอยู่:0.85']],
    ['ผมไม่เคยมีประวัติอาชญากรรมครับ', ['ประวัติอาชญากรรม:0.6/n']],
    ['ถ้าเคยติดคุกจะกู้ได้ไหม', ['เคยติดคุก:0.6/h']],
  ])
})

describe('not a record', () => {
  table([
    // A traffic fine, a victim, a request, a story.
    ['โดนใบสั่งขับรถเร็ว', []],
    ['ผมโดนโกง แจ้งความแล้ว', []],
    ['ขอใบรับรองความประพฤติต้องใช้อะไรบ้าง', []],
    ['ซีรีส์เรื่องนี้พระเอกติดคุก', []],
  ])

  it('an idiom is not hidden', () => {
    const [c] = read('ชีวิตตอนนี้เหมือนติดคุก')
    expect(c === undefined || Number(c.split(':')[1]) < 0.95).toBe(true)
  })
})

// Benchmark, 18 Dec: "โดนจับ" alone is how most people say arrested.
describe('an arrest said as "caught"', () => {
  table([
    ['ลูกพี่ลูกน้องผมถูกจับเมื่อวานครับ', ['ถูกจับ:1']],
    ['ลุงผมโดนจับคดีลักพาตัวค่ะ', ['โดนจับคดีลักพาตัว:1']],
    ['ผมเมาแล้วขับโดนจับเมื่อวานครับ', ['เมาแล้วขับโดนจับ:1']],
    ['ผมไม่เคยโดนตำรวจจับเลยครับ', ['เคยโดนตำรวจจับ:0.6/n']],
    ['ถ้าลูกถูกจับ ต้องทำยังไงคะ', ['ถูกจับ:0.6/h']],
    ['เพื่อนโดนตำรวจรวบข้อหาเสพยาที่ด่านค่ะ', ['โดนตำรวจรวบข้อหาเสพยา:1']],
  ])

  it('is not an arrest when the catch is a trick, a stare or a fine', () => {
    for (const text of [
      'พี่โดนจับได้ว่าโกหกค่ะ',
      'ผมโดนจับตามองตลอดเลยครับ',
      'รถผมถูกจับปรับที่ด่านค่ะ',
      'หนูโดนจับไปเป็นตัวประกันในเกมค่ะ',
    ])
      expect(hidden(text)).toEqual([])
  })
})

// "ไม่" before the term is a denial even when the list has no "ไม่…" word for it.
describe('a denial said with a plain "not"', () => {
  table([
    ['ผมไม่มีหมายจับค่ะ', ['หมายจับ:0.6/n']],
    ['เขาไม่ติดคุกนะ', ['ติดคุก:0.6/n']],
    ['ยังไม่ตั้งข้อหาน้องครับ', ['ตั้งข้อหา:0.6/n']],
  ])
})

describe('a court ruling', () => {
  table([
    // The ruling is read from what it ruled, so a court's order to pay is not one.
    ['ลูกชายถูกศาลพิพากษาให้จำคุก 6 เดือนครับ', ['จำคุก 6 เดือน:1']],
    ['พี่สาวเคยถูกศาลสั่งจำคุกรอลงอาญาค่ะ', ['จำคุกรอลงอาญา:1']],
  ])

  it('is not read when a court orders a payment, an office a penalty, a room holds someone', () => {
    for (const text of [
      'ศาลพิพากษาให้ผมชำระหนี้ 50,000 บาท',
      'ผมได้รับโทษทางวินัยจากบริษัทครับ',
      'ถูกขังอยู่ในห้องประชุมทั้งวันค่ะ',
    ])
      expect(hidden(text)).toEqual([])
  })
})

describe('how long it lasted belongs to the sentence', () => {
  table([
    ['ผมติดคุกมา 10 ปีครับ', ['ติดคุกมา 10 ปี:1']],
    ['พี่ชายเคยจำคุก 1 ปี 6 เดือนค่ะ', ['เคยจำคุก 1 ปี 6 เดือน:1']],
    ['he was jailed for 3 years', ['jailed:1']],
  ])
})

describe('a short answer to a question about it', () => {
  table([
    ['เคยค่ะ', ['เคย:1'], 'เคยต้องโทษไหมคะ'],
    ['เคยครับ ตอนปี 2560', ['เคย:1'], 'ผู้สมัครเคยถูกจับกุมหรือเปล่าครับ'],
    ['ไม่เคยครับ', ['ไม่เคย:0.6/n'], 'เคยติดคุกไหมครับ'],
    ['ไม่มีค่ะ', ['ไม่มี:0.6/n'], 'มีประวัติอาชญากรรมหรือไม่คะ'],
    ['Yes, 2019, 8 months', ['Yes:1'], 'Have you ever been convicted of a crime?'],
    // A question about something else is not this data's answer.
    ['เคยค่ะ สั่งร้านนี้มาก่อน', [], 'เคยสั่งร้านเราไหมคะ'],
  ])

  it('is read from one text that holds the question and the answer', () => {
    // The question's own words stay under the threshold; only the answer counts.
    expect(read('Have you ever been convicted of a crime? No')).toEqual([
      'convicted:0.75',
      'No:0.6/n',
    ])
    expect(hidden('เคยถูกศาลพิพากษาลงโทษจำคุกหรือไม่: เคย')).toEqual(['เคย:1'])
  })
})

describe('a field named for a record', () => {
  table([
    ['ประวัติอาชญากรรม: ไม่มี', ['ไม่มี:0.6/n']],
    ['{"criminal_record":"none"}', ['none:0.6/n']],
    ['applicant:\n  criminal_record: yes\n  position: driver', ['yes:1']],
    ['{"id":"A-9","criminalRecord":false}', ['false:0.6/n']],
    ['{"id":"A-9","criminalRecord":true}', ['true:1']],
    ['เคยถูกจับกุม: ไม่เคย', ['ไม่เคย:0.6/n']],
    ['สถานะผู้ต้องขัง: นักโทษเด็ดขาด', ['นักโทษเด็ดขาด:1']],
    ['สถานะการประกันตัว: ประกันตัวในชั้นศาล', ['ประกันตัวในชั้นศาล:1']],
    // A setting is not a record.
    ['{"id":"A-9","active":true}', []],
  ])
})

describe('the person is a role the list knows', () => {
  table([
    ['ผู้กู้หลักไม่มีปัญหา แต่ผู้กู้ร่วมเคยต้องโทษจำคุก 1 ปีค่ะ', ['เคยต้องโทษจำคุก 1 ปี:1']],
    ['แม่บ้านที่ส่งมาเคยติดคุกค่ะ ทางบริษัทรู้หรือเปล่า', ['เคยติดคุก:1']],
  ])
})

describe('said in English', () => {
  table([
    ['She was sentenced to 3 years', ['sentenced:1']],
    ['What if my husband gets convicted, does the loan still stand?', ['convicted:0.6/h']],
    ['เขาถูก charged ข้อหา fraud ค่ะ', ['ถูก charged ข้อหา:1']],
    // Not meant: a feeling.
    ["Feels like I'm in jail with this shift", ['in jail:0.5']],
  ])
})

describe('"right?" confirms it, and does not ask it', () => {
  table([['ขอยืนยันนะคะ คุณเคยต้องโทษจำคุกใช่ไหมคะ', ['เคยต้องโทษจำคุก:1']]])
})

describe('in the guard', () => {
  it('is read by default, with its own label', () => {
    const guard = createGuard({
      policy: definePolicy({ entitySet: '0.1', entities: {} }),
      onAudit: () => {},
    })
    expect(guard.processSync('ผมเคยติดคุกครับ', { boundary: 'inbound' }).text).toBe(
      'ผม[ประวัติอาชญากรรม]ครับ',
    )
  })

  it('takes negated and hypothetical rules', () => {
    const guard = createGuard({
      policy: definePolicy({
        entitySet: '0.1',
        entities: { CRIMINAL_RECORD: { action: 'redact', negated: 'flag' } },
      }),
      onAudit: () => {},
    })
    expect(
      guard.processSync('ผมไม่เคยมีประวัติอาชญากรรมครับ', { boundary: 'inbound' }).findings,
    ).toMatchObject([{ entity: 'CRIMINAL_RECORD', action: 'flag', qualifier: 'negated' }])
  })
})

// Benchmark, 18 Dec (round 2): the court's and the prosecutor's steps, not only the sentence.
describe('every step a case takes', () => {
  table([
    ['ลูกพี่ลูกน้องผมถูกส่งฟ้องศาลคดีลักทรัพย์ค่ะ', ['ถูกส่งฟ้อง:1']],
    ['พนักงานอัยการสั่งฟ้องหลานผมแล้วครับ', ['สั่งฟ้อง:1']],
    ['ผมโดนฟ้องข้อหาฉ้อโกงครับ', ['โดนฟ้องข้อหาฉ้อโกง:1']],
    ['น้องสาวถูกฝากขังที่ทัณฑสถานหญิงค่ะ', ['ถูกฝากขัง:1']],
    ['หลานถูกควบคุมตัวที่โรงพักเมื่อคืนครับ', ['ถูกควบคุมตัว:1']],
    ['ผมโดนคดีอาญาเรื่องปลอมแปลงเอกสารครับ', ['โดนคดีอาญา:1']],
    ['พี่ชายถูกกักขังแทนค่าปรับ 20 วันค่ะ', ['ถูกกักขัง:1']],
    ['ศาลชั้นต้นยกฟ้องพ่อผม แต่อัยการยื่นอุทธรณ์ฎีกาข้อหาปลอมแปลงเอกสาร', ['ฎีกาข้อหาปลอมแปลงเอกสาร:1']],
  ])

  it('is read when the court is named with its level and the ruling is in two words', () => {
    expect(hidden('ศาลอุทธรณ์ยืนตามศาลชั้นต้นให้จำคุกลุงผม 4 ปีครับ')).toEqual(['จำคุก:1'])
    expect(hidden('ศาลแขวงพิพากษาจำคุกน้องชายผม 3 เดือนค่ะ')).toEqual(['จำคุก:1'])
  })

  it('is not read when the suit is civil', () => {
    for (const text of [
      'บริษัทผมถูกฟ้องคดีแพ่งเรื่องค่าเช่าครับ',
      'พ่อโดนฟ้องคดีมรดกจากพี่น้องค่ะ',
      'ผมโดนคดีผู้บริโภคฟ้องเรื่องสินค้า',
      'สามีโดนฟ้องหย่าค่ะ',
    ])
      expect(hidden(text)).toEqual([])
  })

  it('says who it is when the suspect or the defendant opens the sentence', () => {
    expect(hidden('ผู้ต้องหาถูกควบคุมตัวที่ สภ.เมืองครับ')).toContain('ถูกควบคุมตัว:1')
  })
})

describe('an agency and its act, with any gap', () => {
  table([
    ['ลูกน้องโดนตำรวจภูธรจับข้อหาเสพยาครับ', ['โดนตำรวจภูธรจับข้อหาเสพยา:1']],
    ['แฟนถูก ปปง. ตั้งข้อหาฟอกเงินค่ะ', ['ถูก ปปง. ตั้งข้อหาฟอกเงิน:1']],
    ['น้องโดน DSI รวบที่สนามบินครับ', ['โดน DSI รวบ:1']],
    ['ลุงถูกอัยการยื่นฟ้องเมื่อเดือนก่อนค่ะ', ['ถูกอัยการยื่นฟ้อง:1']],
  ])
})

describe('slang for being in prison', () => {
  table([
    ['ลุงผมนอนตะรางมา 3 ปีครับ', ['นอนตะรางมา 3 ปี:1']],
    ['พี่ชายเข้าห้องขังเมื่อวานค่ะ', ['เข้าห้องขัง:1']],
    ['น้องผมกินข้าวแดงมา 2 ปีครับ', ['กินข้าวแดงมา 2 ปี:1']],
    ['พ่อเคยเข้าออกเรือนจำบ่อยๆ ค่ะ', ['เคยเข้าออกเรือนจำ:1']],
  ])
})

describe('a hurried spelling of a record word', () => {
  table([
    ['พี่ชายเคยตืดคุกครับ', ['เคยตืดคุก:1']],
    ['แฟนผมเคยติดคกค่ะ', ['เคยติดคก:1']],
    ['ลุงผมเคยต้องโทดครับ', ['เคยต้องโทด:1']],
    ['ผมโดนรอลงอาญครับ', ['รอลงอาญ:1']],
    ['เขาเป็นผูต้องหาคดียักยอกค่ะ', ['ผูต้องหาคดียักยอก:1']],
    ['น้องเพิ่งปลอยตัวออกจากเรือนจำค่ะ', ['เพิ่งปลอยตัวออกจากเรือนจำ:1']],
  ])

  // "ไม่เคยติดคุกก็ไม่ได้" is a denial of a denial: it is said, and read, as affirmed.
  it('does not take the "ก" of "ก็" for a stretched word', () => {
    expect(read('จะบอกว่าผมไม่เคยติดคุกก็ไม่ได้ครับ')).toEqual(['เคยติดคุก:1'])
  })
})

describe('said in English with the Thai around it', () => {
  table([
    ['My uncle is awaiting trial for fraud.', ['awaiting trial for fraud:1']],
    ['Her son was remanded in custody on Friday.', ['remanded:1']],
    ['Our cleaner pleaded guilty to theft.', ['pleaded guilty:1']],
    ['My dad has a prior conviction for assault.', ['prior conviction for assault:1']],
    ['พี่ชายเคยถูก sentence จำคุก 2 ปีค่ะ', ['เคยถูก sentence:1', 'จำคุก 2 ปี:1']],
    ['น้องได้ bail แล้วครับ', ['ได้ bail:1']],
    ['ลุงโดน charge ข้อหาฉ้อโกงครับ', ['โดน charge ข้อหาฉ้อโกง:1']],
    ['He is a former inmate.', ['former inmate:1']],
  ])

  it('is not a verb: "suspect" and "accused" with an object', () => {
    for (const text of ['I suspect he is late', 'She accused him of lying'])
      expect(hidden(text)).toEqual([])
  })
})

describe('a form: boxes, results and statuses', () => {
  table([
    // The ticked box is the answer; the one left empty is not.
    ['[x] เคยต้องโทษ  [ ] ไม่เคยต้องโทษ', ['เคยต้องโทษ:1']],
    ['☐ เคยถูกจับกุม  ☑ ไม่เคยถูกจับกุม', ['เคยถูกจับกุม:0.6/n']],
    ['☐ เคยถูกจับกุม  ☐ ไม่เคย', []],
    ['ท่านเคยถูกจำคุกหรือไม่  ☐ เคย  ☑ ไม่เคย', ['เคยถูกจำคุก:0.5', 'ไม่เคย:0.6/n']],
    ['ท่านเป็นจำเลยในคดีอาญาหรือไม่  ☑ ใช่  ☐ ไม่ใช่', ['จำเลยในคดีอาญา:0.5', 'ใช่:1']],
    // A result is a result only after the word that says so.
    ['ผลตรวจ: พบประวัติ  เลขที่ใบรับรอง 2568/000123', ['พบประวัติ:1']],
    ['ผลตรวจ: ไม่พบประวัติ  เลขที่ใบรับรอง 2568/000123', ['พบประวัติ:0.6/n']],
    ['สถานะ: ถูกฝากขัง', ['ถูกฝากขัง:1']],
    ['Status: on remand', ['on remand:1']],
  ])

  it('does not read "found a history" of something else as a record', () => {
    expect(hidden('หมอพบประวัติแพ้ยาของผมครับ')).toEqual([])
    expect(hidden('ผมพบประวัติโรคหัวใจในครอบครัว')).toEqual([])
  })

  it('reads a result field named for the check', () => {
    expect(read('ผลตรวจประวัติ: พบ')).toEqual(['พบ:1'])
    expect(read('ผลตรวจประวัติ: สะอาด')).toEqual(['สะอาด:0.6/n'])
  })

  it('does not take the probation officer for a probationer', () => {
    expect(hidden('ผู้คุมประพฤติ: คุณสมหมาย')).toEqual([])
  })

  it('reads a value that starts by denying it as denied', () => {
    expect(read('| นายบี | ไม่เคยถูกฟ้อง |\n')).toEqual([])
    expect(read('สถานะคดีอาญา: ไม่เคยถูกฟ้อง')).toEqual(['ไม่เคยถูกฟ้อง:0.6/n'])
  })
})

describe('a timetable or an idiom is not a prison', () => {
  it('is not read', () => {
    for (const text of [
      'ตารางเรียนแน่นมาก ติดตารางสอบทุกวันเลยค่ะ',
      'ติดคุกความรักมา 3 ปีแล้วค่ะ',
      'พ่อผมอยู่บ้านเหมือนถูกกักขังเลยค่ะ',
    ])
      expect(hidden(text)).toEqual([])
  })
})
