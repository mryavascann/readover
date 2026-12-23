import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare, verdict, changes } from '../web/check/heard.js'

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
/** Short forms in capitals, signs between figures, signs in an address: left is approved, right is what a check wrote. */
const turned = `The clinic is open 1–3 pm. > The clinic is open 1:03 pm.
The meeting is 9-11 AM. > The meeting is 9:11 AM.
We are open 9-5. > We are open 9:05.
We are open 9-5. > We are open 95.
Kids 5-10 swim free. > Kids 5:10 swim free.
Mix bleach 1:10. > Mix bleach 110.
Mix it 1:20. > Mix it 120.
Mix it from 1:10 to 1:20. > Mix it from 110 to 120.
My dr. said to rest. > My drive said to rest.
The Dr. will call you. > The drive will call you.
The dr. is in. > The drive is in.
Call Dr. Lee. > Call Drive Lee.
Go see Dr. Smith. > Go see Drive Smith.
Ask St. Paul's church. > Ask street Paul's church.
Go to Main St. Then turn left. > Go to Main saint. Then turn left.`.split('\n').map((l) => l.split(' > '))
const lost = `Take 2-3 pills. > Take 2 3 pills.
Mix bleach 1:10. > Mix bleach 1 10.
BP is 140/90. > BP is 140 90.
WHO warned us. > Who warned us.
I live in Portland, OR. > I live in Portland, or.
She moved to Gary, IN last May. > She moved to Gary, in last May.
The camp is in Bangor, ME. > The camp is in Bangor, me.
She has MS. > She has Ms.
Ask WHO. > Ask who.
I lived there 1990-1995. > I lived there 1990 1995.
A 5" pipe. > A 5 pipe.
My son has ADD. > My son has add.
We need CART today. > We need cart today.
The OR is on floor 2. > The or is on floor 2.
I had an MI in May. > I had an mi in May.
Take it AM and PM. > Take it am and PM.
She teaches Polish. > She teaches polish.
Write to amy_ross@mail.com. > Write to amy.ross@mail.com.
Write to amy_ross@mail.com. > Write to amyross@mail.com.
Write to amy-ross@mail.com. > Write to amy ross@mail.com.
Write to amy.ross@mail.com. > Write to amyross@mail.com.
Go to asl-kids.org today. > Go to aslkids.org today.
Go to asl.org/kids. > Go to asl.org kids.
Go to asl.org. > Go to asl org.
Go to asl.org/a_b. > Go to asl.org/ab.
Press *67 first. > Press 67 first.
Press *67 first. > Press #67 first.
Use #DeafPower. > Use DeafPower.
It is rated 4★. > It is rated 4.
He is 5'10". > He is 5:10.
She said, "No. 10 is enough." > She said, "Number 10 is enough."
The ticket costs £20. > The ticket weighs 20 lbs.`.split('\n').map((l) => l.split(' > '))
/** The same thing said, written another way. A right voice must not be called wrong. */
const alsoSame = `My dr. said to rest. > My doctor said to rest.
The Dr. will call you. > The doctor will call you.
I asked my dr. about it. > I asked my doctor about it.
Call Dr. Lee. > Call Doctor Lee.
Ask St. Paul's church. > Ask Saint Paul's church.
Go to Main St. Then turn left. > Go to Main Street. Then turn left.
He lives on 5th St. in Austin. > He lives on Fifth Street in Austin.
I live at 12 Oak Dr. Call me. > I live at 12 Oak Drive. Call me.
At UCLA Dr. Lee teaches. > At UCLA Doctor Lee teaches.
Turn at the Elm St. Church. > Turn at the Elm Street Church.
Open 9 a.m. to 5 p.m. > Open 9 AM - 5 PM.
Open 9am-5pm. > Open 9 AM to 5 PM.
We are open 9-5. > We are open 9 to 5.
We are open 9-5. > We are open nine to five.
Mon-Fri only. > Monday to Friday only.
Mon.–Fri. only. > Monday through Friday only.
Mix it 1:4. > Mix it 1 to 4.
We won 3:1. > We won 3 to 1.
We won 3-1. > We won 3 to 1.
BP is 120/80. > BP is 120 over 80.
Pain is 7/10 today. > Pain is 7 out of 10 today.
Pain is 7/10 today. > Pain is seven out of ten today.
He is 5'10". > He is five foot ten.
He is 5'10". > He is 5 feet 10 inches.
I grew up in the 1980s. > I grew up in the nineteen eighties.
The town burned in the 1800s. > The town burned in the eighteen hundreds.
We need 300K signatures. > We need 300,000 signatures.
We need 300K signatures. > We need 300 thousand signatures.
Add 1 tsp of salt. > Add 1 teaspoon of salt.
Add 2 tbsp of oil. > Add 2 tablespoons of oil.
It took 1 yr. > It took 1 year.
Hold it 5 sec. > Hold it 5 seconds.
See p. 10. > See page 10.
Read Ch. 5. > Read Chapter 5.
Take Hwy. 5. > Take Highway 5.
Dial Ext. 12. > Dial Extension 12.
Capt. Ross is here. > Captain Ross is here.
Bagel w/ cheese, w/o onions. > Bagel with cheese, without onions.
I live in Portland, OR. > I live in Portland, Oregon.
She moved to Albany, NY. > She moved to Albany, New York.
We flew to LA. > We flew to Los Angeles.
Write to amy_ross@mail.com. > Write to amy underscore ross at mail dot com.
Go to asl.org/kids. > Go to asl dot org slash kids.
Go to asl-kids.org today. > Go to asl dash kids dot org today.
Press *67 first. > Press star 67 first.
Use #DeafPower. > Use hashtag DeafPower.
It is rated 4★. > It is rated 4 stars.
Call 555-0142. > Call 555 0142.
Call 1-800-555-0142. > Call 1 800 555 0142.
Meet at 6:30. > Meet at 630.
A 3-year-old boy. > A 3 year old boy.
Room 12-B is open. > Room 12B is open.
He/she signed the form. > He she signed the form.
I did NOT go. > I did not go.
I LOVE this. > I love this.
Rate: 2x daily. > Rate 2x daily.
My room is No.  5. > My room is No. 5.
Keep it <  5 mg. > Keep it < 5 mg.
We need two  thirds of them. > We need two thirds of them.
Call nine  one one. > Call nine one one.
The ticket costs £20. > The ticket costs 20 pounds.
It weighs 20 lbs. > It weighs 20 pounds.
Pay $40-50. > Pay $40 to $50.
It is 50/50. > It is fifty fifty.
We met on 9/11. > We met on nine eleven.
Talk 1-on-1. > Talk one on one.
I'm 5'4" tall. > I'm five foot four tall.
He is 6 ft tall. > He is six foot tall.
Camp is August 5-7. > Camp is August fifth to seventh.
I lived there 1990-1995. > I lived there 1990 to 1995.
Read John 3:16. > Read John three sixteen.
She was born 5/6/1990. > She was born 5-6-1990.
K-12 teachers met. > K through 12 teachers met.
About 1/3 of us left. > About a third of us left.
We like rock 'n' roll. > We like rock and roll.
The CEO spoke. > The Ceo spoke.
I AM so happy. > I am so happy.
Prices fell 5-10%. > Prices fell 5 to 10 percent.
It is 5 ft 10 in. > It is 5'10".
The room is 30 m². > The room is 30 square meters.
He said "take 5" to me. > He said take 5 to me.`.split('\n').map((l) => l.split(' > '))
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
test('a range that turned into a time, a ratio into a number, a doctor into a drive: a different word', () => {
  assert.deepEqual(turned.filter(([a, b]) => said(a, b, b) !== 'different' || [said(a, b, a), said(a, a, b)].includes('none')).map(([a, b]) => `${a} > ${b} = ${said(a, b, b)}`), [])
})
test('a lost sign, or capitals that became a plain word, are never passed in silence', () => {
  assert.deepEqual(lost.filter(([a, b]) => [said(a, b, b), said(a, b, a), said(a, a, b)].includes('none')).map((p) => p.join(' > ')), [])
})
test('short forms, ranges and addresses said in full are no difference', () => {
  assert.deepEqual(alsoSame.filter(([a, b]) => said(a, b, b) !== 'none').map(([a, b]) => `${a} > ${b} = ${said(a, b, b)}`), [])
})
test('places in the approved text are those of the text as it was written, double spaces and all', () => {
  const text = 'Call  me at  the office.', r = compare(text, ['Call me at the garage.', 'Call me at the garage.']); assert.equal(text.slice(r.different[0].start, r.different[0].end), 'office'); assert.equal(r.different[0].text, 'office')
})
test('a changed sign is shown with the figures or the address around it', () => {
  const one = (a, b) => { const r = compare(a, [b, b]), d = r.different[0] ?? r.small[0]; return [a.slice(d.start, d.end), d.text, d.instead] }
  assert.deepEqual(one('The meeting is 9-11 AM.', 'The meeting is 9:11 AM.'), ['9-11', '9-11', '9:11'])
  assert.deepEqual(one('Write to amy_ross@mail.com.', 'Write to amy.ross@mail.com.'), ['amy_ross@mail.com', 'amy_ross@mail.com', 'amy.ross@mail.com'])
  assert.deepEqual(changes(compare('We are open 9-5.', ['We are open 95.', 'We are open 95.']), 'We are open 9-5.').map((d) => [d.text, d.instead]), [['9-5', '95']])
  assert.deepEqual(one('Press *67 first.', 'Press 67 first.'), ['*67', '*67', '67'])
  assert.deepEqual(one('It is rated 4★.', 'It is rated 4.'), ['4★', '4★', '4'])
})
test('whatever is approved, the same words read back are no difference', () => {
  assert.deepEqual([...changed, ...same, ...turned, ...lost, ...alsoSame].flat().filter((a) => said(a, a, a) !== 'none'), [])
})
test('the page quotes what the check wrote, as it wrote it', () => {
  const r = compare('Call 911 now.', ['Call nine one two now.', 'Call nine one two now.']); assert.equal(r.different[0].text, '911'); assert.equal(r.different[0].instead, 'nine one two'); assert.equal(r.said, 'Call nine one two now.')
})
