import { budgetFrom } from '../server/gate.js'
import { createKeyHandler } from '../server/key.js'

export const config = { maxDuration: 30 }
export const POST = createKeyHandler({ apiKey: process.env.SIGN_SPEAK_API_KEY, budget: budgetFrom(process.env), open: process.env.VOICE !== 'off' })
export const GET = POST
