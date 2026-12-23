import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compare, verdict } from '../web/check/heard.js'

const pairs = (t) => t.trim().split('\n').map((l) => l.split(' > '))
const said = (a, ...r) => verdict(compare(a, r))

/** The voice said it right; the check only wrote it down in another way. */
const right = pairs(`It costs $1.50. > It costs one dollar and fifty cents.
It costs $1. > It costs one dollar.
It costs $1.25 a page. > It costs a dollar twenty-five a page.
It costs $3.50. > It costs three fifty.
Only 1% signed. > Only one percent signed.
Prices rose 0.5%. > Prices rose point five percent.
We are open 9:00-5:00. > We are open 9:00 to 5:00.
We are open 9:00–5:00. > We are open 9 to 5.
We are open 9:00-5:00. > We are open nine to five.
Lunch is at 11:30. > Lunch is at eleven thirty.
Lunch is 11:30 to 12:15. > Lunch is eleven thirty to twelve fifteen.
The 12:30 class is full. > The twelve thirty class is full.
The 2:30 slot is open. > The two thirty slot is open.
The bus leaves at 10:05. > The bus leaves at ten oh five.
The bus leaves at 1:15. > The bus leaves at one fifteen.
The 1:45 bus is late. > The one forty-five bus is late.
Meet me at 1:10. > Meet me at one ten.
Come Mar. 5. > Come March 5th.
Come Jun. 5. > Come June 5.
Come Jul. 4. > Come July 4th.
Come Sep. 9. > Come September ninth.
Log in to the site. > Log into the site.
Log into the site. > Log in to the site.
Hold on to it. > Hold onto it.
Use your login. > Use your log in.
Maybe we can go. > May be we can go.
Stay for a while. > Stay for awhile.
It is due 12/5. > It is due December 5th.
It is due 12/15/2026. > It is due December 15, 2026.
It is due December 15. > It is due 12/15.
Come at 8 PM ET. > Come at 8 PM Eastern Time.
It needs 16 GB. > It needs sixteen gigabytes.
It needs 60 Hz. > It needs sixty hertz.
It needs 40 W. > It needs forty watts.
It needs 20 L. > It needs twenty liters.
It needs 5 g. > It needs five grams.
It hits 90 dB. > It hits ninety decibels.
It is 6 in. long. > It is six inches long.
Min. age is 18. > Minimum age is 18.
Max. 20 people. > Maximum 20 people.
Wait 5 min. here. > Wait five minutes here.
See Sec. 504. > See section 504.
See § 504. > See section 504.
Go to 12 Elm Ln. today. > Go to 12 Elm Lane today.
Go to 12 Elm Ct. today. > Go to 12 Elm Court today.
Meet in Bldg. 5. > Meet in building 5.
Add 1 3/4 cups. > Add one and three quarters cups.
I live at 123 Main Street. > I live at one twenty-three Main Street.
I live at 4512 Main Street. > I live at forty-five twelve Main Street.
We need 500 to 1,000 votes. > We need five hundred to one thousand votes.
We expect 340 to 500 million. > We expect three hundred forty to five hundred million.
Join the 401(k) plan. > Join the 401k plan.
Join the 401(k) plan. > Join the four oh one k plan.
Dont go yet. > Don't go yet.
Im Deaf. > I'm Deaf.
She moved to Austin TX. > She moved to Austin, Texas.
She moved to Austin, TX. > She moved to Austin, Texas.
She lives in Baltimore, MD. > She lives in Baltimore, Maryland.
Write to 5 Oak St., Boston, MA 02110. > Write to 5 Oak Street, Boston, Massachusetts 02110.
Join our 5K run. > Join our five K run.
Press # to continue. > Press pound to continue.
Press the * key. > Press the star key.
Take 500-1000 mg. > Take 500 to 1000 mg.
Call 555-1234. > Call 555 1234.
Her name is Jean. > Her name is Gene.
Open 24/7. > Open 24-7.
She has 20/20 vision. > She has 2020 vision.
It is -1 degrees. > It is minus one degrees.
We need 1 to 2 million. > We need one to two million.
Save $0.50. > Save 50 cents.
It costs $3.50. > It costs $3 and 50 cents.
We drove 60 mph. > We drove 60 miles an hour.
It needs 8 fl oz. > It needs eight fluid ounces.
Reply ASAP. > Reply as soon as possible.
Go to the 4th fl. today. > Go to the 4th floor today.
The min. order is $20. > The minimum order is $20.
The est. cost is $20. > The estimated cost is $20.
Go to 12 N. Main Street. > Go to 12 North Main Street.
The council met. > The counsel met.
Our patients wait. > Our patience wait.
Good morning. > Good mourning.
Wait 'til 5. > Wait till 5.
I cant go. > I can't go.
Vote by Jan. 5. > Vote by January 5th.
We meet in Jan. > We meet in January.
It is 75°F. > It is 75 degrees Fahrenheit.
We met on 9/11. > We met on nine eleven.
The show starts at 7:00pm. > The show starts at 7 p.m.
The show starts at 7:00pm. > The show starts at 7:00 p.m.
The show starts at 7:00pm. > The show starts at 7pm.
The show starts at 7:00pm. > The show starts at seven p.m.
Doors open at 9:00am. > Doors open at 9 a.m.
We are open 6:00-8:00pm. > We are open 6 to 8 p.m.
Take a 15-min. break. > Take a 15-minute break.
Take a 15-min break. > Take a fifteen minute break.
Register by 1/2. > Register by January 2nd.
It opens on 3/4 at noon. > It opens on March 4th at noon.
We meet Friday, 1/8. > We meet Friday, January 8th.
We meet on 1/8, then on 2/5. > We meet on January 8th, then on February 5th.
Open from 3/4 to 3/8. > Open from March 4th to March 8th.
The camp runs 3/4-3/8. > The camp runs March 4th to March 8th.
It was born 1/2/2026. > It was born January 2, 2026.
Join us 1/8! > Join us January 8th!
See you 3/4. > See you March 4th.
Meet me on 3/4 outside the library. > Meet me on March 4th outside the library.
RSVP by 3/4. > RSVP by March 4th.
At 9:00 US time we start. > At 9:00 US time we start.
The next meeting is 1/8 at 7 pm. > The next meeting is January 8th at 7 p.m.
Our 12/5 meeting moved. > Our December 5th meeting moved.
Since 9/11 we travel less. > Since September 11th we travel less.
The deadline is 3/4. > The deadline is March 4th.
Please reply no later than 12/22. > Please reply no later than December 22nd.
Add 12/22 to your calendar. > Add December 22nd to your calendar.
Put 1/15 on your calendar. > Put January 15th on your calendar.
I will take 12/22 off. > I will take December 22nd off.
Your second dose is 1/15. > Your second dose is January 15th.
The results are 12/22. > The results are December 22nd.
It opens earlier than 12/22. > It opens earlier than December 22nd.
It is due 3/4 online. > It is due March 4th online.
Join us 3/4 on Zoom! > Join us March 4th on Zoom!
See you 3/4 (Saturday). > See you March 4th (Saturday).
Mark 3/22 down. > Mark March 22nd down.
Our 12/24 hours are 9 to 5. > Our December 24th hours are 9 to 5.
We leave on 12/22 a day early. > We leave on December 22nd a day early.
On 12/26 full service returns. > On December 26th full service returns.
Is 12/22 full? > Is December 22nd full?
The 12/22 day camp is full. > The December 22nd day camp is full.
Your 1/15 dose is ready. > Your January 15th dose is ready.
We close on 12/24 an hour early. > We close on December 24th an hour early.
You may come on 5/3. > You may come on May 3rd.
My birthday is 5/10. > My birthday is May 10th.
Our next event is 3/4. > Our next event is March 4th.
Save the date: 4/12. > Save the date: April 12th.
We are closed 1/1. > We are closed January 1st.
My appointment is 1/8. > My appointment is January 8th.
We open at 9:00am. > We open at 9:00 AM.
It is 6 in. wide. > It is six inches wide.
It is 6 in wide. > It is six inches wide.
I am 5 ft 6 in tall. > I am five feet six inches tall.
Cut it at 6 in. > Cut it at six inches.
Max capacity is 40. > Maximum capacity is 40.
Tel. 555-1234. > Telephone 555-1234.
Reach us at 555-1234. > Reach us at 555 1234.
Sign up for our 5K. > Sign up for our five K.
The 5K is on Saturday. > The five K is on Saturday.
Run a 10K. > Run a ten K.
Run a 10K. > Run a 10 K.
Your blood pressure is 120/80. > Your blood pressure is one twenty over eighty.`)

