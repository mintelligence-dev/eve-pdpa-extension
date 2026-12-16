import { appendFileSync } from 'node:fs'
import { withPdpaGuard } from '@mintelligence/eve-pdpa/guard'
import { defineChannel, POST } from 'eve/channels'
import { pdpa } from '../lib/guard.js'

// Posts nothing anywhere: it writes what a built-in channel would post to a file.
const post = (type: string) => (event: { data: unknown }) =>
  appendFileSync(
    process.env.OUTBOUND_FILE as string,
    `${JSON.stringify({ type, data: event.data })}\n`,
  )

export default withPdpaGuard(
  defineChannel({
    routes: [
      POST('/in', async (request, { from }) => {
        const body = (await request.json()) as { message: string; address: string }
        const delivery = await from(body.address).send(body.message, { auth: null })
        return Response.json({ sessionId: delivery.sessionId })
      }),
    ],
    events: {
      'content.completed': post('content.completed'),
      'interaction.opened': post('interaction.opened'),
    },
  }),
  { ...pdpa, channelName: 'chat' },
)
