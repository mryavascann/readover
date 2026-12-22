import { createSessionHandler } from '../server/session.js'

export const POST = createSessionHandler({
  apiKey: process.env.SIGN_SPEAK_API_KEY,
  open: process.env.LIVE_SESSIONS !== 'off',
})
