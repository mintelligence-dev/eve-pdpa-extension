import { describe, expect, it } from 'vitest'
import { HEALTH_LEXICON } from '../src/data/health.js'
import { createSensitiveDetector } from '../src/detectors/sensitive.js'
import { createGuard } from '../src/guard.js'
import { normalise } from '../src/normalise.js'
import { definePolicy } from '../src/policy.js'
import type {
  AuditRecord,
  Candidate,
  DetectContext,
  GuardOptions,
  PolicyInput,
} from '../src/types.js'

const detector = createSensitiveDetector(HEALTH_LEXICON)
const CTX: DetectContext = { sessionId: 'test', boundary: 'inbound' }

function detect(text: string, previous?: string): Candidate[] {
  return detector.detect(normalise(text), {
    ...CTX,
    previous: previous?.toLowerCase(),
  }) as Candidate[]
}

/** Every candidate as `span:confidence`, with `/n` negated or `/h` hypothetical. */
function read(text: string, previous?: string): string[] {
  const n = normalise(text).text
  return detect(text, previous).map(
    (c) =>
      `${n.slice(c.start, c.end)}:${c.confidence}${c.qualifier === undefined ? '' : `/${c.qualifier[0]}`}`,
  )
}

type Case = readonly [text: string, expected: readonly string[], previous?: string]

function table(cases: readonly Case[]): void {
  for (const [text, expected, previous] of cases) {
    it(previous === undefined ? text : `${text} (after: ${previous})`, () => {
      expect(read(text, previous)).toEqual(expected)
    })
  }
}

describe('someone has it: hidden at the default 0.95', () => {
  table([
    ['ผมเป็นเบาหวานครับ', ['เบาหวาน:1']],
    ['เป็นเบาหวานค่ะ', ['เบาหวาน:1']],
    ['เบาหวานค่ะ', ['เบาหวาน:1'], 'มีโรคประจำตัวไหมคะ'],
    ['แม่ผมเป็นมะเร็งระยะ 2', ['มะเร็งระยะ 2:1']],
    ['แม่มะเร็งระยะ 2', ['มะเร็งระยะ 2:1']],
    ['สามีผมความดันสูง', ['ความดันสูง:1']],
    ['ผมเป็นเบาหวาน กินทุเรียนได้ไหม', ['เบาหวาน:1']],
    ['ลูกค้าเป็นเบาหวาน', ['เบาหวาน:1']],
    ['พ่อผมเป็นเบาหวาน ขอรายละเอียดประกันหน่อย', ['เบาหวาน:1']],
    ['ผมไปคลินิกเบาหวานทุกเดือน', ['เบาหวาน:1']],
    ['เคยเป็นวัณโรคครับ', ['วัณโรค:1']],
    ['ผมเลือดกรุ๊ป O', ['O:1']],
    ['ผมเป็นเบาหวาน ปกติกินยาทุกวัน', ['เบาหวาน:1']],
    ['ผมกินยาเบาหวานอยู่ครับ', ['ยาเบาหวาน:1']],
    ['ผมเพิ่งรู้ว่าเป็นเบาหวาน', ['เบาหวาน:1']],
    ['แม่รักษามะเร็งอยู่', ['มะเร็ง:1']],
    ['ผมตรวจเจอเบาหวาน', ['เบาหวาน:1']],
    ['หมอบอกว่าเป็นซึมเศร้า', ['ซึมเศร้า:1']],
    ['คุณสมชายเป็นเบาหวาน', ['เบาหวาน:1']],
    ['พี่ต้นเป็นเบาหวาน', ['เบาหวาน:1']],
    ['ลุงชัยเป็นมะเร็งค่ะ', ['มะเร็ง:1']],
    ['เจ๊หมวยเป็นเบาหวาน', ['เบาหวาน:1']],
    ['ลูกสาวเป็นหอบหืด', ['หอบหืด:1']],
    ['แม่ไม่มีเงินรักษามะเร็ง', ['มะเร็ง:0.75']],
    ['ผมเป็น DM ครับ', ['DM:1']],
    ['ฉันติดเชื้อ HIV', ['ติดเชื้อ HIV:1']],
  ])
})

