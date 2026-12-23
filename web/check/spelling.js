/**
 * When does a word that a check wrote stand for the word that was approved?
 * A name may be spelled another way, because a check has to guess it. An ordinary word may not: "illegal" sounds close to "legal" and says the opposite.
 */
import { soundOf, alike } from './sounds.js'

/** Words that sound exactly the same. A voice that says one has said the other. */
const TWINS = new Map(`their there they're|its it's|your you're|whose who's|hear here|write right rite|knew new|buy by bye|wait weight|week weak|meet meat|see sea|son sun|plane plain|whole hole|piece peace|read red reed|wear where|weather whether|which witch|our hour|past passed|principal principle|led lead|break brake|cell sell|cent sent scent|fair fare|flour flower|mail male|maid made|pair pear|rain reign|role roll|sight site cite|stair stare|steal steel|tail tale|threw through|waist waste|way weigh|wood would|allowed aloud|board bored|eye i|hi high|ok okay|been bin|blue blew|dear deer|four for|great grate|heard herd|key quay|knight night|knot not|loan lone|main mane|merry marry|one won|pray prey|sail sale|seen scene|so sew|some sum|sweet suite|tied tide|toe tow|vary very|wore war|yoke yolk`
  .split('|').flatMap((g) => { const all = g.split(' '); return all.map((w) => [w, all[0]]) }))
/** British and American spelling, written one way. */
const plain = (w) => w.replace(/^grey/, 'gray').replace(/^(?:cheque)/, 'check').replace(/^tyre/, 'tire').replace(/^plough/, 'plow').replace(/^(learn|burn|dream|spell|spoil)t$/, '$1ed').replace(/^(judg|acknowledg)ement/, '$1ment').replace(/^ageing/, 'aging')
  .replace(/our(?=$|s$|ed$|ing$|ful|less|ite|able|hood)/, (m, at) => (at > 1 ? 'or' : m)).replace(/([tb])re(s?)$/, (m, c, s, at) => (at > 1 ? `${c}er${s}` : m)).replace(/i[sz](e[sd]?|ing|ers?|ations?)$/, 'iz$1').replace(/ys(e[sd]?|ing)$/, 'yz$1').replace(/ogue(s?)$/, 'og$1').replace(/amme(s?)$/, 'am$1').replace(/([dfl])ence$/, '$1ense')
  .replace(/^(.{4,})ll(ed|ing|ers?|ors?|ous)$/, '$1l$2').replace(/ae/g, 'e')
const one = (w) => TWINS.get(w) ?? plain(w)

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
alabama alaska arizona arkansas california carolina colorado connecticut dakota delaware florida hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada hampshire jersey ohio oklahoma oregon pennsylvania tennessee texas utah vermont virginia washington wisconsin wyoming`.split(/\s+/))

/**
 * @param {{key:string, sound:string, name:boolean}} a the approved word
 * @param {{key:string, sound:string}} b what a check wrote
 * @returns {'same'|'near'|'cut'|null} `near`: a name spelled another way, or another form of the word. `cut`: only the beginning was written.
 */
export function stands(a, b) {
  if (a.key === b.key || one(a.key) === one(b.key)) return 'same'
  if (a.key.length < 3 || b.key.length < 3) return null
  if (KNOWN.has(a.key) || KNOWN.has(b.key)) return null
  if (a.name) return a.sound.length > 1 && (a.sound === b.sound || (alike(a.sound, b.sound) >= 0.75 && alike(a.key, b.key) >= 0.5) || (a.key[0] === b.key[0] && alike(a.key, b.key) >= 0.7)) ? 'near' : null
  if (sameRoot(plain(a.key), plain(b.key))) return 'near'
  return b.key.length > 3 && b.key.length / a.key.length >= 0.6 && a.key.startsWith(b.key) ? 'cut' : null
}
