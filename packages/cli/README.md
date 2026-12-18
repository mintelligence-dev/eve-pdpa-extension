# @mintelligence/eve-pdpa-cli

> Find out what Thai personal data is sitting in old chat exports — **without writing any code**. Run it before letting an AI read your chats, or before handing a file to someone else.

[![npm](https://img.shields.io/npm/v/@mintelligence/eve-pdpa-cli)](https://www.npmjs.com/package/@mintelligence/eve-pdpa-cli)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://github.com/mintelligence-dev/eve-pdpa-extension/blob/main/LICENSE)
[![Node](https://img.shields.io/badge/Node-18.18%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org)

> **This is a technical tool, not a certification of compliance with Thailand's Personal Data Protection Act (PDPA).**
> A report that finds nothing does not mean the file holds no personal data — see [Limitations](#limitations).

[ภาษาไทย](./README.th.md)

---

## What it does

1. **Reads your chat files:** JSONL · CSV · TSV · chat exports from LINE Official Account.
2. **Says what it found**, how many, and on which line.
3. **Given a policy, says what that policy would mask or block**, and checks policy files with `policy validate`.
4. **Fits scripts and CI:** the exit code says whether anything was found. See [In scripts and CI](#in-scripts-and-ci).
5. **Uses the same detectors** as [`@mintelligence/eve-pdpa-core`](https://www.npmjs.com/package/@mintelligence/eve-pdpa-core).

## Safeguards

| Rule | How it is enforced |
|---|---|
| The report holds no personal data | It lists types, counts, line numbers and message ids, never a value, a masked value or the text around one. Paste it into a ticket or pass it on. Message ids are copied from your file, so check they are not phone numbers. |
| Your file is never changed | The CLI only reads. No command writes a file. |
| Nothing leaves your machine | No network calls: the CLI reads local files and prints to the terminal. |
| No silent misses on a format change | If a LINE OA export does not look as expected, the CLI stops and says which column it cannot find, rather than scanning the wrong one. If nothing was found but some lines could not be read, the exit code is 3, not 0. |

## Usage

No install needed (Node.js 18.18 or later):

```bash
npx @mintelligence/eve-pdpa-cli scan chats.csv
```

Or install it for regular use:

```bash
npm install -g @mintelligence/eve-pdpa-cli
eve-pdpa scan chats.csv
```

## Example

`chats.csv`:

```csv
id,text
m1,สวัสดีครับ สั่งเสื้อไซซ์ M ได้ไหมครับ
m2,เบอร์ 091-888-7777 นะครับ
m3,"โอนเข้าเลขบัญชี 123-4-56789-0
แล้วนะครับ"
m4,จ่ายด้วยบัตร 4111 1111 1111 1111 ได้ไหมคะ
m5,เลขอ้างอิง 9000123456789016 ค่ะ
m6,ติดต่อร้านได้ที่ 02-123-4567 ค่ะ
m7,สั่งเพิ่ม 2 ตัว, ส่งด่วน
```

```
$ eve-pdpa scan chats.csv
eve-pdpa scan  chats.csv
policy   none given — every entity reported, nothing rewritten  (fnv1a64:1b8b451bba8c53f9)
messages 6 scanned · 4 with personal data · 1 line unreadable

found
  PHONE         2
  BANK_ACCOUNT  1
  CREDIT_CARD   1

messages with personal data
  line 3  m2  PHONE
  line 4  m3  BANK_ACCOUNT
  line 6  m4  CREDIT_CARD
  line 8  m6  PHONE

below the confidence threshold — found, but the policy does nothing with them
  CREDIT_CARD  1  (confidence 0.6, threshold 0.95)
  line 7  m5  CREDIT_CARD
  lower minConfidence in the policy to act on them

unreadable lines — not scanned
  line 9  3 fields, header has 2
```

Reading the report:

| Section | Meaning |
|---|---|
| `found` | Values found, by type |
| `messages with personal data` | Which message holds what · the **line number in the file** (a message over several lines counts from its first) and the id from the `id` column — unless the id is itself personal data (a phone number, a LINE userId), which shows as `(id hidden: PHONE)` |
| `below the confidence threshold` | Found by a detector, but not with enough confidence to count — such as a number that passes the card checksum but matches no card issuer · usually not personal data, but worth a look |
| `unreadable lines` | Lines that could not be read and **were not scanned** · here m7 has a comma in its text without quotes around it, so its columns shift |

### See what a policy would do

```
$ eve-pdpa scan chats.csv --policy pdpa-policy.json
...
found
  PHONE         1
  BANK_ACCOUNT  1
  CREDIT_CARD   2
  (and 1 let through by the allowlist)

the policy would
  tokenise  1
  mask      1
  block     2
  2 messages would be blocked whole
```

The shop's own number `02-123-4567` is on the allowlist, so it is not counted · this policy sets `minConfidence: 0.6` for credit cards, so the reference number in m5 is counted and would be blocked too · see how to write a policy in the [core README](https://www.npmjs.com/package/@mintelligence/eve-pdpa-core#policy)

### A report for machines

```bash
eve-pdpa scan chats.csv --json > report.json
```

The same information as JSON, listing **every message** (the human report shows the first 20).

### A report to open in a browser

```bash
eve-pdpa scan chats.csv --html > report.html
```

One self-contained page to hand to someone who will not read a terminal: counts, line numbers and message ids, listing **every message**, like the JSON. It holds no personal data, loads nothing from outside (no script, no image, no link, and a content-security policy that forbids them), and escapes everything that came from your file. The CLI still writes no file itself: the `>` is yours. `--json` and `--html` cannot be combined.

## Files it reads

| Kind | Recognised by | Message is in |
|---|---|---|
| JSONL | extension `.jsonl` `.ndjson` | field `text` · id in field `id` |
| CSV | extension `.csv` · needs a header row | column `text` · id in column `id` (optional) |
| TSV | extension `.tsv` | as CSV, tab-separated |
| LINE OA | a `.csv` whose first line is `ชื่อบัญชี,…` followed by a `ประเภทผู้ส่ง,…` header | column `ข้อความ` |

Fields or columns named differently:

```bash
eve-pdpa scan export.csv --text-field message --id-field msg_id
```

Extension says nothing about the format: `--format jsonl` · `csv` · `tsv` · `line-oa`

### CSV files from Thai Excel

Thai Excel usually saves CSV as windows-874, not UTF-8:

```
$ eve-pdpa scan excel.csv
scan stopped: excel.csv is not valid utf-8 — a CSV saved by Thai Excel is usually windows-874: try --encoding windows-874

$ eve-pdpa scan excel.csv --encoding windows-874
```

The CLI **stops rather than reading on with garbled text**. Read in the wrong encoding, the digits survive but the Thai words do not — cue words such as "เลขบัญชี" (account number) vanish, and bank accounts are missed with nothing to say so.

### Chat exports from LINE Official Account

In LINE OA Manager, download the chat history (needs a plan that includes this feature). You get a .zip holding one CSV per customer · **unzip it first**, then scan one file at a time:

```
$ eve-pdpa scan "3_20261001_20261007_สมชาย ตัวอย่าง.csv"
eve-pdpa scan  3_20261001_20261007_….csv
policy   none given — every entity reported, nothing rewritten  (fnv1a64:1b8b451bba8c53f9)
messages 3 scanned · 2 with personal data
         from customers 1 of 2 · from the shop 1 of 1

found
  PHONE  2

messages with personal data
  line 6  customer  PHONE
  line 7  shop      PHONE
```

- **No customer names in the report** · LINE names each file after the customer's LINE name, so the report keeps only its number and dates · the sender shows only as `customer` or `shop`
- **Both sides are scanned** · staff type customers' data too, like line 7 above
- **A reply is read against the question it answers** · when the shop asks "ขอเบอร์ติดต่อหน่อยค่ะ" and the customer sends only `918887777` (Excel drops the 0), it counts as a phone number · asked for an account number, a ten-digit answer such as `0918887777` counts as an account (an account number is 10–12 digits, so `918887777` alone does not) · JSONL and CSV do not say who wrote each line, so they are read one message at a time
- A LINE OA account set to another language writes different headers · use `--format line-oa --text-field <message column>`

## Check a policy file

```
$ eve-pdpa policy validate pdpa-policy.json
pdpa-policy.json  valid  fnv1a64:ee142dc8b1111706

  TH_NATIONAL_ID  redact
  PHONE           tokenise · purposes: otp_send · ttl 300s · reply shows masked value
  EMAIL           hash
  BANK_ACCOUNT    mask · last 4 shown
  CREDIT_CARD     block · minConfidence 0.6
  LINE_USER_ID    redact
  LICENSE_PLATE   not in the policy → redact (onUnmapped)
  DATE_OF_BIRTH   not in the policy → redact (onUnmapped)
  PASSPORT        not in the policy → redact (onUnmapped)
  PROMPTPAY       not in the policy → redact (onUnmapped)
  ADDRESS         not in the policy → redact (onUnmapped)
  PERSON_NAME     not in the policy → redact (onUnmapped)
  HEALTH          not in the policy → redact (onUnmapped)
  RELIGION        not in the policy → redact (onUnmapped)
  ETHNICITY       not in the policy → redact (onUnmapped)
  DISABILITY      not in the policy → redact (onUnmapped)
  CRIMINAL_RECORD not in the policy → redact (onUnmapped)

allowlist   2 exact · 1 pattern (values not shown)
placeholders [เบอร์โทร]

note: uses hash: createGuard needs an hmacKey of at least 32 bytes
note: uses tokenise: every process and resolve call needs a sessionId
```

Loaded the same way your app loads it, so a file that passes here is a file your app accepts · a mistake names the field, such as `entities.PHONE.allowedPurposes: required for tokenise` · allowlist entries are counted, never shown

## In scripts and CI

Branch on the exit code without reading the report:

| `scan` | Meaning |
|---|---|
| `0` | Every line read, nothing found |
| `1` | Personal data found |
| `2` | Could not run · bad arguments · missing file · invalid policy · wrong encoding |
| `3` | Nothing found **but some lines could not be read** · "nothing found" is not "nothing there" |

`policy validate`: `0` valid · `1` invalid · `2` could not run

```bash
eve-pdpa scan export.jsonl --policy pdpa-policy.json
case $? in
  0) echo "no personal data found" ;;
  1) echo "found — read the report before passing the file on" ;;
  3) echo "some lines were not scanned — fix the file and scan again" ;;
  *) exit 1 ;;
esac
```

## Limitations

- Names and addresses are found only when something points to them: a name needs a title (นาย, นางสาว, a rank, Mr, Dr …), an introduction ("ผมชื่อ", "my name is"), a form label ("ชื่อ-นามสกุล"), or to be the answer to a question that asked for one · an address, in Thai or in English (Soi, Road, Moo, Subdistrict, District, Bangkok …), must hold three kinds of part (house number, soi, tambon, amphoe, province, postcode), or two with a word such as "ที่อยู่" or "address" · a bare name in the middle of a sentence, a nickname, and a place named with no labels are not found (that needs NER)
- Every detector limitation of core applies here, such as bank accounts needing a cue word · see [Known limitations](https://www.npmjs.com/package/@mintelligence/eve-pdpa-core#known-limitations)
- One file at a time · does not read .zip
- The LINE OA format comes from a Thai-language export seen in 2025 · if LINE changes it, the CLI stops and says it cannot find the column, rather than scanning the wrong one in silence
- **Reports only, never rewrites the file** · there is no command yet that writes a protected copy

## Reporting a vulnerability

Report it privately through GitHub: on the repository's **Security** tab choose **Report a vulnerability** ([direct link](https://github.com/mintelligence-dev/eve-pdpa-extension/security/advisories/new)). Do not open a public issue. Reproduce with made-up values — never send real personal data.

## License

MIT