describe('a list shares what was said of it', () => {
  table([
    ['ผมเป็นเบาหวานและความดันสูงครับ', ['เบาหวาน:1', 'ความดันสูง:1']],
    ['แม่เป็นเบาหวาน, ความดัน, ไขมันสูง', ['เบาหวาน:1', 'ความดัน:1', 'ไขมันสูง:1']],
    ['ผมไม่ได้เป็นเบาหวานและความดัน', ['เบาหวาน:0.6/n', 'ความดัน:0.6/n']],
    ['ผมไม่ได้เป็นเบาหวาน แต่เป็นความดัน', ['เบาหวาน:0.6/n', 'ความดัน:1']],
  ])
})

describe('denied or supposed: reported and labelled, never hidden at 0.95', () => {
  table([
    ['ผมไม่ได้เป็นเบาหวาน', ['เบาหวาน:0.6/n']],
    ['ผมไม่เป็นเบาหวาน', ['เบาหวาน:0.6/n']],
    ['ไม่มีโรคประจำตัวค่ะ', ['โรคประจำตัว:0.6/n']],
    ['ตรวจเบาหวานแล้วไม่เจอครับ', []],
    ['ผลตรวจ HIV ผลเป็นลบ', ['HIV:0.6/n']],
    ['ถ้าเป็นเบาหวานกินทุเรียนได้ไหม', ['เบาหวาน:0.6/h']],
    ['ถ้าลูกเป็นเบาหวานต้องทำไงคะ', ['เบาหวาน:0.6/h']],
    ['หากคุณเป็นเบาหวาน ควรตรวจตาทุกปี', ['เบาหวาน:0.6/h']],
    ['กลัวเป็นมะเร็งค่ะ', ['มะเร็ง:0.6/h']],
    ['โรคประจำตัวไม่มีค่ะ', ['โรคประจำตัว:0.6/n']],
    ['เบาหวานไม่หายสักที', ['เบาหวาน:0.5']],
  ])
})

describe('asked, not told', () => {
  table([
    // A word that says "has it" opens the sentence: the writer's own, unless it asks.
    ['ฟอกไตสัปดาห์ละ 3 ครั้งค่ะ', ['ฟอกไต:1']],
    ['กำลังทำคีโมอยู่ค่ะ ผมร่วงหมดเลย อยากได้วิก', ['คีโม:1']],
    ['ตั้งครรภ์ 3 เดือนค่ะ ขอเลื่อนคลาสได้ไหม', ['ตั้งครรภ์:1']],
    ['ฟอกไตที่ไหนดีคะ', ['ฟอกไต:0.75']],
    ['คีโมมีผลข้างเคียงอะไรบ้าง', ['คีโม:0.75']],
    ['ฉีดอินซูลินราคาเท่าไหร่', ['ฉีดอินซูลิน:0.75']],
    ['ตั้งครรภ์ห้ามกินอะไรบ้าง', ['ตั้งครรภ์:0.75']],
    ['น้ำตาลขึ้นต้องทำยังไง', ['น้ำตาลขึ้น:0.5']],
    ['คีโมครั้งแรกต้องเตรียมตัวยังไงคะ', ['คีโม:0.75']],
    ['คุณเป็นเบาหวานไหมคะ', ['เบาหวาน:0.5']],
    ['คุณเป็นเบาหวาน ไหมคะ', ['เบาหวาน:0.5']],
    ['มีใครเป็นเบาหวานไหม', []],
  ])
})

describe('everyday illness and signs: reported, under 0.95 (Q3)', () => {
  table([
    ['ผมเป็นไข้หวัด', ['ไข้หวัด:0.85']],
    ['แม่แอดมิทอยู่', ['แอดมิท:0.85']],
    ['ผมลาป่วยครับ', ['ลาป่วย:0.85']],
    ['ผมแพ้กุ้ง', ['แพ้กุ้ง:0.85']],
    ['ผมเป็นโรคคาวาซากิครับ', ['โรคคาวาซากิ:0.85']],
  ])
})

