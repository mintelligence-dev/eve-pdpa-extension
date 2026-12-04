import type { SensitiveLexicon } from '../detectors/sensitive.js'
import { PERSON_CUES } from './person-cues.js'

/**
 * Words that say a person's health, for the HEALTH entity (PDPA section 26).
 *
 * Self-written for this package (data/LICENCES.md): no ICD, SNOMED or consumer
 * health vocabulary text is copied. Each string is a list joined by `|`, which
 * minifies smaller than an array of strings.
 *
 * The detector does not decide from a word alone. A condition counts when the
 * sentence ties it to someone (`who`) and says they have it (`state`); see
 * detectors/sensitive.ts for how the lists below are read. Words about the
 * person, not the condition, come from PERSON_CUES and are shared.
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
    'โรคตับ|ตับแข็ง|ตับอักเสบ|ตับอักเสบเอ|ตับอักเสบบี|ตับอักเสบซี|ไวรัสตับอักเสบ|ไวรัสตับอักเสบบี|ไวรัสตับอักเสบซี|ไขมันพอกตับ|hepatitis|hepatitis b|hepatitis c',
    'มะเร็ง|เนื้อร้าย|เนื้องอก|cancer|tumour|tumor|leukemia|lymphoma|ca breast|ca lung|ca colon|ca liver|ca cervix|ca prostate|ca stomach',
    'เอชไอวี|hiv|hiv-positive|hiv positive|เอดส์|aids|เพร็พ|prep',
    'ซึมเศร้า|โรคซึมเศร้า|ยาต้านเศร้า|ยาต้านซึมเศร้า|depression|anxiety|โรควิตกกังวล',
    'ไบโพลาร์|bipolar|จิตเภท|schizophrenia|แพนิค|แพนิก|โรคแพนิค|ย้ำคิดย้ำทำ|สมาธิสั้น|ออทิสติก|ออทิสซึม|autism|โรคจิตเวช|ยาจิตเวช|จิตแพทย์',
    'วัณโรค|tuberculosis',
    'ซิฟิลิส|syphilis|หนองใน|gonorrhea|เริม|herpes|กามโรค|โรคติดต่อทางเพศสัมพันธ์|hpv',
    'ลมชัก|ลมบ้าหมู|epilepsy|พาร์กินสัน|parkinson|อัลไซเมอร์|alzheimer|สมองเสื่อม|dementia',
    'หอบหืด|โรคหืด|หืด|asthma|ถุงลมโป่งพอง|copd',
    'ธาลัสซีเมีย|thalassemia|เกาต์|เกาท์|เก๊าท์|gout|รูมาตอยด์|พุ่มพวง|โรคพุ่มพวง|lupus|ลูปัส|เอสแอลอี|ไทรอยด์|ไทรอยด์เป็นพิษ|thyroid|สะเก็ดเงิน|psoriasis|โลหิตจาง|anemia|กระดูกพรุน|ต้อกระจก|ต้อหิน|โรคอ้วน',
    'แท้ง|แท้งลูก|ทำแท้ง|มีบุตรยาก|ivf|แท้งบุตร',
    'ปลอกประสาทอักเสบ|ปลอกประสาทเสื่อมแข็ง|multiple sclerosis',
    'หมอนรองกระดูกทับเส้น|หมอนรองกระดูกทับเส้นประสาท|หมอนรองกระดูกเคลื่อน|herniated disc',
    'ดาวน์ซินโดรม|ดาวน์ซินโดรมส์|down syndrome|ออทิสติก|ออทิซึม|autism|autistic',
    'ลิ้นหัวใจรั่ว|ลิ้นหัวใจตีบ|หลอดเลือดหัวใจตีบ|หลอดเลือดหัวใจ|atrial fibrillation|heart failure|congestive heart failure',
    'ลำไส้อักเสบเรื้อรัง|crohn|crohn’s disease|ulcerative colitis',
    'ไส้เลื่อน|hernia',
    'โรคกลัวอ้วน|anorexia|bulimia|ล้วงคอ',
    'แพ้กลูเตน|celiac|coeliac',
    'ข้อเข่าเสื่อม|ข้อเสื่อม|osteoarthritis',
    'โรคเรื้อน|leprosy',
    'ลูคีเมีย|มะเร็งเม็ดเลือดขาว|ลิมโฟมา',
    // Disability: section 26 names it beside health.
    'พิการ|ความพิการ|ตาบอด|ตาบอดสนิท|หูหนวก|หูตึง|ขาพิการ|blind|deaf|wheelchair user',
    // A lay rise: "has it" only with someone named: "แม่น้ำตาลขึ้น", not "ฟังแล้วความดันขึ้น".
    'น้ำตาลขึ้น|ความดันขึ้น',
    'ซีลีแอค|ซีลิแอค|ดิสเล็กเซีย|dyslexia|บกพร่องทางการเรียนรู้',
    'ด่างขาว|vitiligo|โครห์น|pcos|ถุงน้ำรังไข่หลายใบ',
    'ฮีโมฟีเลีย|hemophilia|haemophilia',
    'ภาวะหยุดหายใจขณะหลับ|หยุดหายใจขณะหลับ|sleep apnea|sleep apnoea',
    'บกพร่องทางการได้ยิน|บกพร่องทางการมองเห็น|บกพร่องทางสติปัญญา|hearing impaired|visually impaired',
    'ไขสันหลังแยก|spina bifida|สมองพิการ|cerebral palsy',
    // Eyes, skin, nerves, mind.
    'จอประสาทตาเสื่อม|จอตาเสื่อม|จอตาลอก|จอประสาทตาลอก|ความดันในตาสูง|macular degeneration|glaucoma',
    'เรื้อนกวาง|ผื่นภูมิแพ้ผิวหนัง|ลมพิษเรื้อรัง|eczema|atopic dermatitis',
    "ปลายประสาทอักเสบ|ปลายประสาทเสื่อม|อัมพาตใบหน้า|neuropathy|bell’s palsy|bell's palsy",
    'บุคลิกภาพแปรปรวน|บุคลิกภาพผิดปกติ|การกินผิดปกติ|ติดการพนัน|eating disorder|personality disorder',
    'ความจำเสื่อม|โรคหลงลืม|ภาวะสมองเสื่อม',
    // Gut, kidney, blood, glands.
    'ลำไส้แปรปรวน|irritable bowel|ตับอ่อนอักเสบ|pancreatitis',
    'ไตอักเสบ|โปรตีนรั่ว|ไตรั่ว|nephritis|nephrotic',
    'เกล็ดเลือดต่ำ|พร่องเอนไซม์|จี6พีดี|g6pd|ลิ่มเลือด|หลอดเลือดดำอุดตัน|ลิ่มเลือดอุดตัน|dvt|ภูมิคุ้มกันบกพร่อง|ภูมิแพ้ตัวเอง|autoimmune',
    'คอพอก|ต่อมลูกหมากโต|เบาจืด|goitre|goiter',
    'หัวใจรั่ว|ผนังหัวใจรั่ว|ติดเชื้อในกระแสเลือด|sepsis',
    // Muscles, bones, joints.
    'กล้ามเนื้ออ่อนแรง|เอแอลเอส|myasthenia gravis|motor neurone disease|หนังแข็ง|scleroderma|sjogren',
    'กระดูกสันหลังคด|สันหลังคด|scoliosis|ข้ออักเสบ|ไขข้ออักเสบ|arthritis',
    // Women's health and pregnancy.
    'เยื่อบุโพรงมดลูกเจริญผิดที่|ช็อกโกแลตซีสต์|เนื้องอกมดลูก|endometriosis',
    'ครรภ์เป็นพิษ|เบาหวานขณะตั้งครรภ์|แท้งคุกคาม|ตั้งครรภ์นอกมดลูก|ท้องนอกมดลูก|คลอดก่อนกำหนด|preeclampsia',
    'ลิวคีเมีย|ฮีโมฟิเลีย|ยูริกสูง|กรดยูริกสูง|rheumatoid arthritis|chronic fatigue syndrome|colostomy|kidney transplant|liver transplant|heart transplant',
    'มัยอีโลมา|multiple myeloma|myeloma|ซิสติกไฟโบรซิส|cystic fibrosis|ลมหลับ|narcolepsy|กลัวที่แคบ|claustrophobia|อะนอเร็กเซีย|ตาขี้เกียจ|lazy eye|amblyopia',
    'ข้อสะโพกเสื่อม|กระดูกสันหลังเสื่อม|กระดูกเสื่อม|หมอนรองกระดูกเสื่อม|หัวใจขาดเลือด|กล้ามเนื้อหัวใจขาดเลือด|ปอดอุดกั้น|ปอดอุดกั้นเรื้อรัง|pneumonia',
    'ก้อนที่เต้านม|ก้อนในเต้านม|พังผืดในปอด|หูดหงอนไก่|มาลาเรีย',
    'ติดยาเสพติด|บำบัดยาเสพติด|เมทาโดน|methadone|ติดสุรา|ติดเหล้า|alcoholism',
    // Pressed against a person or a state word only: หนูท้อง, กำลังท้อง.
    'ท้อง',
  ],

  // Names that say "has it" by themselves: a treatment, an infection, a rise.
  carriers: [
    'ตั้งครรภ์|ตั้งท้อง|ท้องอ่อน|ท้องแก่|คนท้อง|pregnant|pregnancy',
    'ฟอกไต|ล้างไต|dialysis',
    'ตัดมดลูก|ตัดเต้านม|ผ่าคลอด|ให้เลือด|ปลูกถ่ายไขกระดูก|ใส่เครื่องกระตุกหัวใจ|ใส่เครื่องช่วยฟัง|ทำเด็กหลอดแก้ว|ทำกิ๊ฟท์|ทำไอวีเอฟ|ผ่าตัดแปลงเพศ|ฮอร์โมนข้ามเพศ',
    // A medicine that names its condition.
    'ยากันชัก|วาร์ฟาริน|warfarin|เมทฟอร์มิน|metformin|ลิเทียม|lithium|ฟลูออกซีทีน|fluoxetine|ยาจิตเวช',
    'ผ่าตัดหัวใจ|ทำบายพาส|บายพาสหัวใจ|ใส่ขดลวด|ปลูกถ่ายไต|ปลูกถ่ายตับ|ไตเทียม',
    'ให้เคมี|ทำเคมี|รับเคมี|คีโม|เคมีบำบัด|ฉายแสง|ฉายรังสี|chemo|chemotherapy',
    'ติดเชื้อเอชไอวี|ติดเชื้อ hiv|ยาต้านเอชไอวี|ยาต้าน hiv|ยาต้านไวรัสเอชไอวี',
    'ฉีดอินซูลิน|อินซูลิน|insulin',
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
    'ต้อลม|ต้อเนื้อ|ตาบอดสี|ซีสต์|เส้นเลือดขอด|นอนไม่หลับเรื้อรัง|ปัสสาวะเล็ด|กลั้นปัสสาวะไม่อยู่|กระเพาะปัสสาวะอักเสบ|ปอดอักเสบ|ไส้ติ่งอักเสบ|ผ่าตัดไส้ติ่ง',
    'ไข้หวัดนก|ฝีดาษลิง|mpox|rsv|บาดทะยัก|ไทฟอยด์|อหิวาต์|เลปโตสไปโรซิส|ฉี่หนู|พิษสุนัขบ้า|เท้าช้าง',
  ],

  // Words that say someone is ill or treated without naming what, and carry
  // their own "has it": admitted, operated on, on sick leave, allergic to.
  signs:
    'โรคประจำตัว|แอดมิท|admit|admitted|นอนโรงพยาบาล|นอนโรงบาล|นอน รพ.|เข้าโรงพยาบาล|ผ่าตัด|ใบรับรองแพทย์|ใบความเห็นแพทย์|ลาป่วย|sick leave|นัดหมอ|หาหมอ|กินยาประจำ|ยาประจำตัว|icu|ไอซียู|ห้องฉุกเฉิน' +
    '|แพ้ยา|แพ้กุ้ง|แพ้ถั่ว|แพ้นม|แพ้ไข่|แพ้แป้ง|แพ้อาหาร|แพ้อาหารทะเล|แพ้ยาเพนนิซิลิน|แพ้เพนนิซิลิน|allergic',

  // Read only in capitals and only with a state word against them: DM is also
  // a direct message, HT a hashtag.
  abbreviations: 'DM|HT|ARV|TB|OCD|ADHD|PTSD|CKD|SLE|MDD|IBD|CHF|COPD|PCOS|IBS|ITP|ALS|DVT',

  // Longer words that start like a term and are not one. The longest match
  // wins, so ไตรมาส is read whole and its ไต is never looked at.
  decoys:
    'ไตรมาส|ไตรภาค|ไตร่ตรอง|ท้องฟ้า|ท้องถิ่น|ท้องเรื่อง|ท้องตลาด|ท้องที่|ท้องถนน|ท้องนา|ท้องทะเล|คนท้อง' +
    '|ความดันลม|ความดันน้ำ|ความดันยาง|ความดันอากาศ|วัดความดัน|ตาบอดสี|ตับหมู|ตับไก่|ตับเป็ด|หัวใจสลาย' +
    '|หวัดดี|มะเร็งร้าย|นิ่วหน้า|หืดขึ้นคอ|แท้งก์|แท้งค์|ผู้ป่วย|หน้าท้อง' +
    '|โรคขี้เกียจ|โรคเลื่อน|โรคจน|โรคกลัวเงินหมด|โรคเบื่องาน|โรคขี้เหงา|โรคติดเกม|โรคติดมือถือ|โรคร้อน',

  // Narrow a condition and are hidden with it: มะเร็งเต้านม, ไตวายเรื้อรัง, breast cancer.
  parts: {
    after:
      'เต้านม|ปอด|ตับ|ตับอ่อน|ลำไส้|ลำไส้ใหญ่|ลำไส้ตรง|ลำไส้เล็ก|กระเพาะ|กระเพาะอาหาร|กระเพาะปัสสาวะ|เม็ดเลือดขาว|ต่อมน้ำเหลือง|ปากมดลูก|มดลูก|รังไข่' +
      '|ต่อมลูกหมาก|ต่อมไทรอยด์|ผิวหนัง|กระดูก|สมอง|ไต|โพรงจมูก|หลังโพรงจมูก|ช่องปาก|หลอดอาหาร|ท่อน้ำดี|ถุงน้ำดี|ไขกระดูก|อัณฑะ' +
      "|เรื้อรัง|เฉียบพลัน|ครึ่งซีก|ครึ่งตัว|ทั้งตัว|ระยะสุดท้าย|ระยะลุกลาม|'s disease|’s disease|'s| disease" +
      '|แต่กำเนิด|รูมาติก|รั่ว|ตีบ|ตัน|แตก|ต่ำ|เป็นพิษ|รุนแรง|ขั้นรุนแรง|หลังคลอด|ครึ่งล่าง|ครึ่งบน' +
      '|บำบัด|ในสมอง|หลอดเลือดหัวใจ|หัวใจ| disorder| syndrome',
    before:
      'breast|lung|liver|colon|colorectal|rectal|skin|prostate|cervical|stomach|gastric|bone|brain|kidney|ovarian|pancreatic|thyroid|bladder|blood|oral|throat|pulmonary|chronic|acute|ischemic|ischaemic|hemorrhagic|haemorrhagic|severe',
    lead: 'ยา|ยาลด|ยาละลาย|ยารักษา|ยาแก้|พาหะ',
    counted: 'ชนิดที่|ชนิด|ระยะที่|ระยะ|ขั้นที่|ขั้น|เกรด|type|stage|grade',
  },

  // "Has a disease called …": what follows is read as a condition even when it
  // is not listed. They carry the state word themselves.
  intros:
    'เป็นโรค|ป่วยเป็นโรค|ป่วยด้วยโรค|วินิจฉัยว่าเป็นโรค|ตรวจพบโรค|ตรวจเจอโรค|โรคประจำตัวคือ|โรคประจำตัว:|diagnosed with|มีโรค',

  // The first word after an intro that shows it is no condition.
  openStops:
    'อะไร|นี้|นั้น|นี่|ดังกล่าว|ประจำตัว|ร้ายแรง|ร้าย|เรื้อรัง|ติดต่อ|ใด|เดียวกัน|แบบ|ประเภท|ไหน|ขี้|เลื่อน|จน|เบื่อ|กลัว|รัก|คิดถึง|เหงา|ร้อน|ติด|ไม่|ที่|อย่าง',

  cues: {
    who: PERSON_CUES.who,
    titles: PERSON_CUES.titles,
    state:
      PERSON_CUES.state +
      '|ติด|เคยติด|หายจาก|ผล|ผลตรวจ|ผลเลือด|ผลแล็บ|ได้รับการรักษา|ป่วย|ป่วยเป็น|ป่วยเปน|ประวัติ|ประวัติการรักษา|ประวัติสุขภาพ|ประวัติการเจ็บป่วย|ติดเชื้อ|พบว่าเป็น|รู้ว่าเป็น|กินยา|ทานยา|รักษา|กำลังรักษา|รักษาตัว|ฉีดยา|ฉีด|ฉีดอินซูลิน|มีอาการ|suffers|hx|suffer|struggling with|bedridden|paralysed|paralyzed|recovering from|known|known case of|k/c/o|case of|dx|s/p|living with|battling|fighting|on treatment for|history of|medical history',
    // "The doctor said": the speaker is talking about themselves.
    report:
      'ตรวจพบ|ตรวจเจอ|ตรวจพบโรค|ตรวจเจอโรค|วินิจฉัยว่าเป็นโรค|ได้รับการวินิจฉัย|ได้รับการวินิจฉัยว่า|วินิจฉัยว่า|ใบรับรองแพทย์ระบุว่า|diagnosed|หมอบอกว่า|หมอบอก|แพทย์บอก|หมอว่า|คุณหมอบอกว่า|ผลตรวจบอกว่า|ผลตรวจออกมาว่า|หมอวินิจฉัยว่า|แพทย์วินิจฉัยว่า|แพทย์แจ้งว่า',
    bridge:
      PERSON_CUES.bridge +
      // "ผู้ป่วย" is no one in particular, and its ป่วย is not "is sick".
      '|ผู้ป่วย|เพื่อ|กิน|ทาน|after|after a|following|โรค|ประจำ|ชนิด|ระยะ|อาการ|เรื้อรัง|ไม่หาย|ไม่ดีขึ้น|ไม่ลด|ไม่ยอม|ทำ|กำลังทำ|อยู่ระหว่าง|breast|lung|liver|colon|skin|prostate|cervical|stomach|bone|brain|kidney|ovarian|pancreatic|type',
    connector: PERSON_CUES.connector,
    end: PERSON_CUES.end,
    terminator: PERSON_CUES.terminator,
    // "Because of" a condition: someone has it, and it caused something.
    cause: 'เพราะ|เพราะว่า|เนื่องจาก|เนื่องด้วย|เสียชีวิตด้วย|เสียชีวิตจาก|ติดเตียงจาก|because|because of|due to',
    neg: PERSON_CUES.neg + '|ไม่พบว่า|ไม่เจอว่า|ไม่ได้ป่วย|ไม่ป่วย|ไม่เคยป่วย|ไม่มีโรค|ไม่ได้ติด|ไม่ติดเชื้อ|ปลอด',
    negAfter: PERSON_CUES.negAfter + '|ไม่เจอ|ไม่พบ|ผลเป็นลบ|ผลลบ|เป็นลบ|negative|ผลปกติ|ปกติดี',
    hypo: PERSON_CUES.hypo + '|กลัวจะเป็น|กลัวเป็น|กลัว|เสี่ยง|เสี่ยงเป็น|เสี่ยงต่อ|ป้องกัน|ไม่อยากเป็น|risk of',
    question: PERSON_CUES.question,
    // A place, product or service named right before the term.
    place:
      'คลินิก|คลีนิก|แผนก|ศูนย์|ประกัน|ประกันภัย|วัคซีน|ตรวจคัดกรอง|คัดกรอง|โปรแกรม|แพ็กเกจ|แพคเกจ|หน่วย|ตึก|วอร์ด|มูลนิธิ|สมาคม|ชมรม|สถาบัน|โรงพยาบาล|ยา|อาหาร|เมนู|สูตร|หนังสือ|บทความ|คอร์ส|ผลิตภัณฑ์|อาหารเสริม|เครื่องวัด|ตรวจ|ผู้เชี่ยวชาญ|insurance|clinic|vaccine',
    // Going to that place for it: then the place says who is ill.
    visit: 'ไป|ไปหา|นัด|ติดตาม|รักษาที่|รักษาตัวที่|ตรวจที่|รับยาที่|รับยา|เข้า|นอน',
    service:
      'ครอบคลุม|ค่ารักษา|ค่ารักษาพยาบาล|คุ้มครอง|รับรักษา|ให้บริการ|รักษาฟรี|ดูแลผู้ป่วย|เชี่ยวชาญ|เชี่ยวชาญด้าน|ด้าน|สำหรับ|เหมาะกับ|เหมาะสำหรับ|ส่วนลด|โปรโมชั่น|for',
    // Speaking of anyone who has it, not of someone.
    generic: PERSON_CUES.generic + '|การตรวจพบ|การวินิจฉัย|patients',
    // After a term, it is an adjective: "ลูกค้ามะเร็งสุดๆ" is a difficult customer.
    slang: 'สุดๆ|สุด|ชะมัด|โคตร|มากๆ|จริงๆเลย',
    animal: PERSON_CUES.animal,
  },

  // Read anywhere in the sentence: news, statistics, advice.
  news: PERSON_CUES.news + '|ผู้ป่วยรายใหม่|ยอดผู้ป่วย|ยอดผู้ติดเชื้อ|วิธีป้องกัน|วิธีดูแล|วิธีรักษา|อาการของ|สาเหตุของ',

  // A question anywhere in the sentence: "คีโมมีผลข้างเคียงอะไรบ้าง" asks about
  // chemotherapy, it does not say the writer is having it.
  asking: PERSON_CUES.asking,
  // Nor does explaining it: "ฉายแสงคือ…".
  defines: PERSON_CUES.defines,

  // The other side's last message asked about health.
  asked:
    'โรคประจำตัว|แพ้ยา|แพ้อาหาร|แพ้อะไร|ประวัติการรักษา|ประวัติการแพ้|อาการ|ป่วย|โรค|กรุ๊ปเลือด|หมู่เลือด|ยาประจำ|ตั้งครรภ์|สุขภาพ|health|medical|allerg|condition|diagnos|blood type|pregnan',

  // A field whose value is health data, in JSON or a form.
  keys: '=problem|complaint|meds|อาการสำคัญ|health|medical|สุขภาพ|symptom|อาการ|treatment|การรักษา|medicine|medication|=condition|=conditions|comorbid|disabilit|ความพิการ|=problemlist|=problems|healthnote|medicalnote|pregnan|ตั้งครรภ์|=health|=healthstatus|=medical|=medicalnote|=สุขภาพ|=ภาวะสุขภาพ|=ข้อมูลสุขภาพ|diagnos|disease|illness|allerg|medicalhistory|medicalcondition|healthcondition|bloodtype|bloodgroup|underlying|chronic|medication|dx|hx|ประวัติการรักษา|ประวัติการเจ็บป่วย|ประวัติสุขภาพ|โรค|แพ้|วินิจฉัย|กรุ๊ปเลือด|หมู่เลือด|ยาที่ใช้',
  // Of those, a field whose value is everyday (an allergy), read as minor.
  // A drug allergy on a form is a medical record, hidden like the rest; a food
  // allergy says less.
  minorKeys: 'อาหาร|food|อาการ|symptom|complaint',
  // A value that says there is none.
  none: '-|none|no|n/a|na|null|nil|ไม่มี|ปกติ',

  blood: 'กรุ๊ปเลือด|เลือดกรุ๊ป|หมู่เลือด|เลือดหมู่|blood type|blood group',
}
