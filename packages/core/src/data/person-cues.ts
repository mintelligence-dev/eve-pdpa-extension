/**
 * Words that say a sentence is about a person, shared by every section 26
 * word list (HEALTH, and the categories after it).
 *
 * A category's own words (condition names, a place that treats them, the
 * verbs that say someone has it) stay in its own list, which adds them to
 * these: `neg: PERSON_CUES.neg + '|ไม่ป่วย'`. Fixing a word here fixes it
 * for every category.
 *
 * Self-written for this package (data/LICENCES.md). Each string is a list
 * joined by `|`, which minifies smaller than an array of strings.
 */
/** Each field is a list of words joined by `|`. */
export interface PersonCues {
  readonly who: string
  readonly titles: string
  readonly state: string
  readonly bridge: string
  readonly connector: string
  readonly end: string
  readonly terminator: string
  readonly neg: string
  readonly negAfter: string
  readonly hypo: string
  readonly question: string
  readonly generic: string
  readonly animal: string
  readonly news: string
  readonly asking: string
  readonly defines: string
}

export const PERSON_CUES: PersonCues = {
  // Someone the sentence can be about: the writer, family, a customer.
  who:
    'ผม|กระผม|ดิฉัน|ฉัน|หนู|เขา|เค้า|เธอ|ตัวเอง|แม่|พ่อ|คุณแม่|คุณพ่อ|แม่ผม' +
    '|พ่อผม|ลูก|ลูกสาว|ลูกชาย|สามี|ภรรยา|ภรรยาผม|แฟน|พี่|น้อง|พี่สาว|พี่ชาย' +
    '|น้องสาว|น้องชาย|ยาย|ปู่|ย่า|คุณยาย|คุณตา|คุณปู่|คุณย่า|ป้า|ลุง|น้า' +
    '|หลาน|ญาติ|เพื่อน|เพื่อนสนิท|ลูกค้า|พนักงาน|คนไข้|เจ้าของบัญชี' +
    '|ผู้เอาประกัน|ท่าน|ข้าพเจ้า|ผู้เช่า|ผู้เอาประกัน|ผู้เอาประกันภัย' +
    '|ไรเดอร์|สมาชิก|คู่กรณี|เจ้าสาว|เจ้าบ่าว|นักเรียน|ผู้โทร|ผู้รับบริการ' +
    '|ผู้สมัคร|ผู้โดยสาร|คนนี้|รายนี้|ท่านนี้|i|my|he|she|they|mom|mum|dad' +
    '|mother|father|wife|husband|son|daughter|sister|brother|patient' +
    '|customer|client|caller|passenger|member|tenant|employee|student' +
    "|friend|i'm|im|i am|i've|she's|he's" +
    '|ครู|อาจารย์|เจ้านาย|หัวหน้า|เพื่อนบ้าน|หลานสาว|หลานชาย|แขก|ป๊า|ปะป๊า|หม่าม้า|หม่ามี้|มาม้า' +
    '|ที่บ้าน|บ้านนี้|บ้านผม|บ้านเรา|applicant|candidate|guest|boss|neighbour|neighbor|teacher' +
    // Dialect and casual: northern, Isan, southern; kin a child calls by.
    '|กู|ข้า|ชั้น|ฉาน|ข้อย|ตา|อา|แหมะ|เปาะ|พ่อใหญ่|แม่ใหญ่|แม่อุ๊ย|พ่ออุ๊ย|อุ๊ย|ป้อ|แม่เฒ่า|พ่อเฒ่า' +
    // Roles a shop, office or school writes of.
    '|ผู้ประกันตน|ผู้ใช้บริการ|ผู้เข้าพัก|ผู้เข้าร่วม|ผู้ปกครอง|เพื่อนร่วมงาน|ลูกน้อง|ลูกจ้าง|นายจ้าง|คุณครู|ครูประจำชั้น|pt|pt.' +
    // Formal and in-law kin; students, learners, victims.
    '|มารดา|บิดา|คุณมารดา|คุณบิดา|บุตร|บุตรสาว|บุตรชาย|ภริยา|น้าสาว|น้าชาย|อาสาว|อาชาย|พี่สะใภ้|น้องสะใภ้|พี่เขย|น้องเขย|ลูกสะใภ้|ลูกเขย|แม่ยาย|พ่อตา|แม่สามี|พ่อสามี|นักศึกษา|ผู้เรียน|ผู้เสียหาย|ผู้ใช้|แรงงาน|คนงาน|partner|kid|our daughter|our son|รูมเมท|roommate|เพื่อนร่วมห้อง|พ่อเฮา|แม่เฮา|ลูกเฮา|ลูกๆ|พี่ๆ|น้องๆ|เพื่อนๆ' +
    '|ผู้เสียชีวิต|ผู้วายชนม์|ผู้ตาย|ผู้ล่วงลับ|ผัว|เบิ้น|เปิ้น|ข้าเจ้า|ป้อหลวง|แม่หลวง' +
    // Who an order goes to or comes from, as a shop chat names them (demo report, 22 Dec).
    '|คนรับ|คนรับของ|ผู้รับ|ผู้รับของ|ผู้รับพัสดุ|ผู้รับสินค้า|คนสั่ง|ผู้สั่ง|ผู้สั่งซื้อ|คนซื้อ|ผู้ซื้อ|recipient|receiver|buyer' +
    // English kin and roles; his and her own what follows.
    '|อีกคน|อีกท่าน|อีกคนเป็น|อีกท่านเป็น|her|his|aunt|uncle|grandma|grandmother|grandpa|grandfather|cousin|nephew|niece|groom|bride|insured|staff|colleague|resident|deceased|the deceased',
  // May be followed by a name: คุณสมชาย, นายสมชาย, พี่ต้น, ลุงชัย.
  // Not ป้า, น้า, ย่า, ยาย, ตา or อา: read inside ป้าย, หน้า, อย่าง, ขยาย, ตาม, อาการ
  // they would let any name-like word before a term count as someone.
  titles:
    'คุณ|น้อง|พี่|ลุง|ปู่|เจ๊|เฮีย|นาย|นาง|นางสาว|น.ส.|เด็กชาย|เด็กหญิง|ด.ช.|ด.ญ.|mr.|mrs.|ms.' +
    // Kin and roles written before a name: คุณยายสมทรง, พนักงานสมศรี, Patient K.
    '|คุณยาย|คุณตา|คุณย่า|คุณปู่|คุณลุง|คุณป้า|คุณน้า|พนักงาน|ลูกค้า|คนไข้|หนาน|บัก|mr|mrs|ms|miss|dr|dr.|khun|father|patient|employee|guest|passenger',
  // Says the person is or has it. Each category adds its own verbs.
  // A denial that names the state is a state too: "ไม่ได้เป็น" speaks of being.
  state:
    "เป็น|เปน|เป๋น|มี|เคยเป็น|ยังเป็น|เพิ่งเป็น|has|have|had|got|i'm|i am|she's|he's|my|her|his|used to be|became|become" +
    '|ไม่ได้เป็น|ไม่เป็น|ไม่เคยเป็น|ไม่มี|ไม่ได้มี|ไม่เปน|ไม่ได้เปน|ไม่เคยมี|ไม่เคยมีประวัติ|ไม่มีประวัติ' +
    '|ไม่มีใครเป็น|ไม่มีใครมี|denies|denying|deny|อีกคนเป็น|อีกท่านเป็น',
  // Words that may sit between a person and a term without breaking the chain.
  bridge:
    'ก็|ยัง|เคย|จะ|ได้|มี|อยู่|แล้ว|มา|ด้วย|ของ|เรื่อง|เพิ่ง|ว่า|รู้ว่า' +
    '|เพิ่งรู้ว่า|บอกว่า|ตอนนี้|นะ|น่ะ|ท่านนี้|รายนี้|คนนี้|ทั้ง|เลย|คือ' +
    '|อีก|เหมือนกัน|กำลัง|ต้อง|ให้|อายุ|ปี|:|ช่วงนี้|ล่าสุด|วันนี้|พรุ่งนี้' +
    '|เมื่อวาน|ทุกวัน|ทุกเดือน|ทุกสัปดาห์|ของเรา|ของผม|ของฉัน|ของดิฉัน' +
    '|ของหนู|แจ้งว่า|เล่าว่า|ระบุว่า|ให้ข้อมูลว่า|a|an|the|of|from|been|is' +
    '|are|was|also|on|in|now|still|currently|as|เจ้า|พาหะ|เป็นพาหะ' +
    // "can't say that I don't have…": a denial's frame (benchmark, 17 Dec).
    // "can't deny", "ปฏิเสธไม่ได้ว่า": a denial of a denial, so no denial at all.
    "|แค่|เพียง|just|only|say|saying|that|can't deny|cannot deny|can’t deny|ปฏิเสธไม่ได้ว่า|ไม่ปฏิเสธว่า|ไม่ได้ปฏิเสธว่า" +
    // The frame of a doubled denial: "I won't pretend I'm not…", "it's not
    // true that…", "I never said I wasn't…", "don't tell me he isn't…".
    '|pretend|pretending|true|said|tell me|claim|claiming' +
    // Words that start like a title and are not one: คุณภาพ is no person.
    '|คุณภาพ|คุณสมบัติ|คุณค่า|คุณธรรม|คุณประโยชน์|คุณลักษณะ|คุณูปการ|นายหน้า|นายทุน' +
    // A room, bed or seat, before its number: "แขกห้อง 1204".
    '|ห้อง|เตียง|โต๊ะ|บ้านเลขที่|เลขที่|ที่นั่ง|room|bed|table|seat|no.|#',
  // A list: terms joined by these share what was said of the first.
  connector: 'และ|กับ|หรือ|แล้วก็|รวมถึง|,|、|/|&|and|or',
  // Polite endings: a space after one ends a sentence.
  end: 'ครับ|ค่ะ|คะ|ค่า|คับ|จ้า|จ้ะ|ฮะ|ค้าบ',
  // Starts a new clause: what came before no longer applies.
  terminator: 'แต่|แต่ว่า|ส่วน|ทว่า|แม้ว่า|but',
  // Denies it, read before the term.
  neg:
    'ไม่ได้เป็น|ไม่เป็น|ไม่เคยเป็น|ไม่ใช่|ไม่มี|ไม่ได้มี|ไม่ได้|no|not|never|without' +
    "|don't|doesn't|didn't|isn't|wasn't|aren't|do not|does not|did not|don’t|doesn’t" +
    '|บ่|บ่ได้|บ่ได้เป็น|บ่แม่น|ไม่เคยมี|ไม่เคยมีประวัติ|ไม่มีประวัติ|ไม่มีใครเป็น|ไม่มีใครมี' +
    // Without the apostrophe, or the other contractions (benchmark, 17 Dec).
    // "ม่าย" is left out: it is also "widowed", and "แม่ม่ายเป็น…" is a mother.
    "|can't|cannot|won't|haven't|hasn't|hadn't|weren't|can’t|won’t|haven’t|hasn’t|hadn’t|weren’t" +
    '|dont|doesnt|didnt|isnt|wasnt|arent|cant|havent|hasnt|hadnt|denies|denying|deny' +
    '|ไม่เปน|ไม่ได้เปน|ไม่ได|ไม่ไช่' +
    // "I wouldn't say I have it" denies; "I wouldn't say I'm not" toggles it
    // back, as every denial in a run does (benchmark, 18 Dec).
    "|wouldn't|couldn't|shouldn't|wouldn’t|couldn’t|shouldn’t|wouldnt|couldnt|shouldnt|would not|could not|should not",

  // Denies it, read after the term.
  negAfter: 'ไม่มี|ไม่ใช่',
  // Supposes it.
  hypo:
    'ถ้า|หาก|เมื่อ|ใครที่|ท่านใด|ผู้ใด|สมมติ|สมมุติ|กรณี|ในกรณีที่|เผื่อ|เผื่อว่า' +
    '|อยากรู้ว่า|if|whether|in case' +
    // Supposed, or suspected, but not said to be so (benchmark, 17 Dec).
    '|สงสัยว่า|ไม่แน่ใจว่า|assume|assuming|suppose|supposing|suspect|suspects|suspected',
  // Asks it, right after the term.
  // Not ใช่ไหม: "ภรรยาเป็นคาทอลิก ใช่ไหมคะ" confirms what was said.
  question: 'ไหม|มั้ย|ไม๊|หรือเปล่า|รึเปล่า|หรือไม่|ป่าว|รึป่าว|?|？',
  // Speaking of anyone, not of someone.
  generic:
    'ท่านใด|ผู้ใด|ที่เป็น|ที่ป่วย|ผู้ที่|คนที่|ทุกคน|ใครที่|ผู้เป็น|คนเป็น|ใครเป็น' +
    '|มีใครเป็น|ผู้มี|ประชากร|คนไทย|people with|anyone',
  // The subject is an animal, not a person.
  animal: 'แมว|หมา|สุนัข|น้องหมา|น้องแมว|ปลา|กระต่าย|สัตว์เลี้ยง|cat|dog|pet',
  // Read anywhere in the sentence: news, statistics, research.
  news: 'ข่าว|สถิติ|เพิ่มขึ้น|ร้อยละ|รายงานว่า|อัตราการ|ความรู้|งานวิจัย|news|study',
  // A question or request anywhere in the sentence, and what counts as one
  // in the other side's last message.
  asking:
    'ที่ไหน|ไหน|อะไร|บ้าง|กี่|ทำไม|เพราะอะไร|why|เท่าไหร่|เท่าไร|เมื่อไหร่|เมื่อไร|ยังไง|อย่างไร|ไหม|มั้ย|ไม๊' +
    '|หรือเปล่า|รึเปล่า|หรือไม่|?|？|how|what|where|which|can i|should' +
    '|ขอทราบ|รบกวนแจ้ง|รบกวนขอ|กรุณาแจ้ง|กรุณาระบุ|โปรดแจ้ง|โปรดระบุ' +
    '|แจ้งด้วย|please',
  // Explaining a word, read like `asking`: "ฉายแสงคือ…".
  defines: 'คือ|หมายถึง|เป็นคำ|เป็นการ|เป็นวิธี|is a|is an|is the|refers to|means',
}