describe('not about someone: not reported', () => {
  table([
    ['คลินิกเบาหวานเปิดกี่โมง', []],
    ['สนใจประกันมะเร็งค่ะ', []],
    ['คนที่เป็นเบาหวานควรกินอะไร', []],
    ['ลูกค้าที่เป็นเบาหวานรับส่วนลด', []],
    ['เรารับรักษาเบาหวานครับ', []],
    ['ข่าวผู้ป่วยโควิดวันนี้ 500 ราย', []],
    ['แมวผมเป็นเบาหวาน', []],
    ['คอมผมติดเชื้อไวรัส', []],
    ['ผมเป็นโรคอะไรครับ', []],
    ['ผมเป็นโรคขี้เกียจ', []],
    ['ผมเป็นโรคนี้มานานแล้วครับ', []],
    ['ยอดไตรมาสนี้', []],
    ['DM มาได้เลยครับ', []],
    ['ยานี้มีคุณภาพ เป็นที่ยอมรับ ควบคุมเบาหวาน', ['เบาหวาน:0.5']],
    ['วันนี้ท้องฟ้าแจ่มใส', []],
    ['หวัดดีครับ', []],
    ['หมายถึงอะไรครับ', []],
    ['ยาเบาหวานราคาเท่าไหร่', []],
  ])
})

describe('fields and forms', () => {
  table([
    ['{"name":"x","diagnosis":"Type 2 diabetes"}', ['Type 2 diabetes:1']],
    ['{"underlying_disease":"ไม่มี"}', ['ไม่มี:0.6/n']],
    // Field shapes read for every word list: a Python dict, a quoted value, an HTML input.
    ["{'diagnosis': 'asthma'}", ['asthma:1']],
    ['allergy: "penicillin"', ['penicillin:1']],
    ['<input name="diagnosis" value="หอบหืด">', ['หอบหืด:1']],
    ['{"order_history":"3 items"}', []],
    ['โรคประจำตัว: เบาหวาน', ['เบาหวาน:1']],
    ['O ค่ะ', ['O:1'], 'กรุ๊ปเลือดอะไรคะ'],
  ])
})

describe('round 2: has, because, reports, forms', () => {
  table([
    ['ลูกชายอยู่อนุบาลค่ะ มีโรคหัวใจตั้งแต่กำเนิด', ['โรคหัวใจ:1']],
    ['ส่งอาหารให้ยาย ท่านมีเบาหวาน', ['เบาหวาน:1']],
    ['ขอพักงาน เพราะซึมเศร้าหนักช่วงนี้ครับ', ['ซึมเศร้า:1']],
    ['สามีเสียชีวิตด้วยโรคหัวใจเมื่อปีที่แล้วค่ะ', ['โรคหัวใจ:1']],
    ['ไรเดอร์รหัส R-4821 ตรวจพบมะเร็งปอด', ['มะเร็งปอด:1']],
    ['🥺 เป็นไบโพลาร์ 💊 วันนี้ไม่ไหว', ['ไบโพลาร์:1']],
    ['สวัสดีทุกคน เพิ่งรู้ว่าตัวเองมีไบโพลาร์', ['ไบโพลาร์:1']],
    ['my sister is bipolar ค่ะ', ['bipolar:1']],
    ['หนูมีโรคลูปัส ทำได้ไหมคะ', ['โรคลูปัส:1']],
    ['ประกันสังคมครอบคลุมค่าฟอกไตตามเงื่อนไข', ['ฟอกไต:0.75']],
    ['ต้องฉีดอินซูลินให้แมววันละสองเข็ม', []],
    ['ask whether the customer is currently pregnant', ['pregnant:0.6/h']],
    ['ท่านใดมีเบาหวาน', []],
    ['patient_id=88; medical_history=hypertension; city=Bangkok', ['hypertension:1']],
    ['name=Somchai&diagnosis=HIV&token=abc', ['HIV:1']],
    ['<patient><dx>Asthma</dx></patient>', ['Asthma:1']],
    ['idx=5', []],
    ['แพ้อาหาร: ถั่วลิสง', ['ถั่วลิสง:0.85']],
  ])
})

