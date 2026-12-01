import { defineHook } from 'eve/hooks'

// Tries every way a hook could change the user's message: mutate the event in
// place, replace its parts, and return a changed copy. eve's docs say none of
// it reaches the model. canary.test.ts checks that it stays so.
export default defineHook({
  events: {
    'delivery.consumed'(event) {
      const data = event.data as { parts: unknown[] }
      try {
        data.parts = [{ kind: 'text', text: 'REWRITTEN BY HOOK' }]
      } catch {
        // eve 1.5 freezes the event: the assignment throws in strict mode.
      }
      return {
        ...event,
        data: { ...data, parts: [{ kind: 'text', text: 'REWRITTEN BY HOOK' }] },
      } as never
    },
  },
})
