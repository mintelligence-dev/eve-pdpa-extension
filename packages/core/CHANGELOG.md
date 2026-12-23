# @mintelligence/eve-pdpa-core

Renamed from `@eve-pdpa-extension/core`: M Intelligence publishes its open-source packages under the `@mintelligence` npm scope. The first release under the new name is 0.3.0, the same code as `@eve-pdpa-extension/core` 0.3.0. The old package stays on npm, deprecated, with a pointer to the new name.

## Unreleased

### Added

- Health data (`HEALTH`, PDPA section 26), read by default with a built-in word list (about 30 KB of core). `dictionaries: []` turns it off; `dictionaries: [yourList]` replaces it; a guard given its own `detectors` reads no word list unless `dictionaries` is passed too. `HEALTH_LEXICON` is exported from `@eve-pdpa-extension/core/data` to build on. **A policy with no `HEALTH` rule follows `onUnmapped` (`redact` by default), so an app that upgrades starts hiding health words**; set a `HEALTH` rule, or `dictionaries: []`, before upgrading. A condition is found when the sentence says a particular person has it, not from the word alone; denied, supposed, asked and everyday mentions are reported under the default threshold (`qualifier: 'negated' | 'hypothetical'` on the candidate). Health fields in JSON, forms, query strings and XML are read whole. Every action works; `hash` and token reuse read all names of one condition as one value, and the allowlist never applies to it. Measured on sealed sets written by a tester who never saw the list: recall 86.3% / precision 96.8% on the first (211 values), 72–82% on four later representative sets written before rounds of tuning (the newest: 72.3% / 92.4%), under the 85% target. A CSV, TSV or markdown table is read by its header; in a record with a name, guest, room or customer field, a field that holds only a condition is read as that person's. A room, bed or seat number after a person names one person ("แขกห้อง 1204 เป็นหอบหืด"), and common letter swaps are read alike (มะเร้ง, เบาหวาณ, ซึมเสร้า). The words that narrow a condition or a religion are hidden with it: a type or stage and its number ("เบาหวานชนิดที่ 1", "type 1 diabetes"), a medicine ("ยาลดความดัน"), a denomination ("ศาสนาคริสต์นิกายคาทอลิก"). On health articles and bot answers that name no one, about 3 messages per 1,000 are flagged at 0.95 (ordinary chat: none in about 2,100); a treatment word opening an outbound sentence is not read as the writer's own. `createSensitiveDetector` builds the detector from any list of the same shape.
- `PERSON_CUES` (and its type `PersonCues`) from `@eve-pdpa-extension/core/data`: the words that tie a sentence to a person (who, titles, denial, supposition, questions, list and sentence breaks), shared by `HEALTH_LEXICON` and meant for other `createSensitiveDetector` word lists. A list adds its own words to these: `neg: PERSON_CUES.neg + '|…'`.
- Religion and belief (`RELIGION`, PDPA section 26), read by default with a second built-in word list, `RELIGION_LEXICON` (about 16 KB of core), the same way as `HEALTH`: a religion counts when the sentence says a particular person holds it ("แม่เป็นมุสลิม", "my wife is Catholic"), is clergy or ordained, holds none ("ผมไม่มีศาสนา"), or answers a question about it; labelled `[ศาสนา]` / `[religion]`. Halal food, places of worship, festivals, schools and banks named for a religion, and teaching are not. Practice that only hints at one (ละหมาด, ถือศีลอด) is reported at 0.85, a denied or supposed one at 0.6. A religion field in JSON or a form is read whole. `dictionaries: []` turns off both lists. **A policy with no `RELIGION` rule follows `onUnmapped` (`redact` by default).** Recall 86.9% / precision 99.5% on a sealed set of 221 values written by a tester who never saw the list, and 88–98% on four later representative sealed sets, meeting the 85% target; 77.9% on a set written at its weak spots; 1 of 120 sealed article-style bot answers about religion flagged, none in about 2,300 chat and health messages.
- Race and ethnic origin (`ETHNICITY`, PDPA section 26), read by default with a third built-in word list, `ETHNICITY_LEXICON` (about 7 KB of core), the same way as `HEALTH` and `RELIGION`; labelled `[เชื้อชาติ]` / `[ethnicity]`. Found when the sentence says a particular person belongs to a people that is no country's name ("แม่เป็นชาวม้ง", "my husband is Black"), states a descent ("คนไทยเชื้อสายจีน", "of Chinese descent"), fills a race or ethnicity field, including an ID card's labels with no colon ("เชื้อชาติ ไทย สัญชาติ ไทย"), or answers a question about it. **Nationality is not read:** a country's name alone ("ลูกค้าคนจีน") and a `สัญชาติ` / `nationality` field are left alone. Goods, places, languages and news named for a people are not read either. **A policy with no `ETHNICITY` rule follows `onUnmapped` (`redact` by default).** Recall 90.1% / precision 95.7% on a sealed set of 171 values written by a tester who never saw the list (83.0% / 95.3% before tuning), and 93.8% / 98.8% on a second of 257; no flag in about 2,250 holdout messages. `createSensitiveDetector` word lists may set `labels`, form labels read with no colon after them.
- The core size budget is 288 KB (85 KB gzip), up from 184 KB, for the third, fourth and fifth word lists and the denial reading below.
- Disability (`DISABILITY`, PDPA section 26), read by default with a fourth word list, `DISABILITY_LEXICON`; labelled `[ความพิการ]` / `[disability]`. The seven kinds in Thai disability law (seeing, hearing or speaking, moving, mind, intellect, learning, autism), said of a particular person, a disability card or benefit, a prosthesis, a white cane, sign language, or a disability field. Using a wheelchair, a cane or a hearing aid is reported at 0.85; places and services for disabled people, idioms (ใบ้หวย, turn a blind eye) and colour blindness are not read. **Behaviour change:** these words were read as `HEALTH` before, so a policy that sets an action for `HEALTH` no longer covers them; name `DISABILITY` too, or it follows `onUnmapped` (`redact` by default). A condition that causes a disability (a stroke, glaucoma, ADHD) stays `HEALTH`. Recall 85.0% / precision 95.1% on a sealed set of 160 values (77.5% before tuning) and 88.5% / 99.3% on a second sealed set of 165; no flag in about 2,250 holdout messages. Word lists may set `spaceLists`, for traits listed with a space ("ยายเป็นชาวมอญ หูตึง").
- `negated` and `hypothetical` on a `HEALTH`, `RELIGION`, `ETHNICITY`, `DISABILITY` or `CRIMINAL_RECORD` rule: what to do when the sentence denies ("ผมไม่ได้เป็นเบาหวาน") or supposes ("ถ้าเป็นเบาหวาน…") it, `redact`, `flag` or `ignore`. Unset, nothing changes: such a mention is not acted on and is counted in `belowThreshold`. Applies to a reading held back only by the denial (0.6). `definePolicy` and `policy.schema.json` refuse another action, and either field on another type. A finding acted on this way, or through a lowered `minConfidence`, carries `qualifier: 'negated' | 'hypothetical'`. Type `QualifiedAction`.
- Criminal records (`CRIMINAL_RECORD`, PDPA section 26), read by default with a fifth word list, `CRIMINAL_RECORD_LEXICON`; labelled `[ประวัติอาชญากรรม]` / `[criminal-record]`. Found when the sentence says a particular person served or is serving a sentence ("เคยติดคุกคดียาเสพติด", "served time"), was ruled on by a court ("รอลงอาญา", "on parole"), or was arrested, charged or prosecuted in a criminal case not yet ended ("โดนจับข้อหาลักทรัพย์", "ถูกฝากขัง", "อัยการสั่งฟ้อง", "charged with"); the offence and the term are hidden with it. Common typos are read alike (ติกคุก, ผูต้องหา, รอลงอาญ). A criminal-record field, a ticked box ("☑ เคยต้องโทษ"), a yes or true answer and a police-clearance result that found one are read; none, no, false and "ไม่พบประวัติ" are denials. A case that may be civil ("มีคดีติดตัว") is reported at 0.85. Traffic fines, civil suits, victims, idioms, jobs, news and drug rehab (which stays `HEALTH`) are not read. **A policy with no `CRIMINAL_RECORD` rule follows `onUnmapped` (`redact` by default).** Recall 87.2% / precision 95.8% on a sealed set of 258 cases written before any code (65.4% / 93.6% before tuning), denials and suppositions labelled 92.9%; no flag in about 2,250 holdout messages. Form fields read a ticked box (☑, [x]) as said and skip an empty one, for every word list.
- Section 26 types read who a sentence is about as a shop chat names them: a recipient or a buyer ("คนรับตาบอด", "ผู้รับเคยติดคุก", "ผู้สั่งเป็นชาวม้ง"), and a bare first name opening the sentence with only "เป็น" or "เคย" before the term ("สมหญิงเป็นคนตาบอด", "สมชายเคยติดคุก"). A name further back, a long word ("ปัญหาคอร์รัปชันเป็นมะเร็งของสังคม") and "เรา" or "ร้าน" are not read as someone. No change on the sealed set or in the holdout.

