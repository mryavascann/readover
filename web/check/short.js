/** Short forms: what they are said as, and which capitals say something else than the same letters small. */
const list = (s) => s.split(' '), table = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, list(v)]))

/** Written short and said long. */
export const LONG = table({ mph: 'miles per hour', kph: 'kilometers per hour', '&': 'and', '<': 'less than', '>': 'more than', '=': 'equals', '#': 'number', mm: 'millimeters', cm: 'centimeters', km: 'kilometers', kg: 'kilograms', mg: 'milligrams', mcg: 'micrograms', ml: 'milliliters', oz: 'ounces', ft: 'feet', sq: 'square', mi: 'miles', lb: 'pounds', lbs: 'pounds', mt: 'mount', mr: 'mister', mrs: 'missus', jr: 'junior', sr: 'senior', vs: 'versus', etc: 'et cetera', usd: 'dollars', kbps: 'kilobits per second', mbps: 'megabits per second', gbps: 'gigabits per second', '№': 'number', '°': 'degrees', '@': 'at', '≥': 'at least', '≤': 'at most', '±': 'plus or minus', '×': 'times', '÷': 'divided by', '≈': 'about', '~': 'about', 'w/': 'with', 'w/o': 'without', cannot: 'can not', "can't": 'can not', "won't": 'will not', "shan't": 'shall not', "let's": 'let us', gonna: 'going to', wanna: 'want to', gotta: 'got to', alright: 'all right', "y'all": 'you all', 'b/c': 'because', 'e.g': 'for example', eg: 'for example', ie: 'that is', everyday: 'every day', youtube: 'you tube' })
/** The same short form can stand for these as well. */
export const ALSO = table({ f: 'fahrenheit', c: 'celsius', jan: 'january', feb: 'february', apr: 'april', aug: 'august', sept: 'september', oct: 'october', nov: 'november', dec: 'december', ave: 'avenue', apt: 'apartment', blvd: 'boulevard', rd: 'road', hwy: 'highway', pkwy: 'parkway', prof: 'professor', capt: 'captain', sgt: 'sergeant', lt: 'lieutenant', gov: 'governor', rev: 'reverend', dept: 'department', govt: 'government', inc: 'incorporated', corp: 'corporation', ext: 'extension', approx: 'approximately', min: 'minutes minute', hr: 'hour hours', hrs: 'hours', sec: 'second seconds', secs: 'seconds', yr: 'year years', yrs: 'years', tsp: 'teaspoon teaspoons', tbsp: 'tablespoon tablespoons', gal: 'gallon gallons', ste: 'suite', ft: 'fort foot', sen: 'senator', rep: 'representative', co: 'company', ltd: 'limited', fig: 'figure', est: 'established', pt: 'pint point', pts: 'pints points', mo: 'month months', mos: 'months', wk: 'week', wks: 'weeks', m: 'meters meter metres metre', x: 'times by', p: 'page', pp: 'pages', ch: 'chapter', vol: 'volume', '×': 'by', '#': 'sharp', '>': 'greater over', '<': 'under below' })
/** Short for a day with its full stop ("sat" is not one), or next to a dash: "Mon-Fri". */
export const DAYS = table({ mon: 'monday', tue: 'tuesday', tues: 'tuesday', wed: 'wednesday', thu: 'thursday', thur: 'thursday', thurs: 'thursday', fri: 'friday', sat: 'saturday', sun: 'sunday' })

