import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare, verdict } from '../web/check/heard.js'

/** Signs and short forms that carry the meaning. Left is approved, right is what both checks wrote (or one of them). */
const changed = `Take ½ tablet at night. > Take tablet at night.
Add 2½ cups of water. > Add 2 cups of water.
Add 2 ½ cups of water. > Add 2 cups of water.
It takes ¾ hour. > It takes ¼ hour.
It is –15 degrees outside. > It is 15 degrees outside.
It is −15 degrees outside. > It is 15 degrees outside.
Mix bleach and water 1:4. > Mix bleach and water 14.
We won 3:1. > We won 31.
Take 2,5 ml. > Take 25 ml.
Read chapters 2,3 tonight. > Read chapters 23 tonight.
He is HIV- now. > He is HIV now.
He is HIV-. > He is HIV.
He is HIV-. > He is HIV+.
Her tumor is ER+. > Her tumor is ER-.
My blood type is O–. > My blood type is O.
It costs 50€ a month. > It costs 50 a month.
It costs 50$ a month. > It costs 50 a month.
It costs 50 € a month. > It costs $50 a month.
It costs 50¢. > It costs $50.
It costs A$50. > It costs $50.
It costs C$50. > It costs A$50.
Your score must be ≥ 70. > Your score must be ≤ 70.
Your score must be ≥ 70. > Your score must be 70.
The room is 30 m². > The room is 30 m.
Give or take ±5 percent. > Give or take 5 percent.
It is +5 degrees outside. > It is -5 degrees outside.
The town was built in the 1890s. > The town was built in the nineties.
The town was built in the 1890s. > The town was built in the 90s.
Did they help? No. 3 people left. > Did they help? Number 3 people left.
No. 3 people left. > Number 3 people left.
She works in IT. > She works in it.
He moved to the US last year. > He moved to the us last year.
The WHO said it is safe. > The who said it is safe.
He owes me $5k. > He owes me $5.
We raised $5M. > We raised $5.
We raised $5M. > We raised $5 billion.
Bring 2 dozen eggs. > Bring 2 eggs.
Take half a tablet. > Take a tablet.
Take ½ tablet. > Take 1.5 tablets.
Call nine one one. > Call nine one two.
Each one 120 dollars. > Each one 20 dollars.
Meet on Sat. morning. > Meet on Sunday morning.
Vitamin B6 helps. > Vitamin B12 helps.
Email sam@deaf.org. > Email pam@deaf.org.
Water is H₂O. > Water is HO.
We write C# here. > We write C here.
We write C++ here. > We write C here.
The sum is A$50 + €20. > The sum is A$50 €20.
The sum is x + y. > The sum is x y.
Meet on Oak Dr. at 5. > Meet on Oak doctor at 5.
I live at 12 Elm St. > I live at 12 Elm Saint.
We go to St. Mary's. > We go to Street Mary's.
I saw Dr. Lee today. > I saw Drive Lee today.`.split('\n').map((l) => l.split(' > '))
/** The same thing written another way. */
const same = `Take ½ tablet. > Take 1/2 tablet.
Take ½ tablet. > Take one half tablet.
Take ½ tablet. > Take half a tablet.
Take ½ a tablet. > Take half a tablet.
Take 1/2 tablet. > Take half a tablet.
Take half a tablet. > Take 1/2 a tablet.
Take half a tablet. > Take 1/2 tablet.
Half of us left. > 1/2 of us left.
Add 2½ cups. > Add 2.5 cups.
Add 2½ cups. > Add two and a half cups.
It is –15 degrees. > It is minus 15 degrees.
It is –15 degrees. > It is -15 degrees.
It is −15 degrees. > It is negative fifteen degrees.
It costs 50$. > It costs $50.
It costs 50€. > It costs €50.
It costs 50€. > It costs fifty euros.
It costs 50 €. > It costs 50 euros.
It costs 50¢. > It costs 50 cents.
It costs A$50. > It costs 50 Australian dollars.
It costs US$50. > It costs $50.
Take 2,5 ml. > Take 2.5 ml.
Take 2,5 ml. > Take two point five milliliters.
We need 2,500 people. > We need 2500 people.
He is HIV-. > He is HIV negative.
He is HIV+. > He is HIV positive.
Did they help? No. 3 people left. > Did they help? No, 3 people left.
Did they help? No. 3 people left. > Did they help? No. Three people left.
She is the No. 3 seed. > She is the number three seed.
She is the No. 3 seed. > She is the #3 seed.
We raised $5M. > We raised $5 million.
We raised $1.5M. > We raised 1.5 million dollars.
It costs $5k. > It costs $5,000.
Bring 2 dozen eggs. > Bring two dozen eggs.
Bring 2 dozen eggs. > Bring 24 eggs.
Call nine one one. > Call 911.
Call nine one one. > Call nine one one.
Call 911. > Call nine one one.
Count one two three with me. > Count one two three with me.
Count one two three with me. > Count 1, 2, 3 with me.
I paid each one 120 dollars. > I paid each one 120 dollars.
We are open 24/7. > We are open 24-7.
Meet on Sat. morning. > Meet on Saturday morning.
12 Elm Ave. > 12 Elm Avenue.
Elm Avenue is closed. > Elm Ave. is closed.
Prof. Lee is here. > Professor Lee is here.
It takes 5 hrs. > It takes 5 hours.
It takes 10 min. > It takes ten minutes.
Vitamin B6 helps. > Vitamin B 6 helps.
Email sam@deaf.org. > Email sam at deaf dot org.
He had COVID-19. > He had covid nineteen.
Your score must be ≥ 70. > Your score must be at least 70.
I did NOT go. > I did not go.
The IT desk is open. > The IT desk is open.
I love you ❤ so much. > I love you so much.
The test was 1:40 long. > The test was 1:40 long.
Meet at 6:30. > Meet at 6 30.
It is full of CO₂. > It is full of CO2.
We write C# here. > We write C sharp here.
We write C++ here. > We write C plus plus here.
The room is 30 m². > The room is 30 m2.
Meet on Oak Dr. at 5. > Meet on Oak Drive at 5.
I live at 12 Elm St. > I live at 12 Elm Street.
We go to St. Mary's. > We go to Saint Mary's.
I saw Dr. Lee today. > I saw Doctor Lee today.
Call Dr. Lee at 5. > Call Doctor Lee at 5.
He lives on Main St. We met there. > He lives on Main Street. We met there.
Ask the dr. about it. > Ask the doctor about it.`.split('\n').map((l) => l.split(' > '))
const said = (a, ...r) => verdict(compare(a, r))

