# Live demo · หน้าทดลองใช้

https://eve-pdpa-extension.vercel.app

`@eve-pdpa-extension/core` running in the browser, in 10 steps: the message's path, the detectors, the six actions, the policy file, tokens, hash, allowlist, audit, the browser guard and the stream guard. An 11th step talks to a real eve agent wrapped with `@eve-pdpa-extension/eve` ([`examples/demo-agent`](../demo-agent)). Built with Next.js and [Mintel UI](https://mintel-ui.vercel.app) components.

ไลบรารี core ตัวจริงทำงานในเบราว์เซอร์ 10 หน้า และหน้าที่ 11 คุยกับ eve agent ตัวจริงที่ห่อด้วย `@eve-pdpa-extension/eve` สร้างด้วย Next.js และ component ของ Mintel UI

- **Nothing leaves the browser, except on step 11.** It is a static export (`output: 'export'`): no server, no API routes, no analytics. Fonts are self-hosted by `next/font` at build time. Step 11 sends what the visitor types to the agent at `NEXT_PUBLIC_AGENT_URL`, set at build time; without it the step says it is not set up.
- **It uses core from this repository**, built from source (`workspace:*`), so the demo always shows `main`.
- **The example policy** on the "กติกา" step is `examples/pdpa-policy.json`, imported at build time.

## Run it

From the repository root:

```bash
corepack pnpm install
corepack pnpm demo          # builds core, then next dev on http://localhost:3000
```

Build the static site as Vercel does (`vercel.json`): `pnpm --filter @eve-pdpa-extension/core build && pnpm --filter @eve-pdpa-extension/demo build`, output in `examples/demo/out`.

## Layout

| Path | What it is |
|---|---|
| `app/page.tsx` | Header, step navigation (`#s1`–`#s11`), theme switch |
| `components/demo/` | The 10 steps and the shared pieces (marked text, what the AI sees). Steps 9 and 10 (browser guard, stream guard) are in `steps-release03.tsx`, step 11 (the eve agent) in `step-agent.tsx` |
| `components/ui/` | Mintel UI components, installed with `npx shadcn add @mintel/<name>` |
| `lib/pdpa.ts` | Labels per data type, the guard set-up, lining output up with the original |
| `app/globals.css` | The Mintel theme (`@mintel/mintel-theme`) and the highlight colours |

To add a Mintel UI component: `cd examples/demo && npx shadcn@latest add @mintel/<name>`, then `pnpm exec biome check --write .` from the root.