const PLACES = { al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california', co: 'colorado', ct: 'connecticut', de: 'delaware', dc: 'district of columbia', fl: 'florida', ga: 'georgia', hi: 'hawaii', id: 'idaho', il: 'illinois', in: 'indiana', ia: 'iowa', ks: 'kansas', ky: 'kentucky', la: 'louisiana', me: 'maine', md: 'maryland', ma: 'massachusetts', mi: 'michigan', mn: 'minnesota', ms: 'mississippi', mo: 'missouri', mt: 'montana', ne: 'nebraska', nv: 'nevada', nh: 'new hampshire', nj: 'new jersey', nm: 'new mexico', ny: 'new york', nc: 'north carolina', nd: 'north dakota', oh: 'ohio', ok: 'oklahoma', or: 'oregon', pa: 'pennsylvania', ri: 'rhode island', sc: 'south carolina', sd: 'south dakota', tn: 'tennessee', tx: 'texas', ut: 'utah', vt: 'vermont', va: 'virginia', wa: 'washington', wv: 'west virginia', wi: 'wisconsin', wy: 'wyoming' }
const CITIES = { la: 'los angeles', nyc: 'new york city', sf: 'san francisco', usa: 'united states of america', uk: 'united kingdom', us: 'united states' }
/** "Portland, OR" read out as "Portland, Oregon": the name in full, when the other text has it and this one does not. */
export function inFull(word, before, facing, own) {
  if (!/^\p{Lu}{2,3}$/u.test(word)) return null
  const has = (name) => name && facing.toLowerCase().includes(name) && !own.toLowerCase().includes(name) ? list(name) : null, k = word.toLowerCase()
  return (/\p{L},\s$/u.test(before) && has(PLACES[k])) || has(CITIES[k])
}

/** Written in capitals to be loud, not because the letters stand for something. */
const LOUD = new Set(list("ok not never no none nothing all always any every only very really so too much more most must should do does did don't doesn't didn't can can't cannot will won't would is are was were isn't aren't be been have has had need want now today tonight please stop go help yes you your yours my mine his her he she they their them we our this that these those what why how when where both same new free big huge best love loved hate great good bad right wrong and but if the of to for with without from out up down off on by as at an one two three first last open closed sale warning danger caution important deaf hearing"))
/** Plain words that say something else in capitals: "it" and "IT". For letters that are no word, a check may write "Gdp" and mean GDP. */
const PLAIN = new Set(list('it us who or in me ms ma add am mi ice arc dot coda cart rid er aids sat act pet led hi pa ad ada aid al all arch ark arm art ash ask asp ate bar bat bed bid bit bus cab cad cam cap car care case cat chip cod cop cord cot crop cue dam dare den dim dip doe don ear eat ed ego end era eta eve fad fan far fast fat fin fit flip foil gap gas gate gem get gut ham hip hit hop hub hug ion jet lab lap law lay leap let lid lit mad male man map mars mash mat max mend met mid mod mop mud nap nib nod noose nut oar oh old opt ore pad pal pan pap part pass past path pen pep per pie pip pit plus pod pose pot prep push ram rap rat ray rep rest rice rip rise robot rot rug sad safe sag said sand sap save scan sea seal see set ship sip sit snap soar sole son spa spam span star start stem step sum tab tan tap tag tea ten tie tin tip top tram trap van vat vet wave wet wig win wish yap zip'))
/** Words said another way when they are a name. */
const TURNS = new Set(list('polish reading job nice august mobile lima tangier'))
/** 'loud', 'name', 'plain' or null when nothing can be told. */
export function capitals(raw, before) {
  const w = raw.replace(/\./g, ''), k = w.toLowerCase()
  if (/\d\s?$/.test(before) || /^[ap]\.m/i.test(raw) || (raw.includes('.') && w === k) || (k === 'am' && /\bI\s$/.test(before))) return null // "9 AM", "5 KG", "a.m.", "I AM"
  if (/^\p{Lu}{2,}$/u.test(w)) return PLAIN.has(k) && !LOUD.has(k) ? 'capitals' : null
  if (TURNS.has(k)) return w === k ? 'plain' : /[^.!?:"“\s]["”)]?\s+["“(]?$/.test(before) ? 'capitals' : null
  return 'plain'
}
/** Did capitals get lost, or turn up on a word that is plain without them? */
export const recast = (a, b) => (a.capital === 'capitals' && b.capital === 'plain') || (a.capital === 'plain' && b.capital === 'capitals')

const OPENS = /^\.?["”)]?\s+["“(]?(?:Then|The|We|It|Is|Are|Call|I|He|She|They|There|My|Our|Your|Turn|Meet|Go|Please|And|But|So|You|This|That|If|When|After|Before|Dr|Mr|Mrs|Ms|In|On|At|No|Yes|Do|Did|Can|Come|Take|Park|Ring|Text|Email|Look|What|Where|Who|How|Thank|Thanks|See|Ask)\b/
const LEADS = /^(?:my|the|your|our|his|her|their|its|a|an|this|that|each|every|any|no|new|another|which|what|is|was|dear|hi|hello|hey|with|and|for|from|to|when|if|but|or|in|on|at|jan(?:uary)?|feb(?:ruary)?|march|april|may|june|july|august|september|october|november|december|\w+day|doctor|dr|mr|mrs|ms|mt|prof|rev|fort)$/i
/** "Oak Dr. at 5" is a street, "I saw Dr. Lee" is a person, "St. Paul's" is a saint. `sure`: false when it could be read both ways. */
export function road(key, before, after) {
  const [person, street] = key === 'dr' ? ['doctor', 'drive'] : ['saint', 'street'], named = /^\.?\s+\p{Lu}/u.test(after), opens = OPENS.test(after)
  const prev = before.match(/(?:^|[\s("“])((?:Jr|Sr|\p{Lu})(?=\.\s$)|[\p{L}\d'’-]+(?=\s$))/u)?.[1] ?? '', first = !before.slice(0, before.lastIndexOf(prev)).trim() || /[.!?:]["”)]?\s*$/.test(before.slice(0, before.lastIndexOf(prev)))
  const place = prev && !LEADS.test(prev) && (/^\p{Lu}/u.test(prev) || /^\d+(?:st|nd|rd|th)$/.test(prev)), number = /\b\d+\s+(?:[\p{L}\d'’]+\s+){1,2}$/u.test(before), way = /\b(?:on|at|to|from|near|the|along|off|of|and|down|up)\s+(?:\p{Lu}[\p{L}'’]*\s+){1,2}$/iu.test(before)
  if (named && !opens) return key === 'dr' || !place || first || !way ? { is: person, sure: key === 'dr' || !place || first } : { is: street, sure: true }
  if (place && (!first || !named)) return { is: street, sure: !first }
  if (number && !named) return { is: street, sure: true }
  return key === 'dr' ? { is: person, sure: true } : { is: street, sure: !named }
}