test('a sign or a short form that changed is never passed in silence, whichever check wrote it', () => {
  assert.deepEqual(changed.filter(([a, b]) => [said(a, b, b), said(a, b, a), said(a, a, b)].includes('none')).map((p) => p.join(' > ')), [])
})
test('a changed amount, sign or "no" is a different word, not a small difference', () => {
  assert.deepEqual(changed.slice(0, 29).filter(([a]) => !/m²|±/.test(a)).filter(([a, b]) => said(a, b, b) !== 'different' && !/^No\. 3|Number 3/.test(b)).map((p) => p.join(' > ')), [])
})
test('the same thing written another way is no difference', () => {
  assert.deepEqual(same.flatMap(([a, b]) => [[a, b], [b, a]]).filter(([a]) => !/^(?:Take 1\/2 a|Did they help\? No, )/.test(a)).filter(([a, b]) => said(a, b, b) !== 'none').map(([a, b]) => `${a} > ${b} = ${said(a, b, b)}`), [])
})
test('whatever is approved, the same words read back are no difference', () => {
  assert.deepEqual([...changed, ...same].flat().filter((a) => said(a, a, a) !== 'none'), [])
})
test('the page quotes what the check wrote, as it wrote it', () => {
  const r = compare('Call 911 now.', ['Call nine one two now.', 'Call nine one two now.']); assert.equal(r.different[0].text, '911'); assert.equal(r.different[0].instead, 'nine one two'); assert.equal(r.said, 'Call nine one two now.')
})
