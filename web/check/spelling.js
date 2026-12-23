/**
 * When does a word that a check wrote stand for the word that was approved?
 * A name may be spelled another way, because a check has to guess it. An ordinary word may not: "illegal" sounds close to "legal" and says the opposite.
 */
import { soundOf, alike } from './sounds.js'

/** Words that sound exactly the same. A voice that says one has said the other. */
export const TWIN_SETS = `their there they're|its it's|your you're|whose who's|hear here|write right rite|knew new|buy by bye|wait weight|week weak|meet meat|see sea|son sun|plane plain|whole hole|piece peace|read red reed reid|wear where|weather whether|which witch|our hour|past passed|principal principle|break brake|cell sell|cent sent scent|fair fare|flour flower|mail male|maid made|pair pear|rain reign|role roll|sight site cite|stair stare|steal steel|tail tale|threw through|waist waste|way weigh|wood would|allowed aloud|board bored|eye i|hi high|ok okay|been bin|blue blew|dear deer|four for|great grate|heard herd|key quay|knight night|knot not|loan lone|main mane maine|merry marry|one won|pray prey|sail sale|seen scene|so sew|some sum|sweet suite|tied tide|toe tow|vary very|wore war|yoke yolk|story storey|curb kerb|draft draught|whisky whiskey|mom mum|sarah sara|catherine katherine kathryn cathryn|steven stephen|john jon|kyiv kiev|mohammed muhammad mohamed|philip phillip|jeffrey geoffrey|alan allan allen|ann anne|carl karl|christina cristina kristina|shawn sean shaun|louis lewis|theresa teresa|smith smyth|brian bryan brien|jean gene|marc mark|erik eric|zach zack zak|francis frances|nicholas nicolas|megan meghan|rachel rachael|derek derrick|lindsay lindsey|elliot elliott|jamie jaime|gail gayle|geoff jeff|gerry jerry|carol carole|victor viktor|jacob jakob|kathy cathy|kristen kristin|alison allison|connor conner|tracy tracey|katie katy|matthew mathew|lee leigh li|clark clarke|diane dianne|isabel isabelle|linda lynda|tom thom|thompson thomson|michael micheal|zoe zoey|til till|council counsel|patients patience|pole poll|morning mourning|lesson lessen|missed mist|queue cue|ensure insure|yeah yea|hm hmm|presence presents|assistance assistants|attendance attendants|guest guessed|straight strait|stationary stationery|complement compliment|capital capitol|cereal serial|cord chord|bare bear|base bass|beat beet|berry bury|course coarse|creek creak|die dye|doe dough|fir fur|flu flew|forward foreword|jim gym|hair hare|heal heel|him hymn|idle idol|lie lye|martial marshal|medal meddle|minor miner|nose knows|none nun|pause paws|peak peek pique|peer pier|pour pore|prince prints|raise rays|rap wrap|ring wring|root route|rose rows|soul sole|steak stake|sink sync|team teem|tense tents|told tolled|vein vain vane|wave waive|warn worn|wine whine|aisle isle|aunt ant|ball bawl|bell belle|choose chews|days daze|feet feat|find fined|gate gait|grown groan|hall haul|higher hire|horse hoarse|hours ours|least leased|manner manor|muscle mussel|paste paced|packed pact|pale pail|please pleas|profit prophet|real reel|ceiling sealing|sees seas seize|side sighed|sign sine|size sighs|stayed staid|tax tacks|throne thrown|time thyme|wade weighed|wrote rote`
  .split('|').map((g) => g.split(' '))