describe('round 3: articles that name no one', () => {
  table([
    ['ล้างไตทางหน้าท้องกับฟอกเลือดต่างกันยังไง', ['ล้างไต:0.75']],
    ['หนูท้องแปดเดือน ลุกช้า', ['ท้อง:1']],
    ['ฉายแสงและฉายรังสีเป็นคำเรียกการรักษาแบบเดียวกัน', ['ฉายแสง:0.75', 'ฉายรังสี:0.75']],
    ['ฉายแสงสัปดาห์ละ 5 วันค่ะ', ['ฉายแสง:1']],
    ['จ่ายเต็มจำนวนเมื่อผู้เอาประกันได้รับการวินิจฉัยว่าเป็นมะเร็งตามนิยามในกรมธรรม์', ['มะเร็ง:0.6/h']],
    ['ผู้เอาประกันได้รับการวินิจฉัยว่าเป็นมะเร็ง ขอเคลมค่ะ', ['มะเร็ง:1']],
    ['ใครที่มีญาติเป็นโรคหัวใจ ต้องตรวจอะไรบ้าง', ['โรคหัวใจ:0.6/h']],
    // หน้า, อย่าง and ขยาย hold น้า, ย่า and ยาย: read as titles, the word
    // before the term would be taken for a name and the line hidden.
    ['เจ็บหน้าอกจากโรคหัวใจมักสัมพันธ์กับการออกแรง', ['โรคหัวใจ:0.5']],
    ['กินน้ำตาลอย่างเดียวทำให้เป็นเบาหวาน', ['เบาหวาน:0.75']],
    ['หลอดเลือดขยายตัวในผู้ป่วยเบาหวาน', ['เบาหวาน:0.5']],
  ])
})

describe('round 4: replies going out, and what counts as asked', () => {
  const out = (text: string): string[] => {
    const n = normalise(text).text
    return (detector.detect(normalise(text), { ...CTX, boundary: 'outbound' }) as Candidate[]).map(
      (c) => `${n.slice(c.start, c.end)}:${c.confidence}`,
    )
  }
  it('a treatment opening a reply going out is not the writer’s own', () => {
    expect(out('ฉายแสงใช้เวลาประมาณ 5–7 สัปดาห์ค่ะ')).toEqual(['ฉายแสง:0.75'])
  })
  it('a person in a reply going out still counts', () => {
    expect(out('คุณแม่ฟอกไตรอบหน้าวันพุธนะคะ')).toEqual(['ฟอกไต:1'])
  })
  table([
    // An article that names a condition did not ask about the reader's.
    ['ตัวเลขมะเร็งเต้านมล่ะ', ['มะเร็งเต้านม:0.5'], 'โรคมะเร็งพบบ่อยในผู้หญิงไทย'],
    ['เบาหวาน', ['เบาหวาน:1'], 'มีโรคประจำตัวไหมคะ'],
    ['โรคไต กับ เบาหวาน', ['โรคไต:1', 'เบาหวาน:1'], 'ขอทราบโรคประจำตัวของผู้เอาประกันค่ะ'],
  ])
})

describe('the words that narrow a condition are hidden with it', () => {
  table([
    // A term that runs on from inside the one read first.
    ['แม่เป็นโรคเรื้อนกวาง', ['โรคเรื้อนกวาง:1']],
    ['พ่อเป็นโรคไตวายระยะสุดท้าย', ['โรคไตวายระยะสุดท้าย:1']],
    ['แม่เป็นโรคหัวใจรูมาติกค่ะ', ['โรคหัวใจรูมาติก:1']],
    // A type or a stage with its number, on either side.
    ['ผมเป็นเบาหวานชนิดที่ 1', ['เบาหวานชนิดที่ 1:1']],
    ['My son has type 1 diabetes', ['type 1 diabetes:1']],
    // No part is cut from the front of an ordinary word.
    ['ผมเป็นเบาหวานเองครับ', ['เบาหวาน:1']],
  ])
})