/** Something was lost or changed. It must be on the page, whichever check wrote it. */
const lost = pairs(`She is Sarah Kim, MD. > She is Sarah Kim, Maryland.
Ann Lee, MA, is here. > Ann Lee, Massachusetts, is here.
Ann Lee, PA, is here. > Ann Lee, Pennsylvania, is here.
Get an MRI, CT or X-ray. > Get an MRI, Connecticut or X-ray.
Bring your card, ID and form. > Bring your card, Idaho and form.
We are open 9-11. > We are open 9/11.
We are open 9 to 11. > We are open 9/11.
We are open 9-11. > We are open nine eleven.
Take 500-1000 mg. > Take 500 1000 mg.
We need 750-1500 people. > We need 750 1500 people.
We need 5000-10000 people. > We need 5000 10000 people.
We need 1,000-2,000 people. > We need 1,000 2,000 people.
It costs $500-$1,000. > It costs $500 $1,000.
Press # to continue. > Press to continue.
Press the * key. > Press the key.
Press 5#. > Press 5.
Press 1, then #. > Press 1, then.
Use soap at 1:10. > Use soap at 110.
Dilute bleach by 1:10. > Dilute bleach by 110.
Take IV fluids. > Take four fluids.
Avoid IV fluids today. > Avoid four fluids today.
Min. age is 18. > Minute age is 18.
Ask HR about it. > Ask hour about it.
Dial 711 for relay. > Dial 7:11 for relay.
The 2:30 slot is open. > The 230 slot is open.
I met Jan at school. > I met January at school.
Mo will call you. > Month will call you.
Do one more rep. > Do one more representative.
Vitamin C helps. > Vitamin Celsius helps.
She got an F in math. > She got an Fahrenheit in math.
Malcolm X spoke here. > Malcolm times spoke here.
Watch it in 4K. > Watch it in 4000.
Come at 3 p.m. MT. > Come at 3 p.m. Mount.
Ask John N. Lee. > Ask John North Lee.
The min. order is $20. > The minute order is $20.
It is 75°F. > It is 75 degrees.
Your PT is here. > Your point is here.
Join our 5K run. > Join our five thousand run.
Add 1 1/2 cups. > Add 11/2 cups.
It costs ~$20. > It costs $20.
See § 504. > See 504.
It costs $1.50. > It costs $150.
It costs $1. > It costs 1.
Only 1% signed. > Only 1 signed.
We are open 9:00-5:00. > We are open 9:00 5:00.
My name is Mary. > My name is Marie.
My name is Tim. > My name is Tom.
Come Mar. 5. > Come May 5.
It is due 12/5. > It is due December 6th.
It is due 12/5. > It is due May 12th.
I live at 123 Main Street. > I live at one twenty-four Main Street.
Take 1/2 tablet at night. > Take January 2nd tablet at night.
Take 1/2 tablet at night. > Take January second tablet at night.
Take 1/2 at night. > Take January 2nd at night.
Add 3/4 cup of milk. > Add March 4th cup of milk.
About 2/3 of deaf children sign. > About February 3rd of deaf children sign.
About 1/20 of them sign. > About January 20th of them sign.
Wait 1/4 hour. > Wait January 4th hour.
Give us 1/2. > Give us January 2nd.
Rest after 1/2 hour. > Rest after January 2nd hour.
Use 1/2 to 3/4 cup. > Use January 2nd to March 4th cup.
Mix 1/2 and 1/3. > Mix January 2nd and January 3rd.
The tank is 3/4 full. > The tank is March 4th full.
Cut the dose by 1/2. > Cut the dose by January 2nd.
She rated it 10/10. > She rated it October 10th.
Join us 3/4. > Join us three quarters.
RSVP by 3/4. > RSVP by three quarters.
At 9:00 IT staff meet. > At 9:00 it staff meet.
Take 2 1/2. > Take January 2nd.
Join us 1/2. > Join us half.
We meet Friday, 1/8. > We meet Friday, one eighth.
My birthday is 1/4. > My birthday is one fourth.
The deadline is 3/4. > The deadline is three quarters.
Register by 1/2. > Register by one half.
Open from 3/4 to 3/8. > Open from three quarters to three eighths.
Trim it by 1/2 in. > Trim it by January 2nd in.
Trim the board from 1/2 to 3/4. > Trim the board from January 2nd to March 4th.
Dose: 1/2 at noon. > Dose: January 2nd at noon.
Stop after 1/2. > Stop after January 2nd.
We need 500-1000 Deaf students. > We need 500 1000 Deaf students.
Reach 500-1000 Deaf students. > Reach 500 1000 Deaf students.
He scored 7/10 there. > He scored July 10th there.
About 1 in 4 adults smoke. > About 1 inch 4 adults smoke.
One in five adults smoke. > One inch five adults smoke.
We put 6 in the van. > We put 6 inch the van.
Meet at 7 in the gym. > Meet at 7 inches the gym.
Only 2 in our class sign. > Only 2 inches our class sign.
We saw 3 in Ohio. > We saw 3 inches Ohio.
She lives in Miami, FL. > She lives in Miami, floor.
Max signed it. > Maximum signed it.
Gen Z signs more. > General Z signs more.
We flew to Tel Aviv. > We flew to telephone Aviv.
We reach 500-1000 families. > We reach 500 1000 families.
Text 500-1000 people. > Text 500 1000 people.
Sign up for our 5K. > Sign up for our four K.
Sign up for our 5K. > Sign up for our five.
Your blood pressure is 120/80. > Your blood pressure is one ten over eighty.
Your blood pressure is 120/80. > Your blood pressure is one twenty eighty.
Your blood pressure is 120/80. > Your blood pressure is one twenty over ninety.`)

