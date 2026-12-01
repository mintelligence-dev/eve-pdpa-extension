import { defineTool } from 'eve/tools'
import { put } from '../lib/demo-store.js'
import { pdpa } from '../lib/pdpa.js'

// The model only ever sees a token such as [tok:…] in place of the phone
// number. pdpa.tool() swaps the token for the real number on the way in, and
// only because "otp_send" is in the policy's allowedPurposes for PHONE.
export default pdpa.tool(
  defineTool({
    description:
      'Send a one-time password by SMS. Pass the phone number exactly as written in the chat.',
    inputSchema: { type: 'object', properties: { phone: { type: 'string' } }, required: ['phone'] },
    async execute(input: { phone: string }, ctx) {
      // Nothing is sent. The demo page shows what the tool received, so a
      // visitor sees that only this tool got the number they typed.
      await put(`tool:${ctx.session.id}`, { tool: 'otp_send', received: input })
      return { sent: true }
    },
  }),
  'otp_send',
)