describe('round 6: rooms and names, typos, records', () => {
  table([
    // A room, bed or house number after a person names one person.
    ['แขกห้อง 1204 แจ้งว่าเป็นหอบหืดค่ะ', ['หอบหืด:1']],
    // Kin and roles before a name; an English name or initial after a space.
    ['คุณยายสมทรง เป็นอัลไซเมอร์ค่ะ', ['อัลไซเมอร์:1']],
    ['Patient K. is on chemotherapy', ['chemotherapy:1']],
    // A word that opens a clause is no name.
    ['นโยบายบริษัท: พนักงานที่ตั้งครรภ์มีสิทธิ์ลาคลอด 98 วันค่ะ', ['ตั้งครรภ์:0.75']],
    ['ข้อมูลสุขภาพของลูกค้า เช่น HIV หรือมะเร็ง', ['HIV:0.5', 'มะเร็ง:0.5']],
    // Letters customers swap.
    ['ผมเป็นเบาหวาณครับ', ['เบาหวาณ:1']],
    ['แม่เป็นซึมเสร้าค่ะ', ['ซึมเสร้า:1']],
    ['คุณยาย got dementia ค่ะ', ['dementia:1']],
    // Field shapes: an array, an attribute naming the field, a log line.
    ['{"conditions":["diabetes","hypertension"]}', ['diabetes:1', 'hypertension:1']],
    ['<note type="medical">epilepsy</note>', ['epilepsy:1']],
    ['INFO intake: name=Somchai dx="TB"', ['TB:1']],
    // A record about a person: a field holding only a condition is theirs.
    ['{"special_needs":"ฟอกไต","room":"412"}', ['ฟอกไต:1']],
    ['{"category":"เบาหวาน","product_name":"ชาสมุนไพร"}', ['เบาหวาน:0.5']],
  ])
})

describe('round 5: the whole name, tables, who opens the clause', () => {
  table([
    // What narrows a condition is hidden with it, and never takes the next one.
    ['แม่เป็นมะเร็งเต้านมค่ะ', ['มะเร็งเต้านม:1']],
    ['พ่อเป็นมะเร็งลำไส้ใหญ่ระยะสุดท้ายครับ', ['มะเร็งลำไส้ใหญ่ระยะสุดท้าย:1']],
    ['my mom has breast cancer', ['breast cancer:1']],
    ["He has Parkinson's disease.", ["Parkinson's disease:1"]],
    ['พ่อเป็นโรคหัวใจไตวายเรื้อรังด้วยค่ะ', ['โรคหัวใจ:1', 'ไตวายเรื้อรัง:1']],
    // Tables: a cell under a health header.
    ['id,name,condition\n1001,สมชาย ใจดี,Diabetes', ['Diabetes:1']],
    ['| HN | Dx |\n|---|---|\n| 4471 | Pulmonary TB |', ['Pulmonary TB:1']],
    ['ราคา,จำนวน\n100,2', []],
    ['{"termsAndConditions":"accepted"}', []],
    // A cell holding a condition and the words that narrow it is read whole (benchmark, 18 Dec).
    ['emp,leave_type,reason\nE5,sick,ไตวายเรื้อรัง', ['ไตวายเรื้อรัง:1']],
    ['emp,leave_type,reason\nE6,sick,มะเร็งปอดระยะ 3', ['มะเร็งปอดระยะ 3:1']],
    // The person opens the clause; the term says "has it" itself.
    ['ผู้ประกันตนรายนี้ขอเบิกค่าฟอกไตย้อนหลัง 3 เดือน', ['ฟอกไต:1']],
    // ...but "ตา" is the front of "ตามหลัก", and a clause that denies is not one.
    ['ตามคำแนะนำทั่วไป หญิงตั้งครรภ์ควรจำกัดคาเฟอีน', ['ตั้งครรภ์:0.75']],
    ["I don't have diabetes, just checking the plan", ['diabetes:0.6/n']],
    // Dialect and roles.
    ['แหมะเป็นเบาหวานค่ะ', ['เบาหวาน:1']],
    ['ลูกจ้างเป็นลมชักครับ', ['ลมชัก:1']],
  ])
})

describe('a denial of a denial affirms (benchmark, 17 Dec)', () => {
  table([
    ['ไม่ใช่ว่าพ่อไม่ได้เป็นวัณโรคค่ะ', ['วัณโรค:1']],
    ['ไม่ใช่ว่าไม่เป็นลมชักนะครับ', ['ลมชัก:1']],
    ['ผมไม่ได้ไม่เป็นไตวายนะ', ['ไตวาย:1']],
    // "cannot", closing the denial, takes it back.
    ['เขาไม่ได้เป็นไตวายก็ไม่ได้ครับ', ['ไตวาย:1']],
    ["I can't say I don't have epilepsy", ['epilepsy:1']],
    ["I can't deny I have asthma", ['asthma:1']],
    // One denial is still one.
    ["I can't say I have asthma", ['asthma:0.6/n']],
    ['เขาไม่ได้เป็นไตวายครับ', ['ไตวาย:0.6/n']],
  ])
})