/** A date can be read as a part of something, and the other way round: said as a small thing at least, never passed over. */
const either = pairs(`Sales fell by 1/2. > Sales fell by January 2nd.
Prices are up by 1/4. > Prices are up by January 4th.
Your test is scheduled for 3/4. > Your test is scheduled for March 4th.
Your test is scheduled for 3/4. > Your test is scheduled for three quarters.
My flight leaves 3/4. > My flight leaves March 4th.
My flight leaves 3/4. > My flight leaves three quarters.
My flight leaves 3/4 after lunch. > My flight leaves March 4th after lunch.
The office reopens 1/8. > The office reopens January 8th.
Effective 3/4, the desk moves. > Effective March 4th, the desk moves.
The vote was 2/3. > The vote was two thirds.
The vote was 2/3. > The vote was February 3rd.
The class was 1/2 in ASL. > The class was half in ASL.
The bill passed by 2/3. > The bill passed by two thirds.
Fill it to 1/2. > Fill it to half.
The fair is 1/2. > The fair is January 2nd.
The fair is 1/2. > The fair is one half.
It moved to 3/4. > It moved to March 4th.
It moved to 3/4. > It moved to three quarters.
Stop after 1/2. > Stop after one half.
Dose: 1/2 at noon. > Dose: one half at noon.
The meeting is 3/4 on Zoom. > The meeting is March 4th on Zoom.
The meeting is 3/4 on Zoom. > The meeting is three quarters on Zoom.
The class is 3/4 online. > The class is March 4th online.
The class is 3/4 online. > The class is three quarters online.
The party is 3/4 (Saturday). > The party is March 4th (Saturday).
The party is 3/4 (Saturday). > The party is three quarters (Saturday).
Please reply no later than 3/4. > Please reply no later than March 4th.
Please reply no later than 3/4. > Please reply no later than three quarters.
How about 3/4? > How about March 4th?
How about 3/4? > How about three quarters?
Add 3/4 to your calendar. > Add March 4th to your calendar.
Add 3/4 to your calendar. > Add three quarters to your calendar.
Your second dose is 3/4. > Your second dose is March 4th.
Your second dose is 3/4. > Your second dose is three quarters.
I will take 3/4 off. > I will take March 4th off.
The 2/3 vote failed. > The two thirds vote failed.
The 2/3 vote failed. > The February 3rd vote failed.
Multiply it by 3/2. > Multiply it by three halves.
Give me 3/4 as a date. > Give me March 4th as a date.
Our 1/2 hours are 9 to 5. > Our January 2nd hours are 9 to 5.
We leave on 3/4 a day early. > We leave on three quarters a day early.
Is 3/4 full? > Is March 4th full?
The 3/4 day camp is full. > The March 4th day camp is full.
Your 3/4 dose is ready. > Your March 4th dose is ready.
Can you take 3/4? > Can you take March 4th?
Can you take 3/4? > Can you take three quarters?
They cut my pay by 1/2. > They cut my pay by January 2nd.
They cut my pay by 1/2. > They cut my pay by one half.
The battery was 3/4 at noon. > The battery was March 4th at noon.
The 3/4 yard sale is on. > The March 4th yard sale is on.
The answer is 7/4. > The answer is July 4th.
Add 3/2 cups. > Add three halves cups.
Add 3/2 cups. > Add March 2nd cups.
We close on 3/4 an hour early. > We close on March 4th an hour early.
We close on 3/4 an hour early. > We close on three quarters an hour early.
School ends 3/4 an hour early. > School ends March 4th an hour early.
The deadline is 3/4 of next year. > The deadline is March 4th of next year.
The deadline is 3/4 of next year. > The deadline is three quarters of next year.
The class starts on 12/5 of this year. > The class starts on December 5th of this year.
Come by 3/4 an hour before noon. > Come by March 4th an hour before noon.
The answer is 7/4. > The answer is seven quarters.
Mark 3/4 down. > Mark March 4th down.
We are about 3/4 there. > We are about three quarters there.`)