const TWINS = new Map(TWIN_SETS.flatMap((all) => all.map((w) => [w, all[0]])))
/** Sounds that are the same in some sentences only, so it is said. */
const ALMOST = new Set(['lead led', 'loose lose', 'than then', 'close clothes'])
/** British and American spelling, written one way. */
const plain = (w) => w.replace(/^scept/, 'skept').replace(/^practis/, 'practic').replace(/^pyjama/, 'pajama').replace(/^jewellery/, 'jewelry').replace(/^aluminium/, 'aluminum').replace(/^moustache/, 'mustache').replace(/^manoeuvre/, 'maneuver').replace(/^mou(ld|lt)/, 'mo$1').replace(/^cosy/, 'cozy').replace(/^axe$/, 'ax').replace(/^omelette/, 'omelet')
  .replace(/^doughnut/, 'donut').replace(/^advisor/, 'adviser').replace(/^(fulfi|enro|insta|disti)l(?!l)/, '$1ll').replace(/^(ski|wi)l(?=ful)/, '$1ll').replace(/^((?:to|for|back|up|down|in|out|on|after|north|south|east|west|home|sky|sea)ward)s$/, '$1').replace(/^(f|am)?oe(?=t|s|b)/, '$1e')
  .replace(/^grey/, 'gray').replace(/^(?:cheque)/, 'check').replace(/^tyre/, 'tire').replace(/^plough/, 'plow').replace(/^(learn|burn|dream|spoil|leap|lean)t$/, '$1ed').replace(/^(judg|acknowledg)ement/, '$1ment').replace(/^ageing/, 'aging')
  .replace(/our(?=$|s$|ed$|ing$|ful|less|ite|able|hood)/, (m, at) => (at > 1 ? 'or' : m)).replace(/([tb])re(s?)$/, (m, c, s, at) => (at > 1 ? `${c}er${s}` : m)).replace(/i[sz](e[sd]?|ing|ers?|ations?)$/, 'iz$1').replace(/ys(e[sd]?|ing)$/, 'yz$1').replace(/ogue(s?)$/, 'og$1').replace(/amme(s?)$/, 'am$1').replace(/([cdfl])ence(d?|s?)$/, '$1ense$2')
  .replace(/^(.{4,})ll(ed|ing|ers?|ors?|ous)$/, '$1l$2').replace(/ae/g, 'e')
export const one = (w) => TWINS.get(w) ?? plain(w)

/** Every plain word this could be a form of: writes, writing, stopped. */
function roots(w) {
  const out = new Set([w]), add = (r) => { if (r.length > 2) out.add(r) }
  if (/[^s]s$/.test(w)) add(w.slice(0, -1)); if (/(?:[sxz]|ch|sh|o)es$/.test(w)) add(w.slice(0, -2)); if (/ie[sd]$/.test(w)) add(`${w.slice(0, -3)}y`)
  for (const end of [/ed$/, /ing$/]) if (end.test(w) && w.length > 5) { const r = w.replace(end, ''); add(r); add(`${r}e`); if (/([a-z])\1$/.test(r)) add(r.slice(0, -1)) }
  return out
}
const sameRoot = (a, b) => { const x = roots(a), y = roots(b); return [...x].some((r) => y.has(r)) }

/** Names that a check knows well. When it writes another one of these, the voice said another one. */
const KNOWN = new Set(`monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december
africa asia europe america antarctica oceania afghanistan albania algeria andorra angola argentina armenia australia austria azerbaijan bahamas bahrain bangladesh barbados belarus belgium belize benin bhutan bolivia bosnia botswana brazil brunei bulgaria burundi cambodia cameroon canada chad chile china colombia congo croatia cuba cyprus denmark djibouti dominica ecuador egypt england eritrea estonia ethiopia fiji finland france gabon gambia georgia germany ghana greece grenada guatemala guinea guyana haiti honduras hungary iceland india indonesia iran iraq ireland israel italy jamaica japan jordan kazakhstan kenya kiribati korea kosovo kuwait kyrgyzstan laos latvia lebanon lesotho liberia libya liechtenstein lithuania luxembourg madagascar malawi malaysia maldives mali malta mauritania mauritius mexico micronesia moldova monaco mongolia montenegro morocco mozambique myanmar namibia nauru nepal netherlands nicaragua niger nigeria norway oman pakistan palau palestine panama paraguay peru philippines poland portugal qatar romania russia rwanda samoa scotland senegal serbia seychelles singapore slovakia slovenia somalia spain sudan suriname sweden switzerland syria taiwan tajikistan tanzania thailand togo tonga tunisia turkey turkmenistan tuvalu uganda ukraine uruguay uzbekistan vanuatu venezuela vietnam wales yemen zambia zimbabwe
american african asian european arabic arab armenian australian austrian belgian brazilian british bulgarian canadian chilean chinese colombian croatian cuban czech danish dutch egyptian english estonian ethiopian finnish french german greek hebrew hindi hungarian indian indonesian iranian iraqi irish israeli italian japanese kenyan korean latin latvian lebanese lithuanian malaysian mexican moroccan nigerian norwegian pakistani persian peruvian polish portuguese romanian russian scottish serbian slovak slovenian somali spanish swedish swiss syrian thai turkish ukrainian vietnamese welsh
alabama alaska arizona arkansas california carolina colorado connecticut dakota delaware florida hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada hampshire jersey ohio oklahoma oregon pennsylvania tennessee texas utah vermont virginia washington wisconsin wyoming
oakland auckland newark york boston chicago dallas houston denver seattle miami atlanta detroit austin phoenix london paris berlin madrid rome moscow beijing tokyo cairo dakar dhaka budapest bucharest baghdad
maria mario eric erica paul paula daniel danielle dan dawn martin morton christine christian julia julian robert roberta harris harrison john joan jane jean mary mark marie michael michelle david james william thomas joseph charles george peter anna emma laura linda susan karen nancy helen alice ellen adam aaron erin brian ryan kevin kelvin jason justin simon samuel samantha patrick patricia stephanie victor victoria gabriel gabriela alexander alexandra andrew andrea oscar carlos carla carol caroline frank francis frances louis louise henry harry larry barry gary jerry terry jack jake josh luis luke`.split(/\s+/))

