# eve-pdpa-extension

ตรวจจับและปิดข้อมูลส่วนบุคคลไทยในข้อความ ก่อนส่งต่อให้ AI model, AI agent, tool, log หรือคนรีวิว

[![CI](https://github.com/mintelligence-dev/eve-pdpa-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/mintelligence-dev/eve-pdpa-extension/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![core](https://img.shields.io/npm/v/@mintelligence/eve-pdpa-core?label=core)](https://www.npmjs.com/package/@mintelligence/eve-pdpa-core)
[![cli](https://img.shields.io/npm/v/@mintelligence/eve-pdpa-cli?label=cli)](https://www.npmjs.com/package/@mintelligence/eve-pdpa-cli)
[![eve](https://img.shields.io/npm/v/@mintelligence/eve-pdpa?label=eve)](https://www.npmjs.com/package/@mintelligence/eve-pdpa)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)

> เปลี่ยนชื่อแพ็กเกจแล้ว: ย้ายไป scope `@mintelligence` บน npm — `@eve-pdpa-extension/core` เป็น `@mintelligence/eve-pdpa-core`, `/cli` เป็น `@mintelligence/eve-pdpa-cli` และ `/eve` เป็น `@mintelligence/eve-pdpa` ชื่อเดิม deprecate แล้ว

[English](README.md) · **ภาษาไทย**

<a href="https://eve-pdpa-extension.vercel.app">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/demo-dark.png">
    <img alt="หน้า live demo: ข้อความลูกค้าที่มีเลขบัตรประชาชนและเบอร์โทรเป็นเลขไทย ถูกทำความสะอาด ตรวจ และปิด ก่อนถึง AI" src=".github/assets/demo-light.png">
  </picture>
</a>

**[ลองใช้ในเบราว์เซอร์ →](https://eve-pdpa-extension.vercel.app)** ไลบรารีตัวจริงทำงานอยู่ในหน้าเว็บ ไม่ต้องติดตั้ง และข้อความที่พิมพ์ไม่ถูกส่งออกไปไหน ส่วนขั้นสุดท้าย [คุยกับ agent](https://eve-pdpa-extension.vercel.app/#s11) คุยกับ eve agent ตัวจริงที่ห่อด้วยแพ็กเกจนี้ แล้วแสดงว่าโมเดล tool และลูกค้าแต่ละฝ่ายเห็นอะไร

หรือ deploy eve agent ตัวอย่างขึ้น Vercel ของคุณเอง ปุ่มจะให้กรอก key 2 ตัวและ key ของ AI Gateway แล้วสร้าง Redis สำหรับเก็บ token ให้ ([ค่าแต่ละตัวทำอะไร](examples/pdpa-agent#deploy-to-vercel))

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmintelligence-dev%2Feve-pdpa-extension%2Ftree%2Fmain%2Fexamples%2Fpdpa-agent&project-name=pdpa-agent&repository-name=pdpa-agent&env=PDPA_HMAC_KEY%2CPDPA_SESSION_KEY%2CAI_GATEWAY_API_KEY&envDescription=Two%20different%20random%20secrets%20of%2032%20bytes%20or%20more%2C%20one%20for%20each%20PDPA%20key.%20Make%20each%20with%3A%20openssl%20rand%20-hex%2032.%20AI_GATEWAY_API_KEY%3A%20Vercel%20%3E%20AI%20Gateway%20%3E%20API%20Keys%2C%20with%20a%20budget.&envLink=https%3A%2F%2Fgithub.com%2Fmintelligence-dev%2Feve-pdpa-extension%2Ftree%2Fmain%2Fexamples%2Fpdpa-agent%23environment-variables&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22upstash%22%2C%22productSlug%22%3A%22upstash-kv%22%2C%22protocol%22%3A%22storage%22%7D%5D)

> **เป็นเครื่องมือทางเทคนิค ไม่ใช่ใบรับรองการปฏิบัติตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล**

## ใน repository นี้มีอะไร

| | คืออะไร | ใช้ที่ไหน | ลองใช้ |
|---|---|---|---|
| [`packages/core`](packages/core) | ไลบรารีที่แอปเรียกกับทุกข้อความ: ตรวจหา ปิด 6 แบบ token และบันทึก ไม่มี dependency | Node 18.18+, Deno, Bun, Cloudflare Workers, browser | `npm install @mintelligence/eve-pdpa-core` |
| [`packages/cli`](packages/cli) | ตรวจไฟล์แชทเก่า (JSONL, CSV, LINE OA) และตรวจไฟล์กติกา โดยไม่ต้องเขียนโค้ด | Node 18.18+ | `npx @mintelligence/eve-pdpa-cli scan chats.csv` |
| [`packages/eve`](packages/eve) | ตัวห่อ agent ที่สร้างด้วย [eve](https://eve.dev): ห่อทุก channel, โมเดล, tool และ session | Node 24+, eve 1.5+ | `eve add` (ดู[เริ่มใช้งาน](#เริ่มใช้งาน)) |
| [`packages/middleware`](packages/middleware) | middleware สำหรับ Express, Hono และ Next.js: ปิดข้อมูลส่วนบุคคลใน body ของ request แชทก่อนถึง handler และตรวจคำตอบแบบ JSON ก่อนส่งออก | Node 18.18+, Deno, Bun, Cloudflare Workers | ยังไม่อยู่บน npm |
| [`packages/mcp`](packages/mcp) | MCP server ที่มี `pdpa_scan` และ `pdpa_redact` ให้ AI agent (Claude Code, Claude Desktop, Cursor) หาและปิดข้อมูลส่วนบุคคลก่อนข้อความถูกส่งต่อ | Node 20+ | ยังไม่อยู่บน npm |
| [`examples/pdpa-agent`](examples/pdpa-agent) | eve agent ร้านค้าตัวอย่างที่ติดตั้งด้วย `eve add` รันได้จริง | เครื่องของคุณ หรือ Vercel | `npm run dev` · [deploy ของคุณเอง](examples/pdpa-agent#deploy-to-vercel) |
| [`examples/demo`](examples/demo) | หน้า live demo สร้างด้วย Next.js และ [Mintel UI](https://mintel-ui.vercel.app) พร้อม eve agent ที่ขั้นสุดท้ายคุยด้วย | เบราว์เซอร์ · agent อยู่บน Vercel | [eve-pdpa-extension.vercel.app](https://eve-pdpa-extension.vercel.app) |

ทุกตัวใช้โค้ดตรวจและปิดชุดเดียวกันใน `packages/core`

## ทำงานอย่างไร

guard เป็นด่านที่คั่นระหว่างลูกค้ากับ AI ทำงานบน server ของร้านเอง

```
ลูกค้า ──▶ ทำความสะอาด ──▶ ตรวจหา ──▶ ตัดสินจุดที่ซ้อน ──▶ ปิดตามกติกา ──▶ AI เห็น [tok:…]
                                                                          │
     tool ที่กติกาอนุญาต  ◀── แลก token เป็นค่าจริง ◀────────────────────┤
                                                                          ▼
ลูกค้าเห็น xxx-xxx-7777  ◀──────────── ตรวจคำตอบขาออก ◀──────────── AI ตอบ [tok:…]

               ทุกขั้นเขียนบันทึก (audit) โดยไม่มีค่าจริงอยู่ข้างใน
```

1. **ทำความสะอาด** เปลี่ยนเลขไทยและเลขตัวกว้างเป็นเลขปกติ ลบอักขระที่มองไม่เห็นที่แทรกอยู่ในตัวเลข แล้วคำนวณตำแหน่งกลับ ส่วนอื่นของข้อความจึงเหมือนที่ลูกค้าพิมพ์ทุกตัวอักษร
2. **ตรวจหา** 17 ประเภท: เลขบัตรประชาชน, เบอร์โทร, อีเมล, เลขบัญชี, บัตรเครดิต, LINE user ID, ทะเบียนรถ, วันเกิด, เลขพาสปอร์ต, พร้อมเพย์, ที่อยู่, ชื่อคน และข้อมูลอ่อนไหวตาม PDPA มาตรา 26 อีก 5 ประเภท คือสุขภาพ ศาสนา เชื้อชาติ ความพิการ และประวัติอาชญากรรม ซึ่งอ่านจากคลังคำในตัว เมื่อประโยคผูกข้อมูลนั้นกับคน แต่ละรายการมีค่าความมั่นใจ ตัดสินด้วยหลักตรวจ (mod-11, Luhn) รูปแบบ และคำบอกใบ้อย่าง "เบอร์" หรือ "บัญชี" ไม่ใช้ AI และไม่ออกเน็ต
3. **ตัดสินจุดที่ซ้อนกัน** ถ้าสองรายการทับกัน จะปิดรวมเป็นช่วงเดียว ไม่มีค่าไหนถูกปิดครึ่งๆ กลางๆ
4. **ปิดตามกติกา** ไฟล์ JSON ไฟล์เดียวบอกว่าเจอแต่ละประเภทแล้วให้ทำอะไร: `redact`, `mask`, `tokenise`, `hash`, `flag` หรือ `block`
5. **token** tool แลก token กลับเป็นค่าจริงได้เฉพาะ purpose ที่กติกาอนุญาต ในห้องแชทเดียวกัน และก่อนหมดอายุ ส่วนคำตอบที่ส่งถึงลูกค้า token จะแสดงเป็นแบบปิด
6. **บันทึก** ทุกครั้งที่ตรวจ แลก token และโหลดกติกา จะถูกบันทึก แต่ในบันทึกไม่มีค่าจริง

## หลักความปลอดภัย

| กฎ | บังคับใช้อย่างไร |
|---|---|
| บันทึกไม่มีค่าจริง | บันทึกเก็บแค่ประเภท ตำแหน่ง และสิ่งที่ทำ ไม่เก็บข้อความที่ตรวจเจอ ส่วน `sessionId` และ `ref` ถูกเก็บตามที่ส่งมา จึงไม่ควรใช้เบอร์หรือ LINE userId เป็นค่าพวกนี้ |
| ค่าจริงไปถึงเฉพาะที่อนุญาต | `guard.resolve()` แลก token ได้เฉพาะ purpose ที่อยู่ใน `allowedPurposes` ในห้องแชทของ token นั้น และก่อนครบ `ttlSec` (สูงสุด 3600 วินาที) ใน eve มีแค่ tool ที่ห่อด้วย `pdpa.tool()` ที่แลกได้ |
| ลูกค้าไม่เห็น token | ขาออก (`boundary: 'outbound'`) แปลง token ของห้องนี้เป็นค่าที่ปิดแล้ว เช่น `xxx-xxx-7777` ส่วน token อื่นกลายเป็นชื่อประเภท |
| ข้อความที่ถูก block ไม่หลุด | `block` คืน `text: ''` เสมอ ถึงจะลืมเช็ค `outcome` ข้อความก็ไม่ถูกส่งต่อ |
| ที่เก็บ token พัง ข้อความไม่หลุด | ถ้าเก็บ token ไม่ได้ ข้อความจะถูกบล็อกแทนการปล่อยผ่าน |
| core ออกเน็ตไม่ได้ | ไม่มี dependency ไม่ใช้ `node:` builtin และไม่เรียก network บังคับด้วย `pnpm gates` และ smoke test บน Deno ที่ไม่ให้ permission ใดๆ |
| ไม่มีข้อมูลจริงใน repo | ทุกไฟล์ใน `tools/fixtures/` ต้องลงชื่อใน `tools/fixtures/ATTESTATION.md` ว่าเป็นข้อมูลสังเคราะห์ |

## เริ่มใช้งาน

### ห่อ agent ที่สร้างด้วย eve

ต้องใช้ Node 24 ขึ้นไป และ agent บน eve 1.5 หรือ 1.x ที่ใหม่กว่า (`npx eve@latest init my-agent`) ถ้ายังใช้ eve 0.80.x ให้ใช้ `@mintelligence/eve-pdpa@0.2.0`

```bash
eve add https://cdn.jsdelivr.net/npm/@mintelligence/eve-pdpa@0.5.0/r/pdpa.json --overwrite
```

คำสั่งนี้เขียนไฟล์กติกา ห่อ channel และเพิ่ม hook ให้ จากนั้นห่อโมเดลใน `agent/agent.ts` และตั้ง key 2 ตัว ขั้นตอนครบอยู่ใน [README ของ eve](packages/eve/README.th.md#ติดตั้งใน-3-ขั้น) และ [`examples/pdpa-agent`](examples/pdpa-agent) คือ agent ที่ทำตามขั้นตอนนี้จนเสร็จ

หรือ deploy agent ตัวอย่างนั้นขึ้น Vercel ของคุณด้วยปุ่มเดียว ปุ่มจะให้กรอก key 2 ตัวและ key ของ AI Gateway สร้าง Redis สำหรับเก็บ token ให้ และอธิบายตัวแปรแต่ละตัวไว้[ใน README ของตัวอย่าง](examples/pdpa-agent#deploy-to-vercel)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmintelligence-dev%2Feve-pdpa-extension%2Ftree%2Fmain%2Fexamples%2Fpdpa-agent&project-name=pdpa-agent&repository-name=pdpa-agent&env=PDPA_HMAC_KEY%2CPDPA_SESSION_KEY%2CAI_GATEWAY_API_KEY&envDescription=Two%20different%20random%20secrets%20of%2032%20bytes%20or%20more%2C%20one%20for%20each%20PDPA%20key.%20Make%20each%20with%3A%20openssl%20rand%20-hex%2032.%20AI_GATEWAY_API_KEY%3A%20Vercel%20%3E%20AI%20Gateway%20%3E%20API%20Keys%2C%20with%20a%20budget.&envLink=https%3A%2F%2Fgithub.com%2Fmintelligence-dev%2Feve-pdpa-extension%2Ftree%2Fmain%2Fexamples%2Fpdpa-agent%23environment-variables&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22upstash%22%2C%22productSlug%22%3A%22upstash-kv%22%2C%22protocol%22%3A%22storage%22%7D%5D)

### ใช้ไลบรารีในโค้ดของคุณเอง

```bash
npm install @mintelligence/eve-pdpa-core
```

```ts
import { readFileSync } from 'node:fs'
import { createGuard, parsePolicy } from '@mintelligence/eve-pdpa-core'

const guard = createGuard({
  policy: parsePolicy(readFileSync('pdpa-policy.json', 'utf8')),
  hmacKey: process.env.PDPA_HMAC_KEY, // openssl rand -hex 32
  onAudit: (event) => console.log(JSON.stringify(event)),
})

const inbound = await guard.process('เบอร์ ๐๙๑-๘๘๘-๗๗๗๗ ค่ะ', { sessionId: 'conv_8f2a' })
inbound.text // 'เบอร์ [tok:rfdbkfrtnsmbvpsh] ค่ะ'  ← สิ่งที่ AI เห็น
```

รัน guard **ฝั่ง server เท่านั้น** เพราะ key และ token ที่อยู่ในเบราว์เซอร์ใครก็อ่านได้ ตัวอย่างเต็ม (tool แลก token และปิดคำตอบขาออก) อยู่ใน[เริ่มใช้ของ core](packages/core/README.th.md#เริ่มใช้)

### ตรวจไฟล์แชทเก่า

```bash
npx @mintelligence/eve-pdpa-cli scan chats.csv
```

รายงานว่าไฟล์มีข้อมูลส่วนบุคคลประเภทไหน อยู่บรรทัดไหน โดยไม่พิมพ์ค่าจริงออกมา ดู [README ของ cli](packages/cli/README.th.md)

## ข้อจำกัด

- ชื่อคนและที่อยู่ตรวจเจอเฉพาะเมื่อมีอะไรชี้ถึง: ชื่อต้องมีคำนำหน้า (นาย นางสาว ยศ Mr Dr …) คำแนะนำตัว ("ผมชื่อ" "my name is") ป้ายในฟอร์ม หรือเป็นคำตอบของคำถามที่ถามชื่อ · ที่อยู่ต้องมีส่วนประกอบ 3 ชนิด (บ้านเลขที่ ซอย ตำบล อำเภอ จังหวัด รหัสไปรษณีย์) หรือ 2 ชนิดคู่กับคำอย่าง "ที่อยู่" หรือ "address" · ชื่อลอย ๆ กลางประโยค ชื่อเล่น และสถานที่ที่ไม่มีป้ายบอก ตรวจไม่เจอ (ต้องใช้ NER)
- เลขบัญชี เบอร์ที่ไม่มี 0 นำหน้า ทะเบียนรถ วันเกิด และเลขพาสปอร์ต ต้องมีคำบอกใบ้ เช่น "เลขบัญชี" "วันเกิด" หรือส่งคำถามของอีกฝ่ายมาเป็น `context`
- eve: รองรับ eve 1.5 และ 1.x ที่ใหม่กว่า (eve 0.80.x ใช้ 0.2.0) HTTP channel ของ eve ยังไม่ถูกปิดตอนขาออก และเมื่อใช้ policy ที่ tokenise การ์ดอนุมัติและการ์ดคำถามที่ eve สร้างจากประวัติ session จะแสดง token ตามที่เป็น
- สุขภาพ ศาสนา เชื้อชาติ ความพิการ และประวัติอาชญากรรมอ่านจากคลังคำ ไม่ได้เข้าใจประโยค: บนชุดทดสอบที่เขียนหลังการปรับ พลาดข้อมูลสุขภาพราว 1 ใน 4 ศาสนา เชื้อชาติ ความพิการ และประวัติอาชญากรรมราว 1 ใน 8 และบทความสุขภาพที่ไม่ได้พูดถึงใครโดนปิดราว 3 ข้อความต่อ 1,000 · ดูหัวข้อความแม่นยำใน [README ของ core](packages/core/README.th.md#ความแม่นยำ)
- ตัวเลขความแม่นยำวัดจากข้อมูลสังเคราะห์ จึงเป็นค่าสูงสุดที่ทำได้ ไม่ใช่ค่าที่จะเจอจริง

รายการเต็มอยู่ในหัวข้อข้อจำกัดของ [core](packages/core/README.th.md#ข้อจำกัดที่รู้อยู่) และ [eve](packages/eve/README.th.md#ข้อจำกัดที่ควรรู้)

## แผนงาน

ยังไม่มีกำหนดเวอร์ชัน ลำดับอาจเปลี่ยนได้

- **ปิดข้อมูลขาออกของ HTTP channel** ใน eve
- **โหลดกติกาจากไฟล์** (`@mintelligence/eve-pdpa-policy`) อ่าน YAML และตรวจเต็มรูปแบบ ใช้ได้เฉพาะ Node จึงแยกจาก core ที่ไม่มี dependency
- **ตรวจชื่อด้วยโมเดล NER** (`@mintelligence/eve-pdpa-ner`) แยกจาก core เพราะโมเดลใหญ่หลายร้อย MB ยังไม่ได้เลือกโมเดล ต้องตรวจ license ก่อน

### Release 0.4

core และ cli 0.4.0 กับ eve 0.5.0 มี:

| รายการ | อยู่ที่ | หมายเหตุ |
|---|---|---|
| สุขภาพ ศาสนา เชื้อชาติ ความพิการ และประวัติอาชญากรรม (PDPA มาตรา 26) | core · `HEALTH` `RELIGION` `ETHNICITY` `DISABILITY` `CRIMINAL_RECORD` | เปิดเป็นค่าเริ่มต้น ใช้คลังคำในตัว (ราว 88 KB ของ core) · ตรวจเจอเมื่อประโยคผูกกับคน "คลินิกเบาหวานเปิดกี่โมง" "อาหารฮาลาล" หรือ "ผ้าปักม้ง" จึงไม่นับ · สัญชาติไม่ใช่เชื้อชาติ: ชื่อประเทศคำเดียว ("ลูกค้าคนจีน") ไม่จับ · ความพิการเป็นประเภทของตัวเอง โรคที่เป็นสาเหตุนับเป็นสุขภาพ · ประวัติอาชญากรรมคือการรับโทษ คำตัดสิน หรือการถูกจับ/แจ้งข้อหา ไม่ใช่ใบสั่ง คดีแพ่ง หรือผู้เสียหาย · ที่ปฏิเสธ สมมติ หรือถาม ("ผมไม่ได้เป็นเบาหวาน") รายงานที่ 0.6 พร้อม `qualifier` ต่ำกว่าเกณฑ์เริ่มต้น ตั้ง `negated` / `hypothetical` ในกฎเพื่อ redact หรือ flag ได้ · **policy ที่ไม่มีกฎของประเภทเหล่านี้จะ redact** (`onUnmapped`) · **ทำไม่ได้:** เข้าใจประโยค ดูข้อจำกัดด้านบน |
| ปิดผิดน้อยลง ข้อมูลหลุดน้อยลง | core | จากรายงานทดสอบ demo และ blind test 3 รอบ: เลขพัสดุ ออเดอร์ รหัสสินค้า ใบแจ้งหนี้ และเลขในลิงก์ ไม่ถูกนับเป็นเบอร์หรือเลขบัตร · คอลัมน์เลขอ้างอิงใน CSV ไม่ใช่เบอร์ · "+66 (0) 81 …" เบอร์ที่พิมพ์ด้วย emoji ตัวเลข และอีเมลที่พิมพ์ `[at]` / แอท ตรวจเจอ · ผู้รับหรือชื่อเปล่าเป็นเจ้าของข้อมูลมาตรา 26 ("สมหญิงเป็นคนตาบอด") · ชื่อใต้ key ของ JSON เช่น `"name"` ตรวจเจอ |
| `resolve` คืนค่าที่พิมพ์จริง | core · `guard.resolve` | ค่าตามที่ลูกค้าพิมพ์ (`typed`) คู่กับค่าที่ปรับรูปแล้ว |
| มาตรา 26 ใน eve adapter | eve · `createPdpa` | อ่าน 5 ประเภทข้างบน และบอกชื่อประเภทเมื่อ block · ต้องใช้ core 0.4 |

วางแผนไว้ ไม่อยู่ใน 0.4:

| รายการ | สถานะ | หมายเหตุ |
|---|---|---|
| stream ใน eve adapter | ยังไม่เริ่ม | `createStreamGuard` ยังไม่ได้ต่อเข้า `@mintelligence/eve-pdpa` |
| ข้อมูลมาตรา 26 อื่น | ยังไม่เริ่ม | การเป็นสมาชิกสหภาพแรงงาน เมื่อประโยคผูกกับคน · **ใช้กฎทำไม่ได้:** ความคิดเห็นทางการเมือง พฤติกรรมทางเพศ ข้อมูลพันธุกรรม · **ไม่ใช่ข้อความ:** ข้อมูลชีวภาพจริง (ลายนิ้วมือ ใบหน้า เสียง) |
| Thai NER (ไม่บังคับ) | **ติดอยู่** | ต้องยืนยัน license ของโมเดลฐาน และต้องลองกับแชท LINE OA จริงให้เห็นว่าคุ้ม · วัดวันนี้ปิดชื่อในแชทสังเคราะห์ได้ราว 40% · ไม่อยู่ใน `core` ไม่อยู่ในเบราว์เซอร์ |
| middleware และ mcp บน npm | ยังไม่ปล่อย | อยู่ใน repository นี้และมีเทสต์แล้ว |

### Release 0.3

core และ cli 0.3.0 มี:

| รายการ | อยู่ที่ | หมายเหตุ |
|---|---|---|
| พร้อมเพย์ ที่อยู่ ชื่อคน | core · `PROMPTPAY` `ADDRESS` `PERSON_NAME` | ชื่อและที่อยู่ตรวจเจอเมื่อมีอะไรชี้ถึง ดูข้อจำกัดด้านบน |
| รายงาน HTML | cli · `eve-pdpa scan --html` | ไม่มีค่าจริง ไม่โหลดอะไรจากข้างนอก ทุกอย่างจากไฟล์ถูก escape |
| โหมดเบราว์เซอร์ | core · `createBrowserGuard` | ใช้ได้แค่ `redact` `mask` `flag` `block` · policy ที่ใช้ `hash` หรือ `tokenise` ถูกปฏิเสธตั้งแต่สร้าง เพราะใครก็อ่าน key หรือ token ในเบราว์เซอร์ได้ · **ทำไม่ได้:** กันผู้ใช้ที่ตั้งใจหลบ server จึงต้องมี guard ของตัวเองเสมอ |
| ปิดข้อมูลแบบ stream | core · `createStreamGuard` · `protectStream` | กักท้าย stream ไว้จนตัวตรวจเห็นบริบท และผลแบบ stream เท่ากับผลทั้งข้อความทุกจุดที่ตัด (seeded test) · **ทำไม่ได้:** ไม่มี latency เลย หรือดึงข้อความที่ส่งไปก่อน `block` ทำงานกลับมา |

## โครงสร้าง repository

```
packages/core/            @mintelligence/eve-pdpa-core   ไม่มี dependency · ใช้ได้ทุก runtime · งบขนาด 300 KB
packages/cli/             @mintelligence/eve-pdpa-cli    Node เท่านั้น
packages/eve/             @mintelligence/eve-pdpa    ตัวห่อ eve: channel · tool · model · ขาออก · hook
packages/http/            @mintelligence/eve-pdpa-http   gateway · ยังไม่อยู่บน npm · deploy ด้วยปุ่ม Deploy to Vercel
packages/middleware/      @mintelligence/eve-pdpa-middleware   Express · Hono · Next.js · ยังไม่อยู่บน npm
packages/mcp/             @mintelligence/eve-pdpa-mcp    MCP server · pdpa_scan · pdpa_redact · stdio · ยังไม่อยู่บน npm
examples/demo/            หน้า live demo · Next.js + Mintel UI · มี eve agent ใน agent/ · อยู่บน Vercel
examples/pdpa-agent/      eve agent ตัวอย่างที่ติดตั้งแพ็กเกจจาก npm · มีปุ่ม Deploy to Vercel
examples/pdpa-policy.json ไฟล์ policy ตัวอย่าง
tools/bench/              ข้อความตัวอย่างและชุดวัดความแม่นยำ · ข้อมูลที่สร้างไม่อยู่ใน git
tools/consumers/          โปรเจกต์ทดสอบการ import 4 แบบ
tools/fixtures/           ทะเบียนไฟล์ทดสอบที่เป็นข้อมูลสังเคราะห์ (ATTESTATION.md) มี gate ตรวจ
tools/scripts/            ตัวตรวจข้อบังคับของ core · smoke test บน 5 runtime
data/                     LICENCES.md: ที่มาและสัญญาอนุญาตของพจนานุกรมแต่ละชุด
```

## การพัฒนา

ต้องใช้ Node 22.19+ หรือ 24.5+ และ pnpm ผ่าน corepack

| คำสั่ง | |
|---|---|
| `corepack pnpm install` | ติดตั้ง dependency ของ repo |
| `corepack pnpm exec playwright install chromium` | ครั้งเดียว · ใช้ใน smoke test ของ browser |
| `corepack pnpm verify` | lint · build · typecheck · test · gates · size · smoke 5 runtime · ตัวอย่างใน README |
| `corepack pnpm demo` | เปิดหน้า live demo ที่ http://localhost:3000 พร้อม agent (ตั้ง `AI_GATEWAY_API_KEY` ถ้าจะใช้ขั้นคุยกับ agent) |
| `node tools/bench/generate.mjs --holdout` | สร้างชุด holdout (ชุดที่ไม่ได้ใช้ปรับตัวตรวจ) · ต้อง `pnpm build` ก่อน |
| `node tools/bench/evaluate.mjs --holdout --context` | วัดความแม่นยำ · เขียนรายงานที่ `tools/bench/out/` |

## ร่วมพัฒนา

ยินดีรับ issue และ pull request ก่อนส่ง PR ให้รัน `corepack pnpm verify` ให้ผ่าน **ห้าม commit ข้อมูลส่วนบุคคลจริง** ทั้งในเทสต์ fixture issue และ commit message ดูกฎทั้งหมดใน [CONTRIBUTING.md](CONTRIBUTING.md) และ [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) · แจ้งช่องโหว่แบบส่วนตัวตาม [SECURITY.md](SECURITY.md)

## ขอบคุณ

หน้า demo สร้างด้วย [Mintel UI](https://github.com/mintelligence-dev/mintel-magicui) design system แบบ open source ของ M Intelligence

## สัญญาอนุญาต

[MIT](LICENSE) · Copyright (c) 2026 M Intelligence
นำไปใช้ แก้ไข และใช้เชิงพาณิชย์ได้ ต้องคงข้อความลิขสิทธิ์และสัญญาอนุญาตไว้ ซอฟต์แวร์นี้ให้ "ตามสภาพ" ไม่มีการรับประกันใดๆ
เวอร์ชันที่ออกภายใต้ Apache-2.0 ไปแล้ว (core 0.1.0 · cli 0.1.0 · eve 0.1.0 และ 0.1.1) ยังเป็น Apache-2.0 ตามที่ออก
