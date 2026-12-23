import { budgetFrom } from '../server/gate.js'
import { createSessionHandler } from '../server/session.js'

export const config = { maxDuration: 30 }
export const POST = createSessionHandler({ apiKey: process.env.SIGN_SPEAK_API_KEY, budget: budgetFrom(process.env), open: process.env.VOICE !== 'off' })