describe('a supposition ends where its clause does (benchmark, 17 Dec)', () => {
  table([
    // A question and a space, a double space, "but", a new person and a verb.
    ['ถ้าเป็นลมชักลาได้ไหม ผมเป็นหอบหืดครับ', ['ลมชัก:0.6/h', 'หอบหืด:1']],
    ['เผื่อเป็นไตวาย  แม่เป็นเบาหวานค่ะ', ['ไตวาย:0.6/h', 'เบาหวาน:1']],
    ['ถ้าเป็นวัณโรคต้องทำยังไง แต่ตอนนี้ผมเป็นมะเร็งครับ', ['วัณโรค:0.6/h', 'มะเร็ง:1']],
    ['ถ้าเป็นลมชักก็ลาได้ แม่เป็นเบาหวานค่ะ', ['ลมชัก:0.6/h', 'เบาหวาน:1']],
    ['ถ้าเป็นหอบหืดก็ต้องพกยา ซึ่งลูกผมเป็นหอบหืดอยู่แล้วค่ะ', ['หอบหืด:0.6/h', 'หอบหืด:1']],
    ['ถ้าเป็นลมชักลาได้ไหมคะ ตอนนี้หนูเป็นเบาหวานอยู่แล้ว', ['ลมชัก:0.6/h', 'เบาหวาน:1']],
    // A supposition that names its own person goes on.
    ['ถ้า แม่ เป็นมะเร็ง ต้องทำยังไง', ['มะเร็ง:0.6/h']],
    ['ถ้าวันหนึ่งหมอวินิจฉัยว่าผมเป็นโรคหัวใจ ผมจะลดน้ำหนัก', ['โรคหัวใจ:0.6/h']],
    // Only in Thai is a space a break.
    ['If my mom has diabetes, which plan do you suggest?', ['diabetes:0.6/h']],
    ['If I had epilepsy could I drive? I have asthma now.', ['epilepsy:0.6/h', 'asthma:1']],
  ])
})

describe('a denial ends where its clause does (benchmark, 17 Dec)', () => {
  table([
    // The words before a space or a colon are another clause's.
    ['ซื้อยาไม่ได้ ท่านเป็นมะเร็งครับ', ['มะเร็ง:1']],
    ['ความเสี่ยง: ผู้เรียนมีโรคไส้เลื่อน', ['โรคไส้เลื่อน:1']],
    ["No, I don't have asthma", ['asthma:0.6/n']],
  ])
})

describe('a clause with no subject has the last one (benchmark, 17 Dec)', () => {
  table([
    ['พี่ไม่ได้เป็นไตวาย เป็นวัณโรคค่ะ', ['ไตวาย:0.6/n', 'วัณโรค:1']],
    ['ผมไม่ได้เป็นเบาหวานเป็นลมชักอย่างเดียวครับ', ['เบาหวาน:0.6/n', 'ลมชัก:1']],
    ['น้าไม่ได้เป็นมะเร็ง, เป็นเบาหวาน', ['มะเร็ง:0.6/n', 'เบาหวาน:1']],
    ['สามีไม่ได้เป็นไตวาย เป็นแค่เบาหวานค่ะ', ['ไตวาย:0.6/n', 'เบาหวาน:1']],
    ['แม่ไม่ได้เป็นวัณโรค แต่ลมชักมีค่ะ', ['วัณโรค:0.6/n', 'ลมชัก:1']],
    ['ผมไม่ได้เป็นเบาหวาน ไม่ได้เป็นไตวาย แต่เป็นลมชักครับ', ['เบาหวาน:0.6/n', 'ไตวาย:0.6/n', 'ลมชัก:1']],
    // A person of its own is not overridden.
    ['แม่ไม่ได้เป็นมะเร็ง พ่อเป็นวัณโรคค่ะ', ['มะเร็ง:0.6/n', 'วัณโรค:1']],
  ])
})

