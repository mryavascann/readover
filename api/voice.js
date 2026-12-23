import { createVoiceHandler } from '../server/voice.js'

export const config = { maxDuration: 60 }
export const POST = createVoiceHandler({ apiKey: process.env.SIGN_SPEAK_API_KEY, open: process.env.VOICE !== 'off' })