### Changed

- A term that is a field's own label ("บัตรคนพิการ: มี", "แพ้อาหาร: ถั่วลิสง") is no longer reported as data; its value is.
- "ของคุณ" before a term is "your", not a title before a name: "ลูกสาวของคุณตาบอด" is read. A relative after "ของ" owns the term before it ("บัตรคนพิการของคุณพ่อ").
- A term joined by "และ" to one this list cannot read ("แม่นับถืออิสลามและหูหนวก") looks further back for its person.
- A CSV or table cell is one value: it is no longer extended over the commas after it, which could cover a phone number in the next column.
- A request asks as a question does: "081-234-5678 ม้งค่ะ" answers "ขอเบอร์โทรกับเชื้อชาติด้วยค่ะ".
- A section 26 field whose value starts "ไม่ใช่" or "not" ("เชื้อชาติ: ไม่ใช่ม้ง") is a denial, reported at 0.6.
- A carrier read inside an intro ("มีเชื้อสายอินเดีย", "เป็นโรค…") scores as a named term, as it does anywhere else; it was capped at 0.85.
- A form line that holds several fields ("ชื่อ: สมชาย ศาสนา: พุทธ โรคประจำตัว: เบาหวาน") is read field by field: each section 26 field ends where the next one starts, and one after a field that is not section 26 is read too. Before, a field's value ran on to the end of the line, and a field that did not start the line was not read as one.
- Where a `HEALTH`, `RELIGION`, `ETHNICITY` or `DISABILITY` finding and another entity cover the same characters with the same action, the section 26 label is kept ("เจ้านายเป็นคริสต์" is labelled `[ศาสนา]`, not a name).
- Audit events are `schemaVersion: "2.2"`: `HEALTH`, `RELIGION`, `ETHNICITY`, `DISABILITY` and `CRIMINAL_RECORD` join the entity list, and a finding may carry `qualifier`. A reader that accepts 2.0 needs only the new enum values and the optional field.
- Denials and suppositions are read with their scope (the four section 26 lists share the reading): a supposition stops at แต่, a sentence end, a double space or a new subject with its own verb ("ถ้าเป็นมะเร็งก็รักษาได้ ผมเป็นเบาหวานครับ" hides เบาหวาน); a denial on an earlier verb no longer reaches a later condition ("เดินไม่ได้ ท่านเป็นอัมพาต"); a double denial is none ("ไม่ใช่ว่าไม่เป็นเบาหวาน", "I can't say I don't have diabetes"); a clause that starts with its verb takes the person before it ("แม่ไม่ได้เป็นเบาหวาน เป็นมะเร็ง"). More denial and supposition words: English contractions without an apostrophe (dont, hasnt), common typos (ไม่เปน), เผื่อ, สงสัยว่า, ไม่แน่ใจว่า, assume, suppose, suspected. Measured on 401 new cases written by a tester who never saw the source: affirmed mentions read as denied, so not hidden, 14 → 0 on the open set and 9 → 3 on the sealed set; recall of affirmed section 26 values on all sealed sets rose for each type (HEALTH 85.4% → 89.8%), with no more false findings.
- A disability said as what a person cannot do is read ("แม่เดินไม่ได้", "พ่อมองไม่เห็นแล้ว", "my dad can't hear"): the "ไม่" in it is the disability, not a denial. It needs a person, and is not read with a cue that it is for now or about something else ("เดินไม่ได้ไกลเพราะฝนตก", "I can't hear you"); a real denial ("แม่ไม่ได้เดินไม่ได้นะ") and a supposition stay qualified. English words that deny a denial affirm ("I wouldn't say I'm not diabetic", "I never said I wasn't Buddhist"), and "not because I'm Muslim" denies. `depressed` is `HEALTH` when said of a person. Affirmed mentions read as denied on the sealed negation sets: 3 → 1.

