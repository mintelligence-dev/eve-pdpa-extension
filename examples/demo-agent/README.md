# Agent behind the live demo

The eve agent the demo's "คุยกับ agent" step talks to. It is [`examples/pdpa-agent`](../pdpa-agent) built from this repository's packages, plus one channel, [`agent/channels/demo.ts`](agent/channels/demo.ts), that returns what each layer saw for every message:

| Field | What it is |
|---|---|
| `recorded` | the message as eve recorded it, which is what the model reads |
| `calls` | tool calls as the model wrote them |
| `tool` | what `otp_send` received, after `pdpa.tool()` resolved the token |
| `modelReply` | the reply as the model wrote it |
| `reply` | the reply this channel posts, masked by `withPdpaGuard` on the way out |
| `blocked` | instead of the rest, when the guard stopped the message before eve |

`POST /eve/v1/demo/chat` with `{ conversationId, message }`. Browsers may call it only from `DEMO_ORIGINS`. Each IP gets 30 messages an hour, each conversation 12, and a message up to 500 characters.

## Deploy

A Vercel project with Root Directory `examples/demo-agent` (`vercel.json` builds core and the eve package first). Environment:

| Variable | Value |
|---|---|
| `PDPA_HMAC_KEY`, `PDPA_SESSION_KEY` | two different secrets: `openssl rand -hex 32` |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | from Upstash for Redis (Vercel Marketplace): the token store, and the demo's short-lived results |
| `AI_GATEWAY_API_KEY` | an AI Gateway key with a spending limit |
| `DEMO_ORIGINS` | the demo's origin, e.g. `https://eve-pdpa-extension.vercel.app` (comma-separated for more) |
| `ENABLE_EXPERIMENTAL_COREPACK` | `1`, so Vercel uses the pnpm version in `package.json` |

The demo (`examples/demo`) needs `NEXT_PUBLIC_AGENT_URL` set to this project's URL at build time.

Locally: `pnpm --filter @eve-pdpa-extension/agent-demo dev`, with `AI_GATEWAY_API_KEY` and `DEMO_ORIGINS=http://localhost:3000` set. Without keys and a store it uses development keys and memory, and says so.
