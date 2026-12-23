# @mintelligence/eve-pdpa-core

> Detect and protect Thai personal data in text before it reaches an AI model, a tool, a log or a human reviewer.

[![npm](https://img.shields.io/npm/v/@mintelligence/eve-pdpa-core)](https://www.npmjs.com/package/@mintelligence/eve-pdpa-core)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/mintelligence-dev/eve-pdpa-extension/blob/main/LICENSE)
[![Node](https://img.shields.io/badge/Node-18.18%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![Dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#what-it-does)

> **This is a technical tool, not a certification of compliance with Thailand's Personal Data Protection Act (PDPA).**
> Using this library does not by itself make your system compliant.

[ภาษาไทย](./README.th.md)

---

## What it does

1. **Detects:** Thai national ID · phone number · email
   · license plate (with a cue word)
   · bank account
   · date of birth (with a cue word)
   · credit card · LINE user ID
   · passport number (with a cue word)
   · PromptPay ID · address · person name
   — in Thai or Arabic digits.
   Health data, religion, ethnicity, disability and criminal records (PDPA section 26) too, from word lists read by default. See [Health data](#health-data-pdpa-section-26), [Religion](#religion-pdpa-section-26), [Ethnicity](#ethnicity-pdpa-section-26), [Disability](#disability-pdpa-section-26) and [Criminal record](#criminal-record-pdpa-section-26).
2. **Protects each one the way your policy says**, in 6 ways chosen per type. See [The 6 actions](#the-6-actions).
3. **Audits every scan**, and an audit event **never contains the real value**. See [Audit](#audit).
4. **Runs anywhere:** zero dependencies · ~200 KB minified (~63 KB gzip) · Node 18.18+ · Deno · Bun · Cloudflare Workers · browsers.

## Safeguards

| Rule | How it is enforced |
|---|---|
| No real values in audit | An event records the type, position, confidence and action, never the matched text. `sessionId` and `ref` are stored as you pass them, so do not use a phone number or LINE userId for them. |
| Real values only for an allowed purpose | `resolve` exchanges a token only for a purpose in the policy's `allowedPurposes`. Every attempt, allowed or refused, is audited, and tokens expire after `ttlSec` (at most 3600 s). |
| Tokens cannot be guessed | Token ids come from a secure random source. There is no `Math.random()` fallback: with no secure source, the guard throws `ERR_PDPA_NO_CSPRNG`. |
| `hash` needs a real key | A missing `hmacKey`, or one under 32 bytes, throws `ERR_PDPA_HMAC_KEY` when the guard is created. |
| Blocked text does not leak | `block` always returns `text: ''`, so forgetting to check `outcome` still sends nothing. |
| No network, no Node built-ins | CI fails the build if core gains a dependency, imports a `node:` module, or needs any permission under Deno. |

## Install

```bash
npm install @mintelligence/eve-pdpa-core
```

## Quick start

You need two things first:
1. A policy file · copy the example from [Policy](#policy) into `pdpa-policy.json`
2. A key for the `hash` action (the example policy hashes emails) · generate one with `openssl rand -hex 32` and store it as `PDPA_HMAC_KEY` · if the policy uses `hash` and there is no key, `createGuard` throws `ERR_PDPA_HMAC_KEY`

```ts
import { readFileSync } from 'node:fs'
import { createGuard, parsePolicy } from '@mintelligence/eve-pdpa-core'

// Create once at server start · run on the server only
const guard = createGuard({
  policy: parsePolicy(readFileSync('pdpa-policy.json', 'utf8')),
  hmacKey: process.env.PDPA_HMAC_KEY,
  onAudit: (event) => console.log(JSON.stringify(event)),   // in production, write to your audit store
})

// 1. Customer message → before it goes to the AI
const inbound = await guard.process('เบอร์ ๐๙๑-๘๘๘-๗๗๗๗ ค่ะ', {
  sessionId: 'conv_8f2a',   // chat id · required if the policy uses tokenise
  ref: 'msg_10293',         // the message id in your system · lets you trace an audit event back
})
inbound.text   // 'เบอร์ [tok:rfdbkfrtnsmbvpsh] ค่ะ'   ← all the AI sees · a random token · the same number in the same chat gets the same token again

// 2. The AI calls a send-OTP tool with the token it saw · the tool exchanges it for the real value
//    In production the token comes from the AI's tool call · here it is taken from step 1 so the example runs
const token = `[tok:${inbound.findings[0]?.tokenId}]`
const r = await guard.resolve(token, { purpose: 'otp_send', sessionId: 'conv_8f2a' })
r.ok && r.value   // '0918887777'
r.ok && r.typed   // '๐๙๑-๘๘๘-๗๗๗๗'   ← as the customer typed it

// 3. The AI's reply → before it reaches the customer
const out = await guard.process(`ส่ง OTP ไปที่ ${token} แล้วค่ะ`, {
  sessionId: 'conv_8f2a',
  boundary: 'outbound',
})
out.text   // 'ส่ง OTP ไปที่ xxx-xxx-๗๗๗๗ แล้วค่ะ'   ← the customer never sees the token
```

- `process` returns a Promise · with a sync token store (the default) you can use `processSync`
- `resolve` gives `value` and `typed` · `value` is the form a tool uses for a number, an email, a plate or a date (`0918887777`, `somchai@gmail.com`, `1992-03-14`), and the text as typed for an address, a name and the section 26 types · `typed` is always the text as the customer typed it · print a parcel label from either: an address keeps its spaces in both
- Returned text **keeps the customer's own formatting**: Thai digits stay Thai digits, and characters that are not personal data are left untouched
- A token lasts `ttlSec` (300 s by default, at most 3600) · after that `resolve` returns `{ ok: false, reason: 'expired' }` and an outbound reply shows `[ข้อมูลที่ปิดไว้]` · have the tool tell the AI to ask the customer for the value again, and set `ttlSec` to fit how long your flow takes
- **Tell the AI to pass the token on as it sees it** · in the system prompt, e.g. "customer details appear as `[tok:…]` · pass them to tools exactly as written, never guess the real value", and in the tool's parameter description · the AI never needs the real value, and never gets it: the tool resolves, then answers "sent", not the number
- `resolve` takes the token however the model copied it — with the brackets, without them or with one missing, with spaces inside them, wrapped in quotes, or the bare id · one token on its own, never a sentence containing one
- **OTP:** to verify who someone is, send to the number on record, not one typed in the chat · `tokenise` fits a tool that needs a value from the chat — sending a code to a new number, looking a customer up by phone, updating a CRM · the tool must limit how often it sends, since nothing here stops a chat asking for code after code

### `context` — when the customer replies with just a number

Bank account numbers have no check digit, so the detector needs a cue such as "เลขบัญชี" (account number) to catch one. If the shop asked and the customer replied with only the number, pass the shop's last message as `context`:

```ts
await guard.process('123-4-56789-0', { sessionId: 'conv_8f2a' })
// text: '123-4-56789-0'   ← no cue, so not caught

await guard.process('123-4-56789-0', { sessionId: 'conv_8f2a', context: 'รบกวนขอเลขบัญชีด้วยค่ะ' })
// text: 'xxx-x-xx789-0'
```

`context` is only read for cues. It is not scanned for personal data, not rewritten, and not written to audit.

### `boundary` — where the text sits in your system

| Value | Use for |
|---|---|
| `inbound` (default) | Messages from the customer |
| `prompt` | The assembled prompt before it goes to the model |
| `tool_input` · `tool_output` | What goes into a tool and what comes back |
| `outbound` | The reply on its way to the customer · **tokens are turned into their protected display** · a token from another chat, or one the guard does not hold (expired · deleted · invented in the same shape), becomes `[ข้อมูลที่ปิดไว้]` · a bracketed token that does not match the format, such as `[tok:abc]` (a letter dropped or added), becomes `[ข้อมูลที่ปิดไว้]` too · a real token is rewritten wherever it appears, with its brackets dropped, with spaces inside them, or in capitals (`[TOK:…]`) · `resolve` reads capitals the same way |

---

## Policy

A JSON file that says what to do with each type of data:

```json
{
  "$schema": "./node_modules/@mintelligence/eve-pdpa-core/schema/policy.schema.json",
  "entitySet": "0.1",
  "onUnmapped": "redact",
  "placeholderLanguage": "th",
  "entities": {
    "PHONE": { "action": "tokenise", "allowedPurposes": ["otp_send"], "ttlSec": 300, "display": "mask" },
    "TH_NATIONAL_ID": { "action": "redact" },
    "BANK_ACCOUNT": { "action": "mask", "keep": "last4" },
    "EMAIL": { "action": "hash" },
    "CREDIT_CARD": { "action": "block", "minConfidence": 0.6 },
    "LINE_USER_ID": { "action": "redact" }
  },
  "allowlist": {
    "exact": ["support@myshop.co.th", "02-123-4567"],
    "pattern": [".*@myshop\\.co\\.th"]
  }
}
```

- `$schema` gives you completion and warnings in VS Code and other editors
- `parsePolicy` checks every field on load · **a misspelled field is an error**, never silently skipped
- Check a file before using it with `npx @mintelligence/eve-pdpa-cli policy validate pdpa-policy.json`
- Or write the policy in code with `definePolicy({ ... })`

| Field | Meaning |
|---|---|
| `entitySet` | The set of data types this policy was written against (`"0.1"`) · required |
| `entities.<TYPE>.action` | What to do with that type · see the next section |
| `minConfidence` | Findings the detector is less sure of than this are left alone · default `0.95` |
| `negated` · `hypothetical` | `HEALTH` `RELIGION` `ETHNICITY` `DISABILITY` `CRIMINAL_RECORD` only · what to do when the sentence denies ("ผมไม่ได้เป็นเบาหวาน") or supposes ("ถ้าเป็นเบาหวาน…") it · `redact` · `flag` · `ignore` · unset: left alone and counted in `belowThreshold`, as before · see [Denied and supposed](#denied-and-supposed) |
| `onUnmapped` | Types not listed in `entities` · `redact` (default) · `flag` · `ignore` · data types added in a future version stay protected until you write a rule for them |
| `allowlist` | Values let through, such as the shop's own phone and email · `exact` ignores formatting (`02-123-4567` = `021234567` = `๐๒๑๒๓๔๕๖๗`) · `pattern` must match the whole value |
| `placeholderLanguage` | `th` → `[เบอร์โทร]` · `en` → `[phone]` |

## The 6 actions

Result for the text `เบอร์ 091-888-7777 ค่ะ`:

| Action | Result | Use when |
|---|---|---|
| `redact` | `เบอร์ [เบอร์โทร] ค่ะ` | The AI does not need the value |
| `mask` | `เบอร์ xxx-xxx-xxxx ค่ะ` | It should see that there is a number, but not the digits · spaces, dashes and brackets stay; an email or LINE id has none, so all of it is hidden, `@` and dots included |
| `mask` + `keep: "last4"` | `เบอร์ xxx-xxx-7777 ค่ะ` | The customer needs to confirm which number it is |
| `mask` + `keep: "first2last4"` | `เบอร์ 09x-xxx-7777 ค่ะ` | As above, and the AI should see it is a mobile · six of ten digits are shown, so the rest is far easier to guess |
| `tokenise` | `เบอร์ [tok:ppfcrdqbdkttndvp] ค่ะ` | A tool needs the real value later · exchangeable only for `allowedPurposes` · expires after `ttlSec` (max 3600) |
| `hash` | `เบอร์ [PHONE:nmdfpsvvprsnpfgc] ค่ะ` | You need to recognise the same person without knowing the value, e.g. counting repeat customers · the same value always gives the same result · needs `hmacKey` |
| `flag` | `เบอร์ 091-888-7777 ค่ะ` | **The value reaches the AI as typed** · only recorded in audit |
| `block` | Empty text · `outcome: 'blocked'` · `blockedBy: ['PHONE']` | Data that must never be passed on, such as credit cards |

A blocked message always returns `text: ''`, so forgetting to check `outcome` does not leak it. Use `blockedBy` to choose what to tell the customer.

## Health data (PDPA section 26)

On by default: the guard reads it with its word list (~30 KB of core). Pass `dictionaries: []` to turn it off, or your own list to replace it (`HEALTH_LEXICON` is exported from `@mintelligence/eve-pdpa-core/data` to build on). A guard given its own `detectors` reads no word list unless `dictionaries` is passed too:

```ts
import { createGuard, definePolicy } from '@mintelligence/eve-pdpa-core'

const guard = createGuard({
  policy: definePolicy({ entitySet: '0.1', entities: { HEALTH: { action: 'redact' } } }),
  onAudit: (event) => console.log(JSON.stringify(event)),
})

const { text } = guard.processSync('แม่ผมเป็นเบาหวานค่ะ', { boundary: 'inbound' })
// text: 'แม่ผมเป็น[ข้อมูลสุขภาพ]ค่ะ'
```

- **A word is not enough:** `HEALTH` is found when the sentence says a particular person has a condition — the writer ("ผมเป็นเบาหวาน", or no pronoun at all), a relative, a customer, someone named with a title, "my husband is on dialysis". "คลินิกเบาหวานเปิดกี่โมง", "สนใจประกันมะเร็ง", "คนที่เป็นเบาหวานควรกินอะไร", news, adverts and animals are not
- **What counts:** long-term and serious illness, mental health, infections such as HIV, pregnancy, a blood group, treatments that give the condition away (chemotherapy, dialysis, insulin), in Thai, English and lay terms ("น้ำตาลขึ้น") · a disease not on the list is read after "เป็นโรค…" · the value of a health field in JSON, a form, a table, a log line or YAML (`diagnosis`, `allergy`, `โรคประจำตัว`, `medical`, `dx=`) is health whatever it says; a food-allergy or symptom field is reported at 0.85 · in a record with a name, guest, room or customer field, a field holding only a condition is that person's · the words that narrow a condition are hidden with it ("เบาหวานชนิดที่ 1", "มะเร็งปอดระยะ 4", "type 1 diabetes", "ยาลดความดัน")
- **Under the default 0.95, reported but not hidden:** a denied or supposed condition ("ผมไม่ได้เป็นเบาหวาน", "ถ้าเป็นเบาหวาน…", 0.6; see [Denied and supposed](#denied-and-supposed)) · a question ("คุณเป็นเบาหวานไหม") · everyday illness, sick leave, being admitted and allergies (0.85) · set `minConfidence` on `HEALTH` to hide more
- **Every action works.** Before you choose one:
  - `mask` and tokenise with `display: 'mask'` show the last four characters of the word (`xxxหวาน`), which can give the condition away · use `redact`, or `display: 'redact'`
  - `hash` and token reuse read every name of one condition as one value ("DM", "น้ำตาลขึ้น" and "เบาหวาน" hash alike), so anyone holding `hmacKey` can hash the few hundred words on the list and read every hash back
  - the allowlist never applies to `HEALTH`: an entry has no type, and one allowed word would let every customer with that condition through
- **Replies going out are read more strictly:** a treatment opening an outbound sentence ("ฉายแสงใช้เวลา 5 สัปดาห์") is not taken as the writer's own, so it stays at 0.75 unless a person is named ("คุณแม่ฟอกไตรอบหน้า…") · "ใช่ไหม" right after the term asks there ("คุณลูกค้าเป็นเบาหวานใช่ไหมคะ", 0.5: the shop checking), unless the reply says it is confirming ("ขอยืนยัน…") · from the customer it confirms and is hidden (all section 26 types)
- **A policy that does not name `HEALTH` follows `onUnmapped`**, which is `redact` by default · an app that upgrades without a `HEALTH` rule starts hiding health words · set `HEALTH: { action: 'flag' }` to see first, or `dictionaries: []` to keep it off · `engine.entitiesSupported` in the `policy.loaded` audit event says whether it is read
- `start` and `end` in findings and audit events give the word's length, and the list is short · keep audit logs that hold `HEALTH` findings as private as the messages
- Works with `createBrowserGuard` and `createStreamGuard` the same way

## Religion (PDPA section 26)

Read the same way as health data, from its own word list (`RELIGION_LEXICON`, also on by default; `dictionaries: []` turns off both). Its label is `[ศาสนา]` / `[religion]`:

```ts
guard.processSync('ผมนับถือศาสนาพุทธครับ', { boundary: 'inbound' }).text
// 'ผมนับถือ[ศาสนา]ครับ'
```

- **A word is not enough:** `RELIGION` is found when the sentence says a particular person holds a religion or belief ("แม่เป็นมุสลิม", "ภรรยาผมเป็นคาทอลิก", "my wife is Catholic"), is clergy or ordained ("พ่อเป็นอิหม่าม", "ลูกชายบวชเป็นพระอยู่"), or answers "นับถือศาสนาอะไรคะ" · halal food, temples, mosques and churches, festivals (วันพระ, คริสต์มาส, รอมฎอน), schools and banks named for a religion, and teaching or news ("ศาสนาพุทธสอนว่า…") are not
- **Holding no religion counts** ("ผมไม่มีศาสนา", "atheist"): section 26 covers belief, not only religion · "ผมไม่ใช่มุสลิม" is a denial, reported at 0.6
- **Under the default 0.95, reported but not hidden:** practice that only hints at a religion ("ผมละหมาดวันละ 5 เวลา", "ถือศีลอด", 0.85) · a denied or supposed one (0.6)
- **A religion field in JSON or a form** (`religion`, `ศาสนา`) is religion whatever it says, "ไม่มี" included · "-" and "ไม่ระบุ" are reported at 0.6
- **Not read:** food choices that hint at a religion ("งดหมู", "ไม่ทานเนื้อวัว"), names that hint at one, and "we" or "เรา" as the person
- **A policy that does not name `RELIGION` follows `onUnmapped`** (`redact` by default), as with `HEALTH` · the allowlist never applies to it

## Ethnicity (PDPA section 26)

Race and ethnic origin ("เชื้อชาติ เผ่าพันธุ์"), read the same way from a third word list (`ETHNICITY_LEXICON`, also on by default; `dictionaries: []` turns off all three). Its label is `[เชื้อชาติ]` / `[ethnicity]`:

```ts
guard.processSync('แม่ผมเป็นชาวม้งครับ', { boundary: 'inbound' }).text
// 'แม่ผมเป็น[เชื้อชาติ]ครับ'
```

- **Nationality is not ethnicity, and is not section 26 data:** a country's name on its own is never read · "ลูกค้าคนจีนจองทัวร์" and a `สัญชาติ` / `nationality` field are left alone · "ผมเป็นคนลาว" is not read either, since the words do not say which is meant
- **What counts:** a person who belongs to a people that is no country's name ("แม่เป็นชาวม้ง", "พนักงานเป็นชาวกะเหรี่ยง", "สามีเป็นมลายู", "ภรรยาเป็นคนผิวดำ", "my husband is Black", "the patient is Hispanic") · descent said outright ("คนไทยเชื้อสายจีน", "ลูกครึ่งไทย-ญี่ปุ่น", "of Chinese descent", "half Thai") · the value of a race or ethnicity field (`เชื้อชาติ: ไทย`, `"race": "Asian"`, `ethnicity=Hmong`) · the answer to "เชื้อชาติอะไรคะ" or "มีเชื้อสายอะไรครับ" ("จีนครับ")
- **Not:** goods, places, languages, food and festivals named for a people ("ผ้าปักม้ง", "หมู่บ้านกะเหรี่ยงคอยาว", "ภาษามอญ", "Asian food") · news and history ("ชาวมอแกนกว่า 200 คน…") · slurs, which say what the speaker thinks · names and looks that hint at an origin
- **Under the default 0.95, reported but not hidden:** a denied or supposed one ("ผมไม่ใช่คนม้ง", "ถ้าเป็นชาวเขา…", 0.6) · a question ("คุณเป็นคนม้งไหมคะ", 0.5)
- **A form line with several fields** ("เชื้อชาติ: ไทย สัญชาติ: ไทย ศาสนา: พุทธ") is read field by field: the ethnicity and the religion are hidden, the nationality is not
- **A policy that does not name `ETHNICITY` follows `onUnmapped`** (`redact` by default), as with `HEALTH` · the allowlist never applies to it

## Disability (PDPA section 26)

Read the same way from a fourth word list (`DISABILITY_LEXICON`, also on by default; `dictionaries: []` turns off all five). Its label is `[ความพิการ]` / `[disability]`:

```ts
guard.processSync('ลูกสาวตาบอดค่ะ', { boundary: 'inbound' }).text
// 'ลูกสาว[ความพิการ]ค่ะ'
```

- **What counts:** the seven kinds of disability in Thai law, said of a particular person: seeing ("ลูกสาวตาบอด", "my dad is blind"), hearing or speaking ("พี่สาวหูหนวก", "แม่หูตึง"), moving ("พ่อเป็นอัมพาตครึ่งล่าง", "พิการ"), mind, intellect ("ดาวน์ซินโดรม"), learning ("ดิสเล็กเซีย") and autism ("ลูกเป็นออทิสติก", "my son is autistic") · a disability card or benefit ("ผมมีบัตรคนพิการ"), a prosthesis, a white cane or sign language · the value of a disability field (`ความพิการ: ทางการเคลื่อนไหว`, `"disability": "hearing"`)
- **Said as what a person cannot do:** "แม่เดินไม่ได้", "พ่อมองไม่เห็นแล้ว", "ลูกพูดไม่ได้", "my dad can't hear" · the "ไม่" is part of the disability, not a denial · read when it is tied to a person and nothing says it is for now: "วันนี้เดินไม่ได้ไกลเพราะฝนตก" and "I can't hear you" are not
- **The line with health data:** a condition that causes a disability is `HEALTH` (a stroke, glaucoma, depression, ADHD); the disability itself is `DISABILITY`. Before this list, disability words were read as `HEALTH`: **a policy that sets an action for `HEALTH` no longer covers them**, so name `DISABILITY` too
- **Under the default 0.95, reported but not hidden:** using a wheelchair, a cane, crutches or a hearing aid ("แม่นั่งวีลแชร์", 0.85), which may be for a while · a denied or supposed one ("ผมไม่ได้พิการ", "ถ้าเป็นคนพิการ…", 0.6) · "ไม่มี" in a disability field (0.6)
- **Not:** ramps, toilets, parking, schools and charities for disabled people ("ทางลาดสำหรับคนพิการ") · idioms ("ใบ้หวย", "ตาบอดคลำช้าง", "อึ้งเป็นใบ้", "turn a blind eye", "blind spot") · colour blindness · news and statistics · animals · slurs
- **A policy that does not name `DISABILITY` follows `onUnmapped`** (`redact` by default), as with `HEALTH` · the allowlist never applies to it

## Criminal record (PDPA section 26)

Read the same way from a fifth word list (`CRIMINAL_RECORD_LEXICON`, also on by default; `dictionaries: []` turns off all five). Its label is `[ประวัติอาชญากรรม]` / `[criminal-record]`:

```ts
guard.processSync('ผมเคยติดคุกคดียาเสพติดครับ', { boundary: 'inbound' }).text
// 'ผม[ประวัติอาชญากรรม]ครับ'
```

- **What counts:** said of a particular person, a sentence served or being served ("เคยติดคุก", "พ้นโทษแล้ว", "served time"), a court's ruling ("รอลงอาญา", "ศาลพิพากษาให้จำคุก 6 เดือน", "on parole"), and an arrest, charge or criminal case not yet ended ("โดนจับข้อหาลักทรัพย์", "ถูกฝากขัง", "อัยการสั่งฟ้อง", "ประกันตัว", "charged with") · the offence and the term are hidden with it ("ติดคุกคดียาเสพติด", "จำคุก 1 ปี 6 เดือน") · a criminal-record field, a ticked box ("☑ เคยต้องโทษ") and a police-clearance result that found one ("ผลตรวจ: พบประวัติ")
- **Under the default 0.95, reported but not hidden:** a case that may be civil ("มีคดีติดตัว", 0.85) · a denied or supposed one ("ไม่เคยติดคุก", "ผลตรวจ: ไม่พบประวัติ", "ถ้าเคยติดคุกกู้ได้ไหม", 0.6)
- **Not:** traffic tickets and fines · civil suits, debt and divorce · victims, complainants and witnesses ("ผมโดนโกง แจ้งความแล้ว") · idioms ("ติดคุกโซเชียล", "ชีวิตเหมือนติดคุก", "ข้อหาหน้าตาดี") · police, guards and lawyers · news, series and games · a company's policy about people with a record that names no one · drug addiction or rehab alone, which is `HEALTH`
- **A policy that does not name `CRIMINAL_RECORD` follows `onUnmapped`** (`redact` by default), as with `HEALTH` · the allowlist never applies to it

## Denied and supposed

A sentence can name a condition, a religion, a people, a disability or a record only to deny it ("ผมไม่ได้เป็นเบาหวาน", "ผมไม่ใช่คนม้ง") or suppose it ("ถ้าเป็นเบาหวานกินได้ไหม"). These are read with a `qualifier`, `negated` or `hypothetical`, at 0.6: under the default threshold, so not hidden.

Only the part the denial covers is left: in "ไม่ได้เป็นเบาหวาน แต่เป็นความดัน" the second condition is hidden; "ถ้าเป็นมะเร็งก็รักษาได้ ผมเป็นเบาหวานครับ" hides เบาหวาน; a double denial ("ไม่ใช่ว่าไม่เป็นเบาหวาน") is no denial.

Choose what happens to them per type:

```ts
HEALTH: { action: 'redact', negated: 'flag', hypothetical: 'ignore' }
```

| Text | Result |
|---|---|
| แม่เป็นเบาหวาน | `แม่เป็น[ข้อมูลสุขภาพ]` |
| ผมไม่ได้เป็นเบาหวาน | left as is · a finding with `action: "flag"` and `qualifier: "negated"` |
| ถ้าผมเป็นเบาหวานต้องทำยังไง | left as is · no finding, not counted |

- `redact` hides it as well · for a hospital or insurer that treats "not HIV positive" as a test result
- `flag` lets it through and records it, so the audit says why a word was left
- `ignore` drops it, and it is not counted in `belowThreshold`
- Unset, nothing changes from before: not acted on, counted in `belowThreshold`
- Applies to a reading sure of the words and held back only by the denial (0.6) · a weaker one, such as a supposition that is also a question ("ถ้าเป็นเบาหวานกินได้ไหม", 0.5), still goes to `minConfidence`
- Not `tokenise`, `hash`, `mask` or `block`: a token for "เบาหวาน" in a denial hands nothing useful back, and stopping a message because the customer said they are not ill goes too far · `definePolicy` refuses them, and refuses `negated` / `hypothetical` on any other type
- A form value that says none (`โรคประจำตัว: ไม่มี`) is a denial too

Measured on sets written by a tester who never saw the source: in 126 sealed cases, 1 affirmed mention was read as denied or supposed and so not hidden (9 before this reading was fixed) · of 102 sealed denials and suppositions, `HEALTH` read 90.3%, `RELIGION`, `ETHNICITY` and `DISABILITY` 100%.

## Audit

Every time the guard runs, it calls `onAudit` with one event:

| type | When |
|---|---|
| `policy.loaded` | Once, when the guard is created · the full rules that `policy.hash` refers to · allowlist values and patterns are stored as SHA-256 |
| `scan` | Every `process` / `processSync` call · what was found, where, and what was done |
| `token.resolve` | Every attempt to exchange a token, allowed or refused · the purpose asked for · who asked |

```json
{
  "schemaVersion": "2.2",
  "type": "scan",
  "timestamp": "2026-11-20T04:20:10.339Z",
  "sessionId": "conv_8f2a",
  "ref": "msg_10293",
  "boundary": "inbound",
  "policy": { "hash": "fnv1a64:ee142dc8b1111706", "entitySet": "0.1" },
  "findings": [
    { "entity": "PHONE", "start": 6, "end": 18, "confidence": 0.99, "detector": "phone",
      "action": "tokenise", "result": "applied", "tokenId": "rfdbkfrtnsmbvpsh", "ttlSec": 300, "allowedPurposes": ["otp_send"] }
  ],
  "outcome": "processed"
}
```
(Some fields left out for brevity · the full shape is in `@mintelligence/eve-pdpa-core/schema/audit-event.schema.json`, which you can use to validate events in your log pipeline)

- `action` is what the policy asked for · `result` is what happened: `applied` · `allowlisted` (let through, text as typed) · `failed` (could not be carried out, so the message was blocked) · `widened` (hidden together with an overlapping value; `tokenise` became `redact`)
- `qualifier` (`HEALTH` `RELIGION` `ETHNICITY` `DISABILITY` `CRIMINAL_RECORD` findings): `negated` or `hypothetical`, when the sentence denies or supposes it · a label, never words from the message
- `belowThreshold` (scan, when there were some): how many readings of each type were too weak to act on, e.g. `{ "PASSPORT": 2 }` — counts only, for deciding whether to lower `minConfidence`
- `blockedBy` (blocked scans): the types that stopped the message · `errorCode` (error scans): the `PdpaError` code or `unexpected`, never the message

- Write events as NDJSON (one event per line) as they are
- `onAudit` is sync · if your destination is async, buffer first · if `onAudit` throws, the message still goes through, but it is counted in `guard.stats.auditSinkErrors` and passed to `onError(error, { source: 'audit_sink' })`
- Without `onAudit`, events are discarded with a one-time warning · to discard them on purpose, pass `onAudit: () => {}`

> **Keep audit logs apart from message logs** — events hold no real values, but `start`/`end` plus the original
> message give the value straight back. If both live in the same place, anyone who can open it can put them together.

> **`sessionId` and `ref` are written to audit exactly as you pass them** — if you use a LINE userId or a phone number
> as `sessionId`, your audit log holds personal data and must be stored and retained as personal data · to avoid that,
> use an id your system generates, such as `conv_8f2a`

## Running more than one process

By default, tokens live in the memory of a single process. If you run several processes or pods, they need a shared store. Example with Redis ([node-redis](https://github.com/redis/node-redis) v6):

```ts
import { createGuard, type TokenStore } from '@mintelligence/eve-pdpa-core'
import { createClient } from 'redis'

const redis = await createClient({ url: process.env.REDIS_URL }).connect()

const tokenStore: TokenStore = {
  sync: false,
  async set(id, rec) {
    const session = `pdpa:session:${rec.sessionId}`
    await redis.set(`pdpa:tok:${id}`, JSON.stringify(rec), { PXAT: rec.expiresAt })
    await redis.sAdd(session, id)
    // The chat's token list must live as long as its longest-lived token, or endSession misses some
    // GT only ever extends the expiry, never shortens it · NX sets it the first time · needs Redis 7+
    if (!(await redis.pExpireAt(session, rec.expiresAt, 'GT'))) await redis.pExpireAt(session, rec.expiresAt, 'NX')
  },
  async get(id) {
    const raw = await redis.get(`pdpa:tok:${id}`)
    return raw === null ? undefined : JSON.parse(raw)
  },
  async delete(id) {
    await redis.del(`pdpa:tok:${id}`)
  },
  async clearSession(sessionId) {
    const ids = await redis.sMembers(`pdpa:session:${sessionId}`)
    await redis.del([...ids.map((id) => `pdpa:tok:${id}`), `pdpa:session:${sessionId}`])
  },
}

const guard = createGuard({ policy, tokenStore, onAudit })
await guard.process(text, { sessionId })   // an async store needs process, not processSync
```

- Requires Redis 7 or later (`PEXPIREAT … GT`)
- Redis holds the **real values** until they expire · keep it closed to outside access, and leave persistence off unless you need it
- Store the whole record as given (`JSON.stringify(rec)` above) · from 0.4 it carries `typed`, the value as the customer typed it · a store that drops the field still works: `resolve` then returns `value` as `typed`
- Call `guard.endSession(sessionId)` when a conversation ends, to delete that chat's tokens at once
- **If the token store is unavailable** (Redis down · the in-memory store full at 10,000 tokens), the guard never lets the real value through, and does not throw:
  - A message that needs tokenising is **blocked** · its audit finding carries `failed: 'token_store'`, which tells it apart from a block the policy asked for
  - `resolve` returns `{ ok: false, reason: 'store_unavailable' }` and is audited like any other attempt
  - A token in an outbound reply becomes `[ข้อมูลที่ปิดไว้]` · audit records it as `unavailable`
  - Each time, `onError(error, { source: 'token_store' })` is called and `guard.stats.tokenStoreErrors` goes up · **point your health check at this count** — if it rises, the store is failing and messages are being blocked

## In the browser

```ts
import { createBrowserGuard, parsePolicy } from '@mintelligence/eve-pdpa-core'

const guard = createBrowserGuard({ policy: parsePolicy(policyJson), onAudit: () => {} })
const { text } = await guard.process(input.value)   // hide it before it leaves the device
```

`createBrowserGuard` is `createGuard` for code a user's browser runs. It takes no `hmacKey`, `tokenStore` or `randomSource`, and it **refuses at construction** a policy that uses `hash` or `tokenise`, because anyone holding the page can read a key or a token. `redact`, `mask`, `flag` and `block` work as on the server.

It is a courtesy to the user and a first line before a message leaves their device. **It is not a control:** whoever holds the page can edit it or skip it, so the server must run its own guard. Detection is the same, so the same limits apply. Checked by a smoke test in Chromium on every `pnpm verify`.

## Streaming

```ts
import { createGuard, protectStream } from '@mintelligence/eve-pdpa-core'

for await (const text of protectStream(modelStream, guard, { sessionId, boundary: 'outbound' })) {
  res.write(text)
}
```

`protectStream` takes any async iterable of strings (a model's reply as it arrives) and yields protected text. `createStreamGuard(guard, options)` is the same with `push(chunk)` and `end()`, for when you hold the loop yourself.

How it works: text is held back until it is `holdBack` characters (default 128) from the end, and at a place no value spans, then guarded and sent on. What was already sent is kept, with its values blanked to the same length, so a cue word just before the cut still counts. A token cut in half by the stream is never released in halves.

| | |
|---|---|
| **Same answer** | The pieces together equal one `guard.process` on the whole text, wherever the stream is cut, for every value shorter than `holdBack`. A seeded test (`PDPA_N` sets the count) checks this at chunk sizes from 1 character up. |
| **The cost is latency** | Nothing newer than `holdBack` characters is sent until the stream ends. A smaller `holdBack` is faster, and lets a value longer than it through in pieces. It cannot be zero-latency: the detectors need to see what comes after a value. |
| **`block` cannot take back what was sent** | When a `block` rule fires mid-stream, `stream.blocked` turns true and nothing more is sent, but text already sent stays sent. If a blocked message must never leave in part, guard the finished text with `process`. |
| **One audit event per piece** | Each piece is a `guard.process` call. `input.chars` counts the context too. |
| **Not wired into eve yet** | The eve adapter does not use this, so its `reasoning.appended` and HTTP channel gaps stay as in its README. |

## Errors you should know

All are `PdpaError`; check `error.code` · error messages never contain real values

| code | When |
|---|---|
| `ERR_PDPA_INVALID_POLICY` | The policy is wrong · names the bad field |
| `ERR_PDPA_HMAC_KEY` | The policy uses `hash` but there is no `hmacKey`, or it is shorter than 32 bytes · raised by `createGuard` |
| `ERR_PDPA_NO_SESSION` | The policy uses `tokenise` but no `sessionId` was passed |
| `ERR_PDPA_INVALID_INPUT` | `boundary` is not one of the five, `ref` is not 1–256 characters, `context` is not a string, or the text itself is not a string |
| `ERR_PDPA_ASYNC_STORE` | `processSync` / `resolveSync` called with an async token store **under a policy that tokenises** · a policy without tokenise never uses the token store, so there is no error |
| `ERR_PDPA_NO_CSPRNG` | The runtime has no secure random source (Node 18) · see below |

## Before you use it

> **Run the guard on the server only** — anyone can read an `hmacKey` or a token that is in the browser,
> and users can edit browser code to skip the checks.

> **A hashed value is still personal data while the key exists** — there are about 10⁸ Thai mobile numbers;
> whoever gets the `hmacKey` can hash every one of them in minutes · `hash` is pseudonymisation, not
> anonymisation · the key must be random and at least 32 bytes (`openssl rand -hex 32`) · after a key change,
> old and new hashes no longer match.

> **A purpose is not a password** — code that holds the guard can name any purpose · it prevents accidental misuse
> and puts every request on record in audit · it does not stop an insider who means to cheat.

> **On Node 18, pass `randomSource` yourself if you use `tokenise`** — Node 18 has no `globalThis.crypto`
> · pass `randomSource: (n) => randomFillSync(new Uint8Array(n))` (`import { randomFillSync } from 'node:crypto'`)
> · it must be a secure random source, never `Math.random()` · Node 20+ needs nothing.

## Known limitations

- Names and addresses are found only when something points to them: a name needs a title (นาย, นางสาว, a rank, Mr, Dr …; after คุณ, one word alone, "คุณสมชาย", is reported under the default 0.95 and not hidden, since "คุณลูกค้า" and "คุณส่งมา" read the same way; a surname, "คุณสมชาย ใจดี", or a greeting or thanks right before it, "สวัสดีค่ะคุณสมชาย", makes it hidden), an introduction ("ผมชื่อ", "my name is"), a form label ("ชื่อ-นามสกุล"; "ชื่อจริง … นามสกุล …" hides both words; "ชื่อเล่น" hides the one word after it; or a JSON key such as `"name"`, `"fullName"`, `"customer_name"`, `"ชื่อ"`), or to be the answer to a question that asked for one (the whole reply, up to three words, polite endings left out; a reply that opens like a sentence, "ได้ค่ะ", "ส่งให้แม่ค่ะ", or asks something, is not a name) · an address, in Thai or in English (Soi, Road, Moo, Subdistrict, District, Bangkok …), must hold three kinds of part (house number, soi, tambon, amphoe, province, postcode; the number of a soi, "ซอย 21", is part of the soi, not a house number), or two with a word such as "ที่อยู่" or "address" · a bare name in the middle of a sentence, a nickname with no "ชื่อเล่น" before it, and a place named with no labels are not found (that needs NER) · audit events carry `engine.entitiesSupported`, listing what was checked, so a report with no names in it does not mean there were none
- **Bank accounts need a cue** such as "เลขบัญชี" (account number) or "โอนเข้า" (transfer to), or pass `context` · a bare 10-digit number cannot be told apart from an order number
- **A license plate needs a cue** such as "ทะเบียน" (anywhere earlier in the message, or in the other side's last message passed as `context`) to be hidden at the default 0.95 · `กข 1234` on its own is a consonant and a number, which is ordinary Thai ("ขอ 2 ชุด", "จอง 2 เชียงใหม่") · each plate is scored from what stands round it: a province after it, a series digit (`1กข`) and four digits count for it; a count word (`2 ชุด`), an amount (`บาท`), a room or table in front, or an everyday word as the letters (`ขอ` `รวม` `จอง`) count against · set `minConfidence: 0.7` on `LICENSE_PLATE` to also hide a plate found by its province and digits alone — at that setting a look-alike (a tracking code, a locker, a room) is now and then hidden too, so trade it against what a missed plate costs you · the province printed under the number is hidden with it when it follows, except เลย, which is also "at all" · `ทะเบียนบ้าน` and other registrations are not read as a cue · a misspelt cue (`ทะเบีย`) is not
- **A phone number with no leading 0 needs a cue** such as "เบอร์" or "โทร", or pass `context` · `918887777` (Excel drops the 0) and `66918887777` (66 without the +) alone cannot be told apart from an order number · the same goes for a landline written with dots, `02.123.4567`
- **Common ways of typing past a filter are read** · an email with `[at]`, `(at)`, `[dot]`, " at " and " dot ", or spaces round the @ and the dots (`somchai @ gmail . com`), when it makes a whole address ending in a common TLD (.com, .net, .co.th …; a plain " at " needs the dot spelt out too, so "look at google.com" stays) · a phone number broken after a dash onto the next line (`091-888-` then `7777`), with "เบอร์" or "โทร" before it · a number spelt out in words (ศูนย์เก้าหนึ่ง…) is not read
- **A date of birth needs a cue** such as "วันเกิด", "เกิด" or "DOB" (beside the date, earlier in the message, or in the other side's last message passed as `context`) to be hidden at the default 0.95 · a date on its own is as often a delivery, an appointment or a due date · `12/05/2530`, `12 / 05 / 2530`, `12 พ.ค. 30`, `12 พฤษภาคม พ.ศ. 2530`, `12 เดือน 5 ปี 2530`, `May 12, 1987`, `4-Jul-1991` and `1987-05-12` are read, day before month (month first only when the other way cannot be a date, `12/31/1988`), and only real dates (no 31 April; 29 February in leap years) · a two-digit year, or a day and month with no year, only with the cue pressed against it · a year on its own ("เกิดปี 2530") is not read · a shipping, payment or expiry word in front, a time after it, or a date range count against it, and "เกิด" that means "happened" ("อุบัติเหตุเกิดวันที่", "วันที่เกิดรายการ"), a hometown ("บ้านเกิด"), an animal ("ลูกหมาเกิด"), a celebration ("ปาร์ตี้วันเกิด", "วันเกิดบริษัท", "สิทธิ์วันเกิด") and "ไม่ใช่วันเกิด" are not cues · `hash` and the allowlist read every way of writing one date as one value · `mask` hides the slashes too (`xxxxxxxxxx`); `keep: 'last4'` leaves the year (`xxxxxx2530`), which together with a name can be enough to tell who someone is
- **Short public numbers are not detected, on purpose** · `191`, `1669` and the like identify no one, and hiding them would stop a bot from saying "call 1669"
- **A passport number needs a cue** such as "พาสปอร์ต", "หนังสือเดินทาง" or "passport" (before or after it, earlier in the message, or in the other side's last message passed as `context`; Chinese `护照` counts too) to be hidden at the default 0.95 · a Thai passport is read as two Latin letters and seven digits (`AA1234567`, `AA 1234567`, `aa-1234567`, `AA.1234567`, `AA 123 4567`), the one format official documents show; other and older Thai formats are not guessed at · with no cue a Thai-shaped number scores 0.6, under the default 0.95, so it is neither hidden nor listed in `findings` or the audit event, since a parcel code, a SKU or a booking reference has the same shape — set `minConfidence: 0.6` on `PASSPORT` to hide it anyway; with no cue and beside a parcel, order, booking or staff-number word it does not score even that, so no threshold finds it (with a cue nearby it scores 0.6), and a bill, a fee, a product or serial code or a Wi-Fi password is never one even right after a passport word ("ใบแจ้งหนี้ค่าธรรมเนียมทำพาสปอร์ต IV…", "ไวไฟ … พาส …") · a foreign passport (six to nine letters and digits) is read only with the cue pressed against it · "พาส" on its own counts only right before the number, and a password ("พาสเวิร์ด", "password") never does · look-alike characters are not corrected: `AB12O4567` with a letter O is not a passport number
- **Phone numbers inside parcel tracking numbers are caught too**, e.g. `TH0812345678` · this is deliberate: if letters before the digits stopped detection, anyone could hide a real number by typing `x0918887777`
- **Credit cards from an unknown issuer** get confidence 0.6, below the default 0.95 · to protect them too, set `minConfidence: 0.6` · a run written after a key that names a time (`ts:`, `timestamp=`, `message_ts:`) scores 0.2 and is never taken for a card, so a Slack timestamp that happens to pass Luhn does not block a message · so does a number right after an order, reference or slip word with no card word near (`เลขที่ใบสั่งซื้อ 4539…`, `Ref: 5105…`, `order #…`)
- **Numbers inside links are not read as cards or national ids** · a post or product id in `https://…`, `www.…` or `host.com/…` passes the check digit one time in ten, so it scores 0.2 and is not hidden · the value of a query key that names a card or an id (`?card=`, `?citizen_id=`, `?thai_id=`) is still read as usual · a 13-digit number named as a post, product, barcode, order or parcel is not read as an id either, unless an id cue such as "เลขบัตร" is nearer
- **Health articles and bot answers are sometimes flagged:** text that explains conditions and names no one (a RAG bot's answers, drug leaflets, hospital and insurance pages) got a `HEALTH` finding at 0.95 in about 3 messages per 1,000 in our tests; ordinary chat got none in about 2,100 · for a bot that answers from health documents, run outbound messages through a second guard whose policy gives `HEALTH` the action `flag`, and decide what to hide from the finding
- **Health data is read from a word list and the words around it**, not understood · a bare name not followed by "เป็น" or "เคย" ("สมชายเบาหวาน"; "สมชายเป็นเบาหวาน" is read), a misspelling, a very indirect sentence ("ช่วงนี้ไม่ค่อยสบาย"), a request with no subject ("ขอเบิกค่าฟอกไต") are missed · a table or CSV is read by its header (`diagnosis`, `condition`, `โรคประจำตัว`) · see [Accuracy](#accuracy)
- **Religion is read from a word list and the words around it** · a bare name with words between it and the term, "คริส" (also a name) except right after "เป็น" or "นับถือ", romanised Thai, "เมีย" (it ends ธาลัสซีเมีย), a role with no verb ("ผู้ป่วยเตียง 12 พุทธ"), and a one-word answer without `context` are missed · "เจ้านาย" can be read as a title and a name by the person-name detector, which then takes the span
- **Confidence values and cues were set by reasoning**, not yet tuned on real customer data

## Accuracy

Measured strictly: a value not caught in full (for example 12 of 13 digits hidden) counts as **missed**, not half a point.

Holdout set of 3,685 messages, not used to tune the detectors, at the default threshold 0.95 (engine 0.2.0):

| Type | Values | Precision | Recall | Precision with `context` | Recall with `context` |
|---|---|---|---|---|---|
| Thai national ID | 25 | 100% | 100% | 100% | 100% |
| Phone number | 180 | 99.4% | 96.7% | 94.7% | 100% |
| Email | 75 | 100% | 100% | 100% | 100% |
| Bank account | 50 | 100% | 80% | 100% | 100% |
| Credit card | 15 | 100% | 100% | 100% | 100% |
| LINE user ID | 5 | 100% | 100% | 100% | 100% |
| Licence plate | 85 | 100% | 76.5% | 100% | 100% |
| Date of birth | 40 | 100% | 87.5% | 100% | 100% |
| Passport | 90 | 100% | 38.9% | 94.4% | 94.4% |

- **Passport recall is low without `context` on purpose:** a passport number needs a cue word (see above), and many replies are only the number after the bot asked for it. With the question passed as `context`, recall is 94.4%.
- **`context` costs some precision:** after "what's your phone number?" or "your passport number?", a 9-digit job or order number in the reply is read as the value asked for (15 of the 55 such numbers in this set).

**Health data and religion** are measured on sentences written by a tester who never saw the word list or the code, kept sealed (the person tuning the detector sees counts only). The detectors were tuned in rounds on separate open sets; before each round the tester wrote a fresh sealed set, measured once before the round and once after. 3 December 2026, default threshold:

| Set | Health values | Health precision | Health recall | Religion values | Religion precision | Religion recall |
|---|---|---|---|---|---|---|
| First sealed set | 211 | 96.8% | 86.3% | 221 | 99.5% | 86.9% |
| Representative, round 4 | 162 | 96.4% | 82.1% | 161 | 96.0% | 90.1% |
| Representative, round 5 | 199 | 97.6% | 80.4% | 115 | 99.0% | 89.6% |
| Representative, round 6 | 186 | 94.4% | 72.0% | 95 | 97.7% | 88.4% |
| Representative, round 7 (newest) | 184 | 92.4% | 72.3% | 51 | 98.0% | 98.0% |
| Aimed at weak spots | 121 | 96.7% | 72.7% | 131 | 100% | 77.9% |

- **Health: read the newest rows.** Each fresh set brings condition names and wordings the list has not seen; recall there is 72–80%, under the 85% target · the older sets score higher because later rounds of tuning reached their shapes too
- **Religion meets the 85% target** on every representative set, not on the set written at its weak spots (dialect, ordination, institutions, forms)
- **Health misses about one in four** at the default threshold: conditions not on the list (read after "เป็นโรค…" but reported at 0.85, not hidden), everyday illness (0.85 by design), and sentences that tie the condition to a person in a way the rules do not read · do not rely on it alone
- **False flags:** on health articles and bot answers that name no one, about 3 messages per 1,000 are flagged for health and under 1 per 1,000 for religion; ordinary chat got none
- **Ethnicity** (4 December 2026, two rounds): on a sealed set of 171 values written before any tuning, recall 83.0% before the first round and **90.1% after the second**, precision 95.7% · on a second sealed set of 257 values in twelve kinds of sentence, written after round 1, 93.0% before round 2 and **93.8% after**, precision 98.8%; forms and messages mixing other data 100%, bot replies and people named by role 86–88% · on its open set 98.3% / 99.6% · no ethnicity flag in about 2,250 holdout chat and article messages · a name spaced or dotted letter by letter ("ม้ ง") is missed, and so is one answer that names two people
- **Disability** (4 December 2026, two rounds): on the first sealed set of 160 values, recall 77.5% before tuning and **85.0% after**, precision 95.4% then 95.1% · on a second sealed set of 165 values written for round 2, 85.5% before it and **88.5% after**, precision 99.3% · on its open sets 90.9% / 99.2% · no disability flag in about 2,250 holdout messages · letters spaced out ("ตา บอด"), a line break inside the sentence, and a question about something else after it ("…ลูกที่เป็นออทิสติกได้ไหมคะ", read as asked) are missed
- **Criminal record** (18 December 2026, two rounds): on a sealed set of 258 cases written before any code, recall 65.4% before tuning and **87.2% after**, precision 93.6% then 95.8% · denials and suppositions labelled 50.0% then 92.9% · on the open sets 93.8% / 98.6% · no flag in about 2,250 holdout messages, which hold no crime news yet

> **Read these numbers with care** — every message is synthetic, so they only measure the shapes we thought of.
> Real data always has shapes nobody anticipated. **Every figure is an upper bound**, not what you will see in production,
> and some types have few samples (5 LINE user IDs).

## CLI

Scan old chat exports without writing code (JSONL · CSV · LINE OA exports):

```bash
npx @mintelligence/eve-pdpa-cli scan chats.csv --policy pdpa-policy.json
```

See [`@mintelligence/eve-pdpa-cli`](https://www.npmjs.com/package/@mintelligence/eve-pdpa-cli)

## Reporting a vulnerability

Report it privately through GitHub: on the repository's **Security** tab choose **Report a vulnerability** ([direct link](https://github.com/mintelligence-dev/eve-pdpa-extension/security/advisories/new)). Do not open a public issue. Reproduce with made-up values — never send real personal data.

## License

MIT