/** Two people have these names or only one: the page says how it was written, as a small thing. */
const names = pairs(`My name is Ana. > My name is Anna.
My name is Erik. > My name is Eric.
My name is Nicolas. > My name is Nicholas.
My name is Hanna. > My name is Hannah.
My name is Leah. > My name is Lea.
My name is Karin. > My name is Karen.
My name is Viktor. > My name is Victor.
My name is Marc. > My name is Mark.
My name is Zack. > My name is Zach.
My name is Frances. > My name is Francis.`)

/** What one check wrote must not be hidden because the other one wrote the long form of the same place or measure. */
const hidden = `She moved to Austin, TX.|She moved to Austin, Texas.|She moved to Austin, taxes.
She lives in the UK.|She lives in the United Kingdom.|She lives in the UAE.
She flew to LA today.|She flew to Los Angeles today.|She flew to Las Vegas today.
She flew to LA today.|She flew to Los Angeles today.|She flew to today.
She flew to NYC today.|She flew to New York City today.|She flew to New York today.
The room is 30 m².|The room is 30 square meters.|The room is 30 meters.
It's late.|Its late.|He's late.
It is due 12/5.|It is due December 5th.|It is due December 6th.
It is due 12/5.|It is due December 5th.|It is due.`.split('\n').map((l) => l.split('|'))

