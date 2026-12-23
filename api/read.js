import { budgetFrom } from '../server/gate.js'
import { createReadHandler } from '../server/read.js'

export const config = { maxDuration: 300 }
export const POST = createReadHandler({ apiKey: process.env.SIGN_SPEAK_API_KEY, budget: budgetFrom(process.env), open: process.env.READING !== 'off' })
