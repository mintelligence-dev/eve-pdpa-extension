# @mintelligence/eve-pdpa

Renamed from `@eve-pdpa-extension/eve`: M Intelligence publishes its open-source packages under the `@mintelligence` npm scope. The first release under the new name is 0.4.0, the same code as `@eve-pdpa-extension/eve` 0.4.0. The old package stays on npm, deprecated, with a pointer to the new name.

## 0.5.0-rc.0

A pre-release on the `next` tag, to check publishing under the `@mintelligence` name before 0.5.0. `npm install` still gives 0.4.0; `npm install @mintelligence/eve-pdpa@next` gives this one.

- Health data (`HEALTH`, PDPA section 26) is read: `createPdpa` passes core's health word list, so a policy rule for `HEALTH`, or `onUnmapped`, applies to it. Audit events are `schemaVersion: "2.1"` (core).
- Religion, ethnicity, disability and criminal records (`RELIGION`, `ETHNICITY`, `DISABILITY`, `CRIMINAL_RECORD`, PDPA section 26) are read the same way: `createPdpa` passes core's word lists for them too.
- A blocked message names health data as `ข้อมูลสุขภาพ` / `health information`, religion as `ข้อมูลศาสนา` / `religious belief`, ethnicity as `ข้อมูลเชื้อชาติ` / `race or ethnic origin`, disability as `ข้อมูลความพิการ` / `a disability`, and a criminal record as `ข้อมูลประวัติอาชญากรรม` / `a criminal record`.

## 0.4.0

Built on core 0.3.0. No source in this package changed: it now depends on `@eve-pdpa-extension/core` `^0.3.0` instead of `^0.2.0`. This is a minor release, not a patch, because what an agent sees changes.

- **Breaking:** three new entity types, `PROMPTPAY`, `ADDRESS` and `PERSON_NAME`. A policy that does not name them, such as the one `eve add` writes, redacts them through `onUnmapped`, so names and postal addresses in a message are now hidden where 0.3.0 let them through: `ผมชื่อนายสมชาย ใจดี` reaches the model as `ผมชื่อ[ชื่อ]`. Name them in the policy to choose another action. The policy's `entitySet` is recorded in audit events and does not select detectors.
- **Fixed:** an email address followed by a question or exclamation mark, a possessive, or Markdown (`somchai@example.com?`, `somchai@example.com's`, `**somchai@example.com**`) was passed through unmasked. The bold case is the one a model writes in a reply.
- **Fixed:** a long run of digits and separators no longer takes seconds to scan.
- `eve add https://cdn.jsdelivr.net/npm/@eve-pdpa-extension/eve@0.4.0/r/pdpa.json --overwrite` installs this version. eve 0.3.0 stays on core 0.2.x.

## 0.3.0

Built on core 0.2.0. **For eve 1.5 and later 1.x.** eve 0.80.x stays on 0.2.0.