/** Is this one of those names? */
export const known = (w) => KNOWN.has(w)
const VOWELS = (w) => w.replace(/^[^aeiouy]+/, '').match(/^[aeiouy]+/)?.[0] ?? ''
/** Could the first vowel sound the same? In a short name it decides: Dana and Donna, Tim and Tom are two people. */
const opens = (a, b) => { const x = VOWELS(a), y = VOWELS(b); return !x || !y || [...x.replace(/y/g, 'i')].some((c) => y.replace(/y/g, 'i').includes(c)) }
/** A name as it is written most plainly: "Hannah" and "Hanna", "Karin" and "Karen". */
const simply = (w) => w.replace(/(.)\1/g, '$1').replace(/ph/g, 'f').replace(/ch(?=[rlo])|ck|q|c(?![ehiy])/g, 'k').replace(/z/g, 's').replace(/(?<=[aeiou])h$/, '').replace(/(?:ie|ey|ee|y)$/, 'i').replace(/(?<=..[^aeiou])[aeiouy]n$/, 'en')
/** How a name ends when it is said: Maria and Mario, Paul and Paula. */
export const ending = (w) => ({ a: 'a', o: 'o', u: 'o', i: 'i', y: 'i' })[w.replace(/h$/, '').replace(/(?:ie|ey|ee)$/, 'y').at(-1)] ?? ''

/**
 * @param {{key:string, sound:string, name:boolean}} a the approved word
 * @param {{key:string, sound:string, last?:boolean}} b what a check wrote; `last`: its reading ends there
 * @returns {'same'|'near'|'like'|'cut'|null} `near`: a name spelled another way, or another form of the word. `like`: a name that sounds close and can be another one. `cut`: the reading stopped inside the word.
 */
export function stands(a, b) {
  if (a.key === b.key || a.also?.includes(b.key) || b.also?.includes(a.key) || one(a.key) === one(b.key)) return Boolean(a.owns) === Boolean(b.owns) || /s$/.test(a.key) ? 'same' : 'near' // "my sister's car" and "my sister car"
  if ((a.owns && `${a.key}s` === b.key) || (b.owns && `${b.key}s` === a.key)) return 'same' // "doctor's" and "doctors"
  if (ALMOST.has([a.key, b.key].sort().join(' '))) return 'near'
  if (a.key.length < 3 || b.key.length < 3) return null
  if (sameRoot(plain(a.key), plain(b.key))) return 'near'
  if (a.name && !(known(a.key) && known(b.key)) && simply(a.key) === simply(b.key)) return 'near'
  if ((a.name && (known(a.key) || known(b.key))) || (known(a.key) && known(b.key))) return null
  if (a.name && a.sound.length > 1) {
    if (a.sound === b.sound && (a.key.length > 5 || opens(a.key, b.key)) && ending(a.key) === ending(b.key) && alike(a.key, b.key) >= 0.6) return 'near'
    if (a.sound === b.sound || (alike(a.sound, b.sound) >= 0.75 && alike(a.key, b.key) >= 0.5) || (a.key[0] === b.key[0] && alike(a.key, b.key) >= 0.7)) return 'like'
  }
  // One check often loses such an ending in the middle of a sentence as well. "planet" and "plan" are two words.
  return !a.name && b.key.length > 3 && b.key.length / a.key.length >= 0.6 && a.key.startsWith(b.key) && (b.last || /^(?:ly|ally|ments?|ness|ity)$/.test(a.key.slice(b.key.length))) ? 'cut' : null
}