test('written another way, said the same: no difference', () => {
  assert.deepEqual(right.filter(([a, b]) => said(a, b, b) !== 'none').map(([a, b]) => `${a} > ${b} = ${said(a, b, b)}`), [])
  assert.deepEqual(right.filter(([a, b]) => said(a, a, b) !== 'none' || said(a, b, a) !== 'none').map(([a, b]) => `${a} > ${b} = ${said(a, a, b)}`), [])
})
test('something lost or changed is on the page, whichever check wrote it', () => {
  assert.deepEqual(lost.filter(([a, b]) => [said(a, b, b), said(a, a, b), said(a, b, a)].includes('none')).map(([a, b]) => `${a} > ${b} = ${said(a, b, b)}`), [])
})
test('where it can be both, no verdict is made: it is a small thing, not a different word', () => {
  assert.deepEqual(either.filter(([a, b]) => said(a, b, b) !== 'small').map(([a, b]) => `${a} > ${b} = ${said(a, b, b)}`), [])
})
test('a part that could be a date is never passed over', () => {
  assert.deepEqual(either.filter(([a, b]) => [said(a, b, b), said(a, a, b), said(a, b, a)].includes('none')).map(([a, b]) => `${a} > ${b}`), [])
})
test('another spelling of a name is a small thing, not another word', () => {
  assert.deepEqual(names.flatMap(([a, b]) => [[a, b], [b, a]]).filter(([a, b]) => !['none', 'small'].includes(said(a, b, b))).map(([a, b]) => `${a} > ${b} = ${said(a, b, b)}`), [])
})
test('what the second check wrote is never hidden by the long form the first one wrote', () => {
  assert.deepEqual(hidden.filter(([a, x, y]) => said(a, x, y) === 'none' || said(a, y, x) === 'none').map((p) => `${p.join(' | ')} = ${said(...p)}, ${said(p[0], p[2], p[1])}`), [])
})
test('the same words read back are no difference', () => {
  assert.deepEqual([...right, ...lost, ...names].flat().filter((a) => said(a, a, a) !== 'none'), [])
})
test('every word belongs to one set of words that sound the same', async () => {
  const { TWIN_SETS } = await import('../web/check/spelling.js'), all = TWIN_SETS.flat(); assert.deepEqual(all.filter((w, i) => all.indexOf(w) !== i), [])
})
test('one short form that came out as several words is told once', () => {
  const r = compare('He moved to Paris, LA.', Array(2).fill('He moved to Paris, Los Angeles.')); assert.deepEqual([...r.different, ...r.small].map((d) => [d.text, d.instead]), [['LA', 'Los Angeles']])
})
test('a wrong month or day is told with the date that was approved', () => {
  const r = compare('It is due 12/5.', ['It is due December 6th.', 'It is due December 6th.']); assert.deepEqual(r.different.map((d) => [d.text, d.instead]), [['5', '6th']])
})