- **Breaking:** the `eve` peer dependency is `>=1.5.0 <2.0.0`, and `eve-pdpa-check` passes eve 1.5 and later 1.x instead of 0.80.x. Every masking path moved to eve 1.x's session events (stream v27).
- **Inbound:** besides the message, `context` and `title`, a send's `history` and `answerText` are masked, and so are the `history` and `title` of `from(address).create()`. Answers are `{ interactionId, optionId?, text? }` and eve's HTTP follow-up takes them as `answers`; their free text is masked as before.
- **pdpaHook** handles `delivery.consumed` (it reads the recorded parts, and any history the delivery brought) and `session.ended`. Its type is `HookDefinition<PdpaHookEvent>`; `PdpaHookEvent` is exported.
- **Outbound:** `content.completed` (the reply, narration and finished reasoning), `call.requested` and `call.progress` (tool labels and input), `interaction.opened` (prompt, title, choices and the gated call's input; a sign-in link is left as it is), `interaction.settled` (a typed answer shown back), and `turn.settled` and `session.ended` (error message and hint) are masked before the channel posts them.
- **Outbound:** streamed fragments (`content.delta`) are dropped, because a value split across two fragments cannot be found in either. Slack no longer shows "Writing a reply…" or live reasoning, and a Chat SDK channel with `streaming: true` posts the reply once, when it completes.
- **The adapter check is an allowlist.** Every handler on a channel's adapter must be one this package masks, drops, or knows to post only from the session record. Any other event, such as one a later eve adds, throws `ERR_PDPA_EVE_ADAPTER` when the channel is wrapped.
- **Cards built from the session record.** eve 1.x builds approval, question and task cards from the session record (`ctx.view`), which holds tokens, not their display form. Under a policy that tokenises, wrapping a channel with such handlers throws `ERR_PDPA_EVE_ADAPTER` unless `allowRawTokensInOutput: true`. A policy that only masks is not affected.
- `eve add https://cdn.jsdelivr.net/npm/@eve-pdpa-extension/eve@0.3.0/r/pdpa.json --overwrite` installs this version.

## 0.2.0

Built on core 0.2.0.

- **Breaking:** audit events are `schemaVersion: "2.0"` (core 0.2.0): `at` is now `timestamp`, and the scan event drops `skippedDetectors` and `prevHash`. This changes the NDJSON lines `createPdpa` writes to stdout by default; update log queries that read them.
- License plates, dates of birth and passport numbers are detected, through core. A policy that does not name them redacts them.
- `eve add https://cdn.jsdelivr.net/npm/@eve-pdpa-extension/eve@0.2.0/r/pdpa.json --overwrite` installs this version.
- Licensed under MIT instead of Apache-2.0, as the other M Intelligence open-source projects are. Versions already published stay under Apache-2.0. The package no longer ships a `NOTICE` file.
- The `eve` peer dependency is now `>=0.80.0 <0.81.0` instead of `*`. Only eve 0.80.x was ever supported; beside eve 1.x the package manager now warns or refuses at install, rather than the agent stopping only when it loads.

## 0.1.1

Install in three steps: `eve add`, four lines in `agent/agent.ts`, two keys. Everything from 0.1.0 is still there and works as before.

- `eve add https://cdn.jsdelivr.net/npm/@eve-pdpa-extension/eve@0.1.1/r/pdpa.json --overwrite` writes a policy, `agent/lib/pdpa.ts`, `agent/hooks/pdpa.ts` and a wrapped `agent/channels/eve.ts`. The package now ships that registry item in `r/`.
- `createPdpa({ policy })` in `@eve-pdpa-extension/eve/guard` builds the guard from the environment and returns `pdpa.channel`, `pdpa.model`, `pdpa.tool` and `pdpa.hook`, which call `withPdpaGuard`, `guardModel`, `withTokenResolution` and `pdpaHook` with it.
  - Keys from `PDPA_HMAC_KEY` and `PDPA_SESSION_KEY`; tokens in Upstash when `UPSTASH_REDIS_REST_*` or `KV_REST_API_*` is set (Upstash from the Vercel Marketplace sets the latter), with keys prefixed `pdpa-eve:`.
  - When `VERCEL_ENV` is `production`, a missing key or token store is a `PdpaConfigError` as the agent loads. Elsewhere it uses development keys and one memory store per process, and says so once.
  - Audit goes to stdout, one NDJSON line per event, unless you pass `onAudit`.
- `eve-pdpa-check [--production]`: a command that says whether every channel, the model and the hook are wrapped, eve is 0.80.x, and with `--production` the keys and a shared token store are set. It prints names, never values.
- `@eve-pdpa-extension/eve/guard` re-exports the types `PolicyInput`, `CompiledPolicy`, `AuditRecord`, `TokenStore` and `Guard`, so an agent does not need core as a direct dependency.

### Changed

- **`withPdpaGuard` now throws `ERR_PDPA_EVE_ADAPTER` for a channel from an eve it cannot mask.** A channel whose adapter posts only through events eve 0.80.x does not have — eve 1.0.0-rc.1 posts through `interaction.opened` and `interaction.settled` — used to be wrapped without complaint and post its replies unmasked. An agent on eve 1.0.0-rc.1 now stops when it loads instead. eve 0.80.x channels, and channels that post nothing, are not affected. `outbound: false` skips the check.

## 0.1.0

First release.

- `withPdpaGuard(channel, options)`: masks what a customer sends before eve records it or a model reads it, and what the channel posts back, for every eve channel — built-in or your own — by wrapping the channel's adapter. `outbound: false` turns the outbound side off.
- Answers to approvals and questions (`respond`, `inputResponses`) are masked like a message.
- `withTokenResolution(tool, options)`: gives a tool the real value behind a token, only for a purpose the policy allows. `withOutputGuard(tool, options)`: masks what a tool returns.
- `guardModel`, `guardContent`, `pdpaHook` and `derivePdpaSessionId` for model calls, content parts, observing a session, and the session id the guard keys tokens on.
- Known limits: the HTTP channel's NDJSON stream is not masked on the way out, and `reasoning.appended` is not masked. Both are in the README.
