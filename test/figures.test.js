import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare, verdict } from '../web/check/heard.js'
import { inWords } from '../web/check/ways.js'

/** Every way of writing an amount next to what it means. Two amounts that mean different things must never pass as the same, however alike their figures are. */
const all = []
const add = (means, ...ways) => { for (const w of ways) all.push([means, w]) }
for (const n of [2, 3, 4, 7, 12, 14, 15, 34, 40, 47, 50, 115, 340, 472, 911, 930, 1015, 1890, 1990, 2020]) add(`n ${n}`, String(n), ...(n < 1000 ? [inWords(n)] : [n.toLocaleString('en-US')]))
for (const n of [2, 5, 15, 40]) add(`n -${n}`, `-${n}`, `minus ${inWords(n)}`)
for (const n of [4, 15, 40, 911]) {
  add(`USD ${n}`, `$${n}`, `${n} dollars`); add(`EUR ${n}`, `€${n}`); add(`GBP ${n}`, `£${n}`); add(`TRY ${n}`, `₺${n}`); add(`percent ${n}`, `${n}%`, `${inWords(n)} percent`)
}
add('USD 3.5', '$3.50', 'three dollars and fifty cents'); add('n 2.5 million', '2.5 million'); add('EUR 2.5 million', '€2.5 million'); add('USD 2.5 million', '$2.5 million')
for (const [w, v] of [['1/2', 'one half'], ['3/4', 'three quarters'], ['1/4', 'one quarter'], ['9/11', '9/11']]) add(`part ${w}`, w, v)
add('n 2.5', '2.5', '2 1/2', 'two and a half', 'two point five'); add('n 14.7', '14.7'); add('n 3.75', '3 3/4', 'three and three quarters')
for (const n of [1800, 1890, 1900, 1990, 2020]) add(`years ${n}`, `the ${n}s`, `the ${n}'s`)
for (const [n, w] of [[4, 'fourth'], [15, 'fifteenth'], [40, 'fortieth']]) add(`place ${n}`, `${n}th`, w)
add('code 0472', '0472'); add('code 02139', '02139'); add('n 2139', '2139'); add('long 1', '12345678901234567'); add('long 2', '12345678901234568'); add('phone', '555-0142', '5550142')

const wrap = [(x) => `Write down ${x} for me.`, (x) => `The answer was ${x}, she said.`, (x) => `It says ${x}`]
const pairs = (keep, bad) => all.flatMap(([m, a]) => all.filter(([k, b]) => a !== b && keep(m, k)).filter(([, b]) => wrap.some((s) => bad(verdict(compare(s(a), [s(b), s(b)]))))).map(([, b]) => `${a} > ${b}`))

test('two amounts that mean different things never pass as the same', () => assert.deepEqual(pairs((m, k) => m !== k, (v) => v === 'none'), []))
test('one amount written in two ways is no difference', () => {
  const day = (p) => /^[13]\/[24] >/.test(p) // "It says 3/4" can be the fourth of March: a small thing, unless the words around it settle it
  assert.deepEqual(pairs((m, k) => m === k, (v) => v !== 'none').filter((p) => !day(p)), []); assert.deepEqual(pairs((m, k) => m === k, (v) => v !== 'none' && v !== 'small'), [])
  for (const [a, b] of [['3/4', 'three quarters'], ['1/2', 'one half']]) { const s = wrap[1]; assert.equal(verdict(compare(s(a), [s(b), s(b)])), 'none') }
})