### Fixed

- `process` and `processSync` given text that is not a string (`null`, a number, an object) throw `ERR_PDPA_INVALID_INPUT`, not a `TypeError` from inside the scan.
- A phone number split by tabs (copied from a spreadsheet, "091⇥888⇥7777") or by one emoji between digit groups ("091📞888📞7777", "091☎️888☎️7777") is read. A tab is a separator like a space for every digit detector; an emoji is read as a space only between two digits. A PromptPay number written with tabs is now `PHONE`, as it already was with spaces or dashes.
- An outbound reply reads a token a model wrote in capitals (`[TOK:…]`, `[tok:QJGQ…]`), and `resolve` reads it the same way. A bracketed token that does not match the format (`[tok:abc]`, a letter dropped or added) is shown as `[ข้อมูลที่ปิดไว้]`, not as written; it is not listed in `rendered`, since it holds no id this guard issued.
- More bank names are read as an account cue: ธ.ก.ส. / ธกส / BAAC, ธ.อ.ส. / ธอส / GHB, UOB, CIMB, KKP, TISCO and their Thai names. กรุงเทพ, also the city, names an account only right before a number in Bangkok Bank's printed grouping (`กรุงเทพ 123-4-56789-0`).

## 0.3.0

### Detection

Three new entity types. They were listed under 0.2.0 by mistake: they arrived after it was published.

