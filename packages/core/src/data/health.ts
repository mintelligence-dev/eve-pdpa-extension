import type { SensitiveLexicon } from '../detectors/sensitive.js'

/**
 * Words that say a person's health, for the HEALTH entity (PDPA section 26).
 *
 * Self-written for this package (data/LICENCES.md): no ICD, SNOMED or consumer
 * health vocabulary text is copied. Each string is a list joined by `|`, which
 * minifies smaller than an array of strings.
 *
 * The detector does not decide from a word alone. A condition counts when the
 * sentence ties it to someone (`who`) and says they have it (`state`); see
 * detectors/sensitive.ts for how the lists below are read.
 */
export const HEALTH_LEXICON: SensitiveLexicon = {
  id: 'health',
  licence: 'MIT (self-written)',
  version: '0.1',
  entity: 'HEALTH',

  // One condition per entry, every way it is written; the first is its name.
  major: [
    'เบาหวาน|เบาหวานขึ้นตา|เบาหวานลงไต|น้ำตาลสูง|น้ำตาลในเลือดสูง|diabetes|diabetic',
    'ความดันสูง|ความดัน|ความดันโลหิตสูง|ความดันต่ำ|hypertension|high blood pressure',
    'ไขมันสูง|ไขมันในเลือดสูง|ไขมันในเลือด|คอเลสเตอรอลสูง|high cholesterol',
    'โรคหัวใจ|หัวใจวาย|หัวใจล้มเหลว|หัวใจโต|หัวใจเต้นผิดจังหวะ|เส้นเลือดหัวใจตีบ|หลอดเลือดหัวใจตีบ|ใส่ขดลวด|บายพาสหัวใจ|heart disease',
    'หลอดเลือดสมอง|เส้นเลือดในสมองแตก|เส้นเลือดในสมองตีบ|เส้นเลือดสมองแตก|เส้นเลือดสมองตีบ|อัมพฤกษ์|อัมพาต|stroke',
    'โรคไต|ไตวาย|ไตเสื่อม|kidney disease',
    'โรคตับ|ตับแข็ง|ตับอักเสบ|ไวรัสตับอักเสบ|ไวรัสตับอักเสบบี|ไวรัสตับอักเสบซี|ไขมันพอกตับ|hepatitis|hepatitis b|hepatitis c',
    'มะเร็ง|เนื้อร้าย|เนื้องอก|cancer|tumour|tumor|leukemia|lymphoma|ca breast|ca lung|ca colon|ca liver|ca cervix|ca prostate|ca stomach',
    'เอชไอวี|hiv|hiv-positive|hiv positive|เอดส์|aids|เพร็พ|prep',
    'ซึมเศร้า|โรคซึมเศร้า|ยาต้านเศร้า|ยาต้านซึมเศร้า|depression|anxiety|โรควิตกกังวล',
    'ไบโพลาร์|bipolar|จิตเภท|schizophrenia|แพนิค|แพนิก|โรคแพนิค|ย้ำคิดย้ำทำ|สมาธิสั้น|ออทิสติก|ออทิสซึม|autism|โรคจิตเวช|ยาจิตเวช|จิตแพทย์',
    'วัณโรค|tuberculosis',
    'ซิฟิลิส|syphilis|หนองใน|gonorrhea|เริม|herpes|กามโรค|โรคติดต่อทางเพศสัมพันธ์|hpv',
    'ลมชัก|ลมบ้าหมู|epilepsy|พาร์กินสัน|parkinson|อัลไซเมอร์|alzheimer|สมองเสื่อม|dementia',
    'หอบหืด|โรคหืด|หืด|asthma|ถุงลมโป่งพอง|copd',
    'ธาลัสซีเมีย|thalassemia|เกาต์|เกาท์|เก๊าท์|gout|รูมาตอยด์|พุ่มพวง|โรคพุ่มพวง|lupus|ลูปัส|เอสแอลอี|ไทรอยด์|ไทรอยด์เป็นพิษ|thyroid|สะเก็ดเงิน|psoriasis|โลหิตจาง|anemia|กระดูกพรุน|ต้อกระจก|ต้อหิน|โรคอ้วน',
    'แท้ง|แท้งลูก|ทำแท้ง|มีบุตรยาก|ivf',
    // Pressed against a person or a state word only: หนูท้อง, กำลังท้อง.
    'ท้อง',
  ],

  // Names that say "has it" by themselves: a treatment, an infection, a rise.
  carriers: [
    'ตั้งครรภ์|ตั้งท้อง|ท้องอ่อน|ท้องแก่|pregnant|pregnancy',
    'ฟอกไต|ล้างไต|dialysis',
    'ผ่าตัดหัวใจ|ทำบายพาส',
    'คีโม|เคมีบำบัด|ฉายแสง|ฉายรังสี|chemo|chemotherapy',
    'ติดเชื้อเอชไอวี|ติดเชื้อ hiv|ยาต้านเอชไอวี|ยาต้าน hiv',
    'ฉีดอินซูลิน|อินซูลิน|insulin',
    'น้ำตาลขึ้น|ความดันขึ้น',
  ],

  pressed: 'ท้อง',

  // Everyday illness: told often, and on its own says less.
  minor: [
    'ไข้หวัด|ไข้หวัดใหญ่|หวัด|flu|influenza',
    'โควิด|covid|โควิด-19|covid-19',
    'ไข้เลือดออก|dengue',
    'ปวดหัว|ปวดศีรษะ|ไมเกรน|migraine',
    'ปวดท้อง|ท้องเสีย|ท้องร่วง|อาหารเป็นพิษ|โรคกระเพาะ|กรดไหลย้อน',
    'เจ็บคอ|ไซนัส|ภูมิแพ้|แพ้อากาศ',
    'ปวดหลัง|ปวดฟัน|ฟันผุ',
    'ริดสีดวง|นิ่ว|ตาแดง|ผื่นแพ้|อีสุกอีใส|งูสวัด|มือเท้าปาก',
    'ยาต้านไวรัส|ไม่สบาย|ไม่ค่อยสบาย',
  ],

  // Words that say someone is ill or treated without naming what, and carry
  // their own "has it": admitted, operated on, on sick leave, allergic to.
  signs:
    'โรคประจำตัว|แอดมิท|admit|admitted|นอนโรงพยาบาล|นอนโรงบาล|นอน รพ.|เข้าโรงพยาบาล|ผ่าตัด|ใบรับรองแพทย์|ใบความเห็นแพทย์|ลาป่วย|sick leave|นัดหมอ|หาหมอ|กินยาประจำ|ยาประจำตัว|icu|ไอซียู|ห้องฉุกเฉิน' +
    '|แพ้ยา|แพ้กุ้ง|แพ้ถั่ว|แพ้นม|แพ้ไข่|แพ้แป้ง|แพ้อาหาร|แพ้อาหารทะเล|แพ้ยาเพนนิซิลิน|แพ้เพนนิซิลิน|allergic',

  // Read only in capitals and only with a state word against them: DM is also
  // a direct message, HT a hashtag.
  abbreviations: 'DM|HT|ARV|TB|OCD|ADHD|PTSD|CKD|SLE|MDD',

  // Longer words that start like a term and are not one. The longest match
  // wins, so ไตรมาส is read whole and its ไต is never looked at.
  decoys:
    'ไตรมาส|ไตรภาค|ไตร่ตรอง|ท้องฟ้า|ท้องถิ่น|ท้องเรื่อง|ท้องตลาด|ท้องที่|ท้องถนน|ท้องนา|ท้องทะเล|คนท้อง' +
    '|ความดันลม|ความดันน้ำ|ความดันยาง|ความดันอากาศ|วัดความดัน|ตาบอดสี|ตับหมู|ตับไก่|ตับเป็ด|หัวใจสลาย' +
    '|หวัดดี|มะเร็งร้าย|นิ่วหน้า|หืดขึ้นคอ|แท้งก์|แท้งค์|ผู้ป่วย|หน้าท้อง' +
    '|โรคขี้เกียจ|โรคเลื่อน|โรคจน|โรคกลัวเงินหมด|โรคเบื่องาน|โรคขี้เหงา|โรคติดเกม|โรคติดมือถือ|โรคร้อน',

  // "Has a disease called …": what follows is read as a condition even when it
  // is not listed. They carry the state word themselves.
  intros:
    'เป็นโรค|ป่วยเป็นโรค|ป่วยด้วยโรค|วินิจฉัยว่าเป็นโรค|ตรวจพบโรค|ตรวจเจอโรค|โรคประจำตัวคือ|โรคประจำตัว:|diagnosed with|มีโรค',

  // The first word after an intro that shows it is no condition.
  openStops:
    'อะไร|นี้|นั้น|นี่|ดังกล่าว|ใด|เดียวกัน|แบบ|ประเภท|ไหน|ขี้|เลื่อน|จน|เบื่อ|กลัว|รัก|คิดถึง|เหงา|ร้อน|ติด|ไม่|ที่|อย่าง',

  cues: {
    who:
      'ผม|กระผม|ดิฉัน|ฉัน|หนู|เขา|เค้า|เธอ|ตัวเอง|แม่|พ่อ|คุณแม่|คุณพ่อ|แม่ผม|พ่อผม|ลูก|ลูกสาว|ลูกชาย|สามี|ภรรยา|ภรรยาผม|แฟน|พี่|น้อง|พี่สาว|พี่ชาย|น้องสาว|น้องชาย' +
      '|ยาย|ปู่|ย่า|คุณยาย|คุณตา|คุณปู่|คุณย่า|ป้า|ลุง|น้า|หลาน|ญาติ|เพื่อน|เพื่อนสนิท|ลูกค้า|พนักงาน|คนไข้|เจ้าของบัญชี|ผู้เอาประกัน' +
      '|ท่าน|ข้าพเจ้า|ผู้เช่า|ผู้เอาประกัน|ผู้เอาประกันภัย|ไรเดอร์|สมาชิก|คู่กรณี|เจ้าสาว|เจ้าบ่าว|นักเรียน|ผู้โทร|ผู้รับบริการ|ผู้สมัคร|ผู้โดยสาร|คนนี้|รายนี้|ท่านนี้' +
      "|i|my|he|she|they|mom|mum|dad|mother|father|wife|husband|son|daughter|sister|brother|patient|customer|client|caller|passenger|member|tenant|employee|student|friend|i'm|im|i am|i've|she's|he's",
    // May be followed by a name: คุณสมชาย, นายสมชาย, พี่ต้น, ลุงชัย.
    // Not ป้า, น้า, ย่า, ยาย, ตา or อา: read inside ป้าย, หน้า, อย่าง, ขยาย, ตาม, อาการ
    // they would let any name-like word before a term count as someone.
    titles: 'คุณ|น้อง|พี่|ลุง|ปู่|เจ๊|เฮีย|นาย|นาง|นางสาว|น.ส.|เด็กชาย|เด็กหญิง|ด.ช.|ด.ญ.|mr.|mrs.|ms.',
    state:
      'เป็น|เปน|มี|ติด|เคยติด|หายจาก|ได้รับการรักษา|ป่วย|ป่วยเป็น|ป่วยเปน|ประวัติ|ประวัติการรักษา|ประวัติสุขภาพ|ประวัติการเจ็บป่วย|ติดเชื้อ|พบว่าเป็น|รู้ว่าเป็น|กินยา|ทานยา|รักษา|กำลังรักษา|รักษาตัว|ฉีดยา|ฉีด|ฉีดอินซูลิน|มีอาการ|เคยเป็น|ยังเป็น|เพิ่งเป็น' +
      "|has|have|had|suffers|hx|suffer|living with|on treatment for|i'm|i am|she's|he's|history of|medical history",
    // "The doctor said": the speaker is talking about themselves.
    report:
      'ตรวจพบ|ตรวจเจอ|ตรวจพบโรค|ตรวจเจอโรค|วินิจฉัยว่าเป็นโรค|ได้รับการวินิจฉัย|ได้รับการวินิจฉัยว่า|วินิจฉัยว่า|ใบรับรองแพทย์ระบุว่า|diagnosed|หมอบอกว่า|คุณหมอบอกว่า|ผลตรวจบอกว่า|ผลตรวจออกมาว่า|หมอวินิจฉัยว่า|แพทย์วินิจฉัยว่า|แพทย์แจ้งว่า',
    bridge:
      'ก็|ยัง|เคย|จะ|ได้|มี|อยู่|แล้ว|มา|ด้วย|ของ|เรื่อง|โรค|เพิ่ง|ว่า|รู้ว่า|เพิ่งรู้ว่า|บอกว่า|ตอนนี้|นะ|น่ะ|ท่านนี้|รายนี้|คนนี้|ประจำ|ชนิด|ระยะ|อาการ|เรื้อรัง|ทั้ง|เลย|คือ|อีก|เหมือนกัน|กำลัง|ไม่หาย|ไม่ดีขึ้น|ไม่ลด|ไม่ยอม' +
      '|ต้อง|ทำ|กำลังทำ|อยู่ระหว่าง|ให้|อายุ|ปี|:|ช่วงนี้|ล่าสุด|วันนี้|พรุ่งนี้|เมื่อวาน|ทุกวัน|ทุกเดือน|ทุกสัปดาห์|ของเรา|ของผม|ของฉัน|ของดิฉัน|ของหนู|แจ้งว่า|เล่าว่า|ระบุว่า|ให้ข้อมูลว่า' +
      '|breast|lung|liver|colon|skin|prostate|cervical|stomach|bone|brain|kidney|ovarian|pancreatic|type' +
      '|a|an|the|of|from|been|is|are|was|also|on|in|now|still|currently',
    connector: 'และ|กับ|หรือ|แล้วก็|รวมถึง|,|、|/|&|and|or',
    // Polite endings: a space after one ends a sentence.
    end: 'ครับ|ค่ะ|คะ|ค่า|คับ|จ้า|จ้ะ|ฮะ|ค้าบ',
    terminator: 'แต่|แต่ว่า|ส่วน|ทว่า|แม้ว่า|but',
    // "Because of" a condition: someone has it, and it caused something.
    cause: 'เพราะ|เพราะว่า|เนื่องจาก|เนื่องด้วย|เสียชีวิตด้วย|เสียชีวิตจาก|ติดเตียงจาก|because|because of|due to',
    neg: 'ไม่พบว่า|ไม่เจอว่า|ไม่ได้เป็น|ไม่เป็น|ไม่ได้ป่วย|ไม่ป่วย|ไม่เคยเป็น|ไม่เคยป่วย|ไม่ใช่|ไม่มี|ไม่มีโรค|ไม่ได้มี|ไม่ได้ติด|ไม่ติดเชื้อ|ปลอด|no|not|never|without',
    negAfter: 'ไม่เจอ|ไม่พบ|ผลเป็นลบ|ผลลบ|เป็นลบ|negative|ผลปกติ|ปกติดี|ไม่มี|ไม่ใช่',
    hypo: 'ถ้า|หาก|เมื่อ|ใครที่|ท่านใด|ผู้ใด|สมมติ|สมมุติ|กรณี|ในกรณีที่|กลัวจะเป็น|กลัวเป็น|กลัว|เสี่ยง|เสี่ยงเป็น|เสี่ยงต่อ|ป้องกัน|ไม่อยากเป็น|อยากรู้ว่า|if|whether|risk of|in case',
    question: 'ไหม|มั้ย|ไม๊|หรือเปล่า|รึเปล่า|หรือไม่|ป่าว|รึป่าว|ใช่ไหม|ใช่มั้ย|ใช่รึเปล่า|?|？',
    // A place, product or service named right before the term.
    place:
      'คลินิก|คลีนิก|แผนก|ศูนย์|ประกัน|ประกันภัย|วัคซีน|ตรวจคัดกรอง|คัดกรอง|โปรแกรม|แพ็กเกจ|แพคเกจ|หน่วย|ตึก|วอร์ด|มูลนิธิ|สมาคม|ชมรม|สถาบัน|โรงพยาบาล|ยา|อาหาร|เมนู|สูตร|หนังสือ|บทความ|คอร์ส|ผลิตภัณฑ์|อาหารเสริม|เครื่องวัด|ตรวจ|ผู้เชี่ยวชาญ|insurance|clinic|vaccine',
    // Going to that place for it: then the place says who is ill.
    visit: 'ไป|ไปหา|นัด|ติดตาม|รักษาที่|รักษาตัวที่|ตรวจที่|รับยาที่|รับยา|เข้า|นอน',
    service:
      'รับรักษา|ให้บริการ|รักษาฟรี|ดูแลผู้ป่วย|เชี่ยวชาญ|เชี่ยวชาญด้าน|ด้าน|สำหรับ|เหมาะกับ|เหมาะสำหรับ|ส่วนลด|โปรโมชั่น|for',
    // Speaking of anyone who has it, not of someone.
    generic:
      'ท่านใด|ผู้ใด|การตรวจพบ|การวินิจฉัย|ที่เป็น|ผู้ที่|คนที่|ทุกคน|ใครที่|ผู้เป็น|คนเป็น|ใครเป็น|มีใครเป็น|ผู้มี|ประชากร|คนไทย|people with|patients|anyone',
    // After a term, it is an adjective: "ลูกค้ามะเร็งสุดๆ" is a difficult customer.
    slang: 'สุดๆ|สุด|ชะมัด|โคตร|มากๆ|จริงๆเลย',
    animal: 'แมว|หมา|สุนัข|น้องหมา|น้องแมว|ปลา|กระต่าย|สัตว์เลี้ยง|cat|dog|pet',
  },

  // Read anywhere in the sentence: news, statistics, advice.
  news: 'ข่าว|สถิติ|เพิ่มขึ้น|ร้อยละ|รายงานว่า|ผู้ป่วยรายใหม่|ยอดผู้ป่วย|ยอดผู้ติดเชื้อ|อัตราการ|วิธีป้องกัน|วิธีดูแล|วิธีรักษา|อาการของ|สาเหตุของ|ความรู้|งานวิจัย|news|study',

  // A question anywhere in the sentence: "คีโมมีผลข้างเคียงอะไรบ้าง" asks about
  // chemotherapy, it does not say the writer is having it.
  asking:
    'ที่ไหน|ไหน|อะไร|บ้าง|เท่าไหร่|เท่าไร|ยังไง|อย่างไร|ไหม|มั้ย|ไม๊|หรือเปล่า|รึเปล่า|หรือไม่|?|？|how|what|where|which|can i|should' +
    '|ขอทราบ|รบกวนแจ้ง|รบกวนขอ|กรุณาแจ้ง|กรุณาระบุ|โปรดแจ้ง|โปรดระบุ|แจ้งด้วย|please',
  // Nor does explaining it: "ฉายแสงคือ…".
  defines: 'คือ|หมายถึง|เป็นคำ|เป็นการ|เป็นวิธี|is a|is an|is the|refers to|means',

  // The other side's last message asked about health.
  asked:
    'โรคประจำตัว|แพ้ยา|แพ้อาหาร|แพ้อะไร|ประวัติการรักษา|ประวัติการแพ้|อาการ|ป่วย|โรค|กรุ๊ปเลือด|หมู่เลือด|ยาประจำ|ตั้งครรภ์|สุขภาพ|health|medical|allerg|condition|diagnos|blood type|pregnan',

  // A field whose value is health data, in JSON or a form.
  keys: 'diagnos|disease|illness|allerg|medicalhistory|medicalcondition|healthcondition|bloodtype|bloodgroup|underlying|chronic|medication|dx|hx|ประวัติการรักษา|ประวัติการเจ็บป่วย|ประวัติสุขภาพ|โรค|แพ้|วินิจฉัย|กรุ๊ปเลือด|หมู่เลือด|ยาที่ใช้',
  // Of those, a field whose value is everyday (an allergy), read as minor.
  minorKeys: 'allerg|แพ้',
  // A value that says there is none.
  none: '-|none|no|n/a|na|null|nil|ไม่มี|ปกติ',

  blood: 'กรุ๊ปเลือด|เลือดกรุ๊ป|หมู่เลือด|เลือดหมู่|blood type|blood group',
}