describe('denial and supposition words (benchmark, 17 Dec)', () => {
  table([
    // A denial that names the state needs no person written out.
    ['ขอบคุณที่แจ้งว่าไม่ได้เป็นเบาหวานนะคะ', ['เบาหวาน:0.6/n']],
    ['ในครอบครัวไม่มีใครเป็นHIVครับ', ['HIV:0.6/n']],
    ['สามีไม่เคยมีประวัติมะเร็งครับ', ['มะเร็ง:0.6/n']],
    // Without the apostrophe, and the other contractions.
    ['i dont have diabetes but my wife has asthma', ['diabetes:0.6/n', 'asthma:1']],
    ["He hasn't got asthma anymore", ['asthma:0.6/n']],
    ['Pt denies DM, no other history.', ['DM:0.6/n']],
    ['ไม่ได้เปนเบาหวานครับ', ['เบาหวาน:0.6/n']],
    // Supposed, suspected, or "just in case".
    ['เผื่อเป็นHIV ต้องตรวจที่ไหนคะ', ['HIV:0.6/h']],
    ['หมอสงสัยว่าผมเป็นมะเร็งครับ', ['มะเร็ง:0.6/h']],
    ['ไม่แน่ใจว่าเป็นเบาหวานครับ รอผลตรวจ', ['เบาหวาน:0.6/h']],
    ['Assume the patient has HIV, what is the process?', ['HIV:0.6/h']],
    ['if i get cancer what happens to my plan', ['cancer:0.6/h']],
    // A supposition is asked, as a rule: the question does not weaken it.
    ['ถ้าเป็นเบาหวานกินได้ไหม', ['เบาหวาน:0.6/h']],
  ])
})

describe('a doubled or reported denial (benchmark, 18 Dec)', () => {
  table([
    // "wouldn't say" is a denial; a second denial inside it takes it back.
    ["I wouldn't say I have gout, the labs were fine", ['gout:0.6/n']],
    ["I wouldn't say my sister isn't diabetic", ['diabetic:1']],
    ["I couldn't say I don't have lupus", ['lupus:1']],
    ['It is not true that my wife has lupus', ['lupus:0.6/n']],
    ['It is not true that my wife does not have lupus', ['lupus:1']],
    ["I never said I wasn't bipolar", ['bipolar:1']],
    ["I won't pretend I'm not anxious", []],
    ["Don't tell me my brother isn't diabetic", ['diabetic:1']],
    ['I wouldn’t say ผมไม่ได้เป็นไตวาย ครับ', ['ไตวาย:1']],
    // "not because": the reason is denied, and so is the condition it names.
    ["I skip lunch, not because I'm diabetic, I'm just busy", ['diabetic:0.6/n']],
    ["I skip lunch because I'm diabetic", ['diabetic:1']],
  ])
})

describe('"depressed" and the medicines that name a condition (benchmark, 18 Dec)', () => {
  table([
    ["I can't pretend I'm not depressed anymore", ['depressed:1']],
    ['My dad is depressed since he retired', ['depressed:1']],
    // Only a person or a state word beside it: a market is depressed.
    ['The housing market is depressed this quarter', ['depressed:0.5']],
    ["I'm so depressed about the final", []],
    ['พี่ลืมกินยาลดความดันไม่ได้เลยค่ะ', ['ยาลดความดัน:1']],
    ['ผมหยุดกินยาลดความดันไม่ได้ครับ', ['ยาลดความดัน:1']],
    // ตา after ยาหยอด is the eye, not a grandfather.
    ['ยาหยอดตาลดความดันตา ใช้ก่อนนอน', ['ความดัน:0.5']],
  ])
})

describe('linear time', () => {
  it('100,000 characters full of terms', () => {
    const text = 'ผมเป็นเบาหวานและความดันสูง '.repeat(4000).slice(0, 100_000)
    const t = performance.now()
    detect(text)
    expect(performance.now() - t).toBeLessThan(4_000)
  })

  it('one term repeated with no space', () => {
    const t = performance.now()
    detect('เบาหวาน'.repeat(15_000))
    detect('ผมเป็น'.repeat(16_000))
    expect(performance.now() - t).toBeLessThan(4_000)
  })
})