- `PROMPTPAY`: a phone number, a national or tax ID, or a 15-digit e-wallet ID beside พร้อมเพย์, PromptPay or e-wallet (a thirteen-digit ID there is hidden even when its check digit is wrong: a typo is still the person's ID), and a whole PromptPay QR payload, checked by its CRC-16, with no cue. Ranked after `PHONE` and `TH_NATIONAL_ID`: where it covers the same characters the older entity keeps the name, and a stricter action on `PROMPTPAY` still wins the span.
- `ADDRESS`: a postal address, in Thai or romanised, read from its labels: house number, หมู่ / Moo, ซอย / Soi, ถนน / Road, ตำบล · แขวง / Subdistrict, อำเภอ · เขต / District, province and postcode. Three kinds of part, or two beside a cue such as ที่อยู่ or address, are hidden; two with no cue are reported at 0.8, under the default threshold. The cue word stays readable. The province list is `detectors/provinces.ts`.
- `PERSON_NAME`: a person's name, found when the sentence introduces it: a title or rank (นาย, นางสาว, ดร., พ.ต.ท., Mr, Dr), คุณ with a first name and surname or straight after a greeting, an introduction (ผมชื่อ, my name is), a label (ชื่อ-นามสกุล, name:), or the answer to a question that asked for a name. No list of names ships, so a name with none of these is not found: see Known limitations in the README.
- `ADDRESS`, `PERSON_NAME` and `PROMPTPAY` read runs of spaces and tabs as one space. A name does not go on across a line break; an address may.
- A policy written for 0.1 or 0.2 names none of `PROMPTPAY`, `ADDRESS` and `PERSON_NAME`, so `onUnmapped` applies and they are redacted unless the policy says otherwise.

### Added

- `createStreamGuard` and `protectStream`: protect text that arrives in pieces, such as a model's reply. The end is held back (`holdBack`, default 128 characters) until a safe place to cut, and the pieces together equal one `process` on the whole text, checked by a seeded test at every chunk size. Costs latency; a `block` rule stops the stream but cannot recall what was sent; one audit event per piece. Not yet used by the eve adapter.
- `createBrowserGuard`: `createGuard` for code in a user's browser. Takes no key, token store or random source, and refuses at construction a policy that uses `hash` or `tokenise`. A courtesy before a message leaves the device, not a control: the server still needs its own guard. Smoke-tested in Chromium.

### Fixed

- An email address followed by a question or exclamation mark, a possessive, or Markdown was passed through unmasked: `somchai@example.com?`, `somchai@example.com's`, and `**somchai@example.com**`, the bold a model writes in a reply. After the domain the detector now reads only what can carry a domain on (a letter, a digit, `-`, `_` or another `@`); anything else ends the address. Markdown or quote marks that open the local part and close again after the domain (`**…**`, `_…_`, `` `…` ``, `~~…~~`, `'…'`) stay out of the span. The public benchmark is unchanged: EMAIL stays at 100% precision and recall.
- A long run of digits and separators no longer takes seconds. Checking whether a card or national id number sat in a link (new in 0.2.0) read the whole run again for every number in it, and the link pattern read it once per position: 100,000 characters of `1-2345-67890-12-` took about 5 s, of `4111111111111111/` about 14 s. Each run is now read once, and the pattern only starts where a host name can: the same texts take under 50 ms, and what counts as a link is unchanged.

## 0.2.0

### License

- Licensed under MIT instead of Apache-2.0, as the other M Intelligence open-source projects are. Versions already published stay under Apache-2.0. The package no longer ships a `NOTICE` file.

### Detection

- An `@` in a link's path is no longer read as an address: `https://line.me/R/ti/p/@shop.com` and `instagram.com/@handle.name` were spanned from `//` as emails. A slash now ends the local part, as a space does, which also finds an address written right before one (`somchai@example.com/…`), missed until now.
<!-- License plate -->
- New entity type `LICENSE_PLATE`: a series digit, one to three Thai consonants and up to four digits, with the province printed under it when one follows (76 of the 77, without เลย). Every run of that shape is kept as a candidate and scored from what stands round it — a cue word, the other side's question, a province after it, a series digit and four digits for it; a count word after a small number, an amount, a room or table in front, an everyday word as the letters, house and other registrations against it — and the score is the confidence, so `minConfidence` is the dial: at the default 0.95 a plate is hidden only with a cue, at 0.7 also by its province and digits. `canonical` form is the plate without separators, so `hash` and allowlist entries match however it was written.
<!-- Date of birth -->
- New entity type `DATE_OF_BIRTH`: a real date — `12/05/2530`, `12 พ.ค. 30`, `12 พฤษภาคม พ.ศ. 2530`, `12 เดือน 5 ปี 2530`, `May 12, 1987`, `4-Jul-1991`, `1987-05-12`, day before month unless only month-first can be a date, Buddhist or Gregorian era — scored the same way: a birth cue (`วันเกิด`, `เกิด` beside it, `DOB`) or the other side asking for one for it; a shipping, payment or expiry word in front, a time after it or a date range against it, and "เกิด" meaning "happened", a hometown, an animal's birth or a birthday party is no cue. Dates listed on one line after one cue ("พ่อ … แม่ … น้อง …") are read as birthdays too. At the default 0.95 a date is hidden only with a cue. A two-digit year, or a day and month with no year, is read only with the cue pressed against it; a year alone is not read. No clock is consulted, so the result does not change with the day it runs. `canonical` form is the ISO Gregorian date, so `hash` and allowlist entries match however it was written.
<!-- Passport -->
- New entity type `PASSPORT`: a Thai passport as two Latin letters and seven digits (`AA1234567`, with an optional space or dash), the format official documents show, and a foreign one (six to nine letters and digits) only with a cue pressed against it. With a cue (`พาสปอร์ต`, `หนังสือเดินทาง`, `passport`) or the other side asking for one it is hidden at the default 0.95; a Thai-shaped number with no cue scores 0.6, under the default threshold, so it is neither hidden nor listed, and with no cue beside a parcel, order, booking, invoice or staff-number word it does not score even that. Look-alike characters (O for 0) are never corrected. `canonical` form is upper case with no separators.
- A policy written for 0.1 names none of `LICENSE_PLATE`, `DATE_OF_BIRTH` and `PASSPORT`, so `onUnmapped` applies: all three are redacted unless the policy says otherwise.
- `audit-event.schema.json` and `policy.schema.json` list the new entities; `engine.entitiesSupported` names each one whose detector is in the build.
- A card or national id number inside a link (`https://…`, `www.…`, `host.com/…`) scores 0.2 and is not hidden: a Facebook post id passed Luhn and, under a policy that blocks cards, stopped the whole message. The value of a query key that names a card or an id (`?card=`, `?citizen_id=`, `?thai_id=` …) is still read as usual. A card whose prefix belongs to Mastercard, Amex, JCB, UnionPay, Discover or Diners but whose length that issuer does not use now scores 0.6, as Luhn alone (Visa lengths are not checked). A 13-digit number named as a post, a product, a barcode, an order or a parcel (`เลขโพสต์`, `รหัสสินค้า`, `order` …), with no id cue as near, scores 0.2. Scores with none of these are unchanged.

### Audit

- **Breaking:** audit events are now `schemaVersion: "2.0"`. `at` is renamed `timestamp` on every event type (same value: UTC ISO 8601 with milliseconds) — update queries and any stored copy of `audit-event.schema.json` before upgrading. `skippedDetectors` is dropped from the scan event: no built-in detector is async, so it was always empty; the result of `processSync` still lists them. It may come back in a later schema version once an async detector ships. `prevHash`, reserved for a hash chain and always `null`, is dropped from every event type; a chain, if one is built, will come with its own schema version.
- Every finding has `result`: `applied`, `allowlisted`, `failed` (the action could not be carried out and the message was blocked) or `widened` (hidden over a span that grew to cover an overlapping value; `tokenise` became `redact`). `action` still names what the policy asked for; `allowlisted` and `failed` are kept as before.
- A scan event has `belowThreshold` when a detector found something the threshold dropped: a count per type, only for types the policy acts on, e.g. `{ "PASSPORT": 2 }`. Use it to decide whether to lower `minConfidence`.
- A `blocked` scan names the types that stopped it in `blockedBy`, as the result already did; an `error` scan has `errorCode`, the `PdpaError` code or `unexpected`, never the error message.
- The entity list adds `LICENSE_PLATE`, `DATE_OF_BIRTH`, `PASSPORT`, `PROMPTPAY`, `ADDRESS` and `PERSON_NAME`.

## 0.1.0

First release.

### Detection

- Six entity types: `TH_NATIONAL_ID` (mod-11 check digit) · `PHONE` (mobile and landline, national or +66; separated by spaces, any dash, dots or brackets round the area code; with no leading 0 or as 66 without the +, only beside a cue word) · `EMAIL` · `BANK_ACCOUNT` (only with a cue word nearby) · `CREDIT_CARD` (Luhn, issuer prefix) · `LINE_USER_ID`.
- Text is normalised before detection — Thai and full-width digits, the space family, invisible characters — while the text returned keeps the customer's original characters.
- `context`: the other side's last message, read for cue words only, so a reply that is just a number is still recognised. Never scanned, rewritten or logged.
- Overlapping matches are settled after the policy has judged each one: a match under its threshold never hides another, matches the policy acts on are hidden together as one span under one action — `block` first, then `tokenise` so the value stays usable, then `redact`, `hash`, `mask` — and one that is only flagged never leaves another in the clear. A partly covered value is never partly protected.
- Linear in the number of values found: a message with 40,000 phone numbers takes about 60 ms.

### Actions and policy

- Six actions: `redact` · `mask` (optionally `keep: "last4"`) · `tokenise` · `hash` (HMAC-SHA-256, key of at least 32 bytes) · `flag` · `block`. A blocked message returns no text at all, with `blockedBy` naming the entity types.
- Policies from code (`definePolicy`) or JSON (`parsePolicy`). Every field is checked at load and a misspelt field is an error. `policy.schema.json` ships for editor completion.
- `onUnmapped` decides what happens to entity types the policy does not name; the default is `redact`, so a type added in a later release is not let through silently.
- `allowlist` lets the shop's own contact details through, matching every way of writing a value.
- `minConfidence` per entity.

### Tokens

- `guard.resolve()` / `resolveSync()` exchange a token for its value only for a purpose the policy allows, within the token's session and lifetime (`ttlSec`, at most an hour). The token is read however a model copied it into a tool call — brackets dropped or half dropped, spaces inside, wrapped in quotes — the same spellings an outbound reply is read in; it must still be one token on its own.
- Replies passing through with `boundary: 'outbound'` have this session's tokens shown masked (`xxx-xxx-7777`); tokens from another session, or ones the guard does not hold, become a placeholder.
- A policy that tokenises requires `sessionId` on every call (`ERR_PDPA_NO_SESSION`), so one chat can never resolve another's token.
- `TokenStore` interface for a shared store (Redis, KV) across processes; an in-memory store is the default.
- A token store that fails never lets a value through and never fails quietly: the message is blocked, `resolve` returns `store_unavailable`, `onError` is called with `source: 'token_store'`, and `guard.stats.tokenStoreErrors` counts it.

### Audit

- One event per scan, per resolve attempt, and per guard created (`policy.loaded`), passed to `onAudit`. No event carries a real value.
- `audit-event.schema.json` ships with the package and describes every event exactly; the tests hold the guard to it.
- `ref` links an event back to a message or tool call in the app's own records.
- An `onAudit` that throws or rejects does not fail the message; it is counted in `guard.stats.auditSinkErrors` and passed to `onError`.

### Platform

- Zero dependencies, about 38 KB minified (14 KB gzip), ESM and CommonJS with types.
- Node 18.18+ (Node 18 needs `randomSource` for `tokenise`), Deno, Bun, Cloudflare Workers and browsers. Run the guard on a server: keys and tokens in a browser are readable by anyone.

### Not in this release

Names and addresses are not detected (planned for 0.2). See the README's known limitations.
