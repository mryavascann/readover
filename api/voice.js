import { budgetFrom } from '../server/gate.js'
import { createVoiceHandler } from '../server/voice.js'

export const config = { maxDuration: 60 }
export const POST = createVoiceHandler({ apiKey: process.env.SIGN_SPEAK_API_KEY, budget: budgetFrom(process.env), open: process.env.VOICE !== 'off' })