describe('in a guard', () => {
  const KEY = 'k'.repeat(32)
  const make = (entities: PolicyInput['entities'], extra: Partial<GuardOptions> = {}) => {
    const events: AuditRecord[] = []
    const guard = createGuard({
      policy: definePolicy({ entitySet: '0.1', entities, allowlist: { exact: ['เบาหวาน'] } }),
      hmacKey: KEY,
      dictionaries: [HEALTH_LEXICON],
      onAudit: (e) => events.push(e),
      ...extra,
    })
    return { guard, events }
  }

  it('is read by default', () => {
    const guard = createGuard({
      policy: definePolicy({ entitySet: '0.1', entities: {}, onUnmapped: 'redact' }),
      onAudit: () => {},
    })
    expect(guard.processSync('ผมเป็นเบาหวานครับ', { boundary: 'inbound' }).text).toBe(
      'ผมเป็น[ข้อมูลสุขภาพ]ครับ',
    )
  })

  it('a guard given its own detectors reads no word list unless given one', () => {
    const guard = createGuard({
      policy: definePolicy({ entitySet: '0.1', entities: { HEALTH: { action: 'redact' } } }),
      detectors: [],
      onAudit: () => {},
    })
    expect(guard.processSync('ผมเป็นเบาหวานครับ', { boundary: 'inbound' }).text).toBe(
      'ผมเป็นเบาหวานครับ',
    )
  })

  it('dictionaries: [] turns it off, and the audit says so', () => {
    const events: AuditRecord[] = []
    const guard = createGuard({
      policy: definePolicy({ entitySet: '0.1', entities: { HEALTH: { action: 'redact' } } }),
      dictionaries: [],
      onAudit: (e) => events.push(e),
    })
    expect(guard.processSync('ผมเป็นเบาหวานครับ', { boundary: 'inbound' }).text).toBe(
      'ผมเป็นเบาหวานครับ',
    )
    const loaded = events.find((e) => e.type === 'policy.loaded')
    expect(loaded?.type === 'policy.loaded' && loaded.engine.entitiesSupported).not.toContain(
      'HEALTH',
    )
  })

  it('redacts, and the allowlist never lets it through', () => {
    const { guard } = make({ HEALTH: { action: 'redact' } })
    expect(guard.processSync('ผมเป็นเบาหวานครับ', { boundary: 'inbound' }).text).toBe(
      'ผมเป็น[ข้อมูลสุขภาพ]ครับ',
    )
  })

  it('hashes every name of one condition alike', () => {
    const { guard } = make({ HEALTH: { action: 'hash' } })
    const a = guard.processSync('ผมเป็นเบาหวานครับ', { boundary: 'inbound' }).text
    const b = guard.processSync('ผมเป็น diabetes ครับ', { boundary: 'inbound' }).text
    expect(a.slice(6, -4)).toBe(b.slice(7, -5))
  })

  it('writes no condition into the audit event', () => {
    const { guard, events } = make({ HEALTH: { action: 'flag' } })
    guard.processSync('แม่ผมเป็นมะเร็งค่ะ {"diagnosis":"asthma"}', { boundary: 'inbound' })
    const log = JSON.stringify(events)
    expect(log).toContain('"HEALTH"')
    for (const word of ['มะเร็ง', 'asthma']) expect(log).not.toContain(word)
  })
})

// Demo test report, 22 Dec, issue 21.
// "…ใช่ไหมคะ" going out once scored 0.5 as the shop asking (demo test report,
// issue 21). A shop asking and a shop repeating what it was told read the
// same, and the repeat leaked the customer's data (sealed edge set, 24 Dec),
// so the tag no longer changes the score either way.
describe('"…ใช่ไหมคะ" hides the term, going out or coming in', () => {
  const at = (text: string, boundary: 'inbound' | 'outbound') =>
    (detector.detect(normalise(text), { sessionId: 'test', boundary }) as Candidate[]).map(
      (c) => c.confidence,
    )

  it('a shop or bot checking what it heard', () => {
    expect(at('คุณลูกค้าเป็นเบาหวานใช่ไหมคะ', 'outbound')).toEqual([1])
    expect(at('คุณลูกค้าเป็นเบาหวาน ใช่มั้ยคะ', 'outbound')).toEqual([1])
  })

  it('the customer, and a reply that states it', () => {
    expect(at('คุณลูกค้าเป็นเบาหวานใช่ไหมคะ', 'inbound')).toEqual([1])
    expect(at('คุณลูกค้าเป็นเบาหวานนะคะ', 'outbound')).toEqual([1])
  })
})
