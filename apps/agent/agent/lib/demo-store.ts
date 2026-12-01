/**
 * What the demo page shows besides the reply: the masked reply the channel
 * would post, and what the tool received. Kept for ten minutes in the same
 * Upstash database as the tokens (KV_REST_API_* or UPSTASH_REDIS_REST_*), or
 * in memory when neither is set (eve dev).
 */

const TTL_SECONDS = 600

const url = () => process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
const token = () => process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN

const memory = new Map<string, { value: string; until: number }>()

async function command(args: (string | number)[]): Promise<unknown> {
  const base = url()
  const auth = token()
  if (!base || !auth) return undefined
  const res = await fetch(base, {
    method: 'POST',
    headers: { authorization: `Bearer ${auth}`, 'content-type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!res.ok) throw new Error(`demo store: ${res.status}`)
  return ((await res.json()) as { result?: unknown }).result
}

const remote = () => Boolean(url() && token())

export async function put(key: string, value: unknown): Promise<void> {
  const text = JSON.stringify(value)
  if (remote()) {
    await command(['SET', `pdpa-demo:${key}`, text, 'EX', TTL_SECONDS])
    return
  }
  memory.set(key, { value: text, until: Date.now() + TTL_SECONDS * 1000 })
}

export async function take<T>(key: string): Promise<T | undefined> {
  let text: string | undefined
  if (remote()) {
    const got = await command(['GETDEL', `pdpa-demo:${key}`])
    text = typeof got === 'string' ? got : undefined
  } else {
    const entry = memory.get(key)
    memory.delete(key)
    text = entry && entry.until > Date.now() ? entry.value : undefined
  }
  return text === undefined ? undefined : (JSON.parse(text) as T)
}

/** Adds one to a counter that expires after `seconds`, and returns the new count. */
export async function count(key: string, seconds: number): Promise<number> {
  if (remote()) {
    const n = Number(await command(['INCR', `pdpa-demo:${key}`]))
    if (n === 1) await command(['EXPIRE', `pdpa-demo:${key}`, seconds])
    return n
  }
  const entry = memory.get(key)
  const n = entry && entry.until > Date.now() ? Number(entry.value) + 1 : 1
  memory.set(key, { value: String(n), until: entry?.until ?? Date.now() + seconds * 1000 })
  return n
}
