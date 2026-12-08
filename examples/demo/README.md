# Live demo · หน้าทดลองใช้

https://eve-pdpa-extension.vercel.app

`@mintelligence/eve-pdpa-core` running in the browser, in 10 steps: the message's path, the detectors, the six actions, the policy file, tokens, hash, allowlist, audit, the browser guard and the stream guard. An 11th step talks to a real eve agent wrapped with `@mintelligence/eve-pdpa`, which lives in this app's [`agent/`](agent) folder. Built with Next.js and [Mintel UI](https://mintel-ui.vercel.app) components.

ไลบรารี core ตัวจริงทำงานในเบราว์เซอร์ 10 หน้า และหน้าที่ 11 คุยกับ eve agent ตัวจริงที่ห่อด้วย `@mintelligence/eve-pdpa` สร้างด้วย Next.js และ component ของ Mintel UI

- **Nothing leaves the browser, except on step 11.** Steps 1 to 10 run the guard in the page itself: no API routes, no analytics. Fonts are self-hosted by `next/font` at build time. Step 11 sends what the visitor types to the eve agent in `agent/`, which `withEve` (from `eve/next`) serves at `/eve/v1/*` on the same domain.
- **It uses core and the eve package from this repository**, built from source (`workspace:*`), so the demo always shows `main`.
- **The example policy** on the "กติกา" step is `examples/pdpa-policy.json`, imported at build time.

## Run it

From the repository root:

```bash
corepack pnpm install
corepack pnpm demo          # builds core and the eve package, then next dev on http://localhost:3000
```

Build it as Vercel does ([`vercel.json`](vercel.json)): `pnpm --filter @mintelligence/eve-pdpa-core build && pnpm --filter @mintelligence/eve-pdpa build && pnpm --filter @mintelligence/eve-pdpa-demo build`. To run the production build with the agent, also run `npx eve build` in this folder, then `npx next start`.

## Layout

| Path | What it is |
|---|---|
| `app/page.tsx` | Header, step navigation (`#s1`–`#s11`), theme switch |
| `components/demo/` | The 10 steps and the shared pieces (marked text, what the AI sees). Steps 9 and 10 (browser guard, stream guard) are in `steps-release03.tsx`, step 11 (the eve agent) in `step-agent.tsx` |
| `components/ui/` | Mintel UI components, installed with `npx shadcn add @mintel/<name>` |
| `lib/pdpa.ts` | Labels per data type, the guard set-up, lining output up with the original |
| `agent/` | The eve agent of step 11: [`examples/pdpa-agent`](../pdpa-agent) plus the `demo` channel (below) |
| `app/globals.css` | The Mintel theme (`@mintel/mintel-theme`) and the highlight colours |

To add a Mintel UI component: `cd examples/demo && npx shadcn@latest add @mintel/<name>`, then `pnpm exec biome check --write .` from the root.

## The agent (step 11)

`agent/` is the [`examples/pdpa-agent`](../pdpa-agent) agent, built from this repository's packages, plus one channel, [`agent/channels/demo.ts`](agent/channels/demo.ts). For each message it returns what every layer saw:

| Field | What it is |
|---|---|
| `recorded` | the message as eve recorded it, which is what the model reads |
| `calls` | tool calls as the model wrote them |
| `tool` | what `otp_send` received, after `pdpa.tool()` resolved the token |
| `modelReply` | the reply as the model wrote it |
| `reply` | the reply this channel posts, masked by `withPdpaGuard` on the way out |
| `blocked` | instead of the rest, when the guard stopped the message before eve |

`POST /eve/v1/demo/chat` with `{ conversationId, message }`. Each IP gets 30 messages an hour, each conversation 12, and a message up to 500 characters.

Vercel project `eve-pdpa-extension`, Root Directory `examples/demo`. Environment:

| Variable | Value |
|---|---|
| `PDPA_HMAC_KEY`, `PDPA_SESSION_KEY` | two different secrets: `openssl rand -hex 32` |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | from Upstash for Redis (Vercel Marketplace): the token store, and the demo's short-lived results |
| `AI_GATEWAY_API_KEY` | an AI Gateway key with a spending limit |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1`, so Vercel uses the pnpm version in `package.json` |

Locally, `next dev` starts the agent too. Without keys and a store it uses development keys and memory, and says so; set `AI_GATEWAY_API_KEY` (or run `npx eve link`) for the model.
