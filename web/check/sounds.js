/** How a word sounds, roughly, so a name spelled another way still counts: "Mossack Fonseca" and "Masek Vaneska". */
export const soundOf = (word) => {
  let s = word.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '')
  const first = /^[aeiou]/.test(s) ? 'a' : ''
  s = s.replace(/^(kn|gn)/, 'n').replace(/^wr/, 'r').replace(/^mc/, 'mak').replace(/ph/g, 'f').replace(/(sh|ch|tch|ti(?=on)|ci(?=an)|si(?=on))/g, 'x').replace(/th/g, 't').replace(/gh/g, 'g').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/dg(?=e)/g, 'x').replace(/g(?=[eiy])/g, 'x')
  s = s.replace(/[cq]/g, 'k').replace(/z/g, 's').replace(/v/g, 'f').replace(/d/g, 't').replace(/b/g, 'p').replace(/g/g, 'k').replace(/j/g, 'x').replace(/[aeiouhwy]/g, '')
  return first + s.replace(/(.)\1+/g, '$1')
}
const distance = (a, b) => {
  let old = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) { const row = [i]; for (let j = 1; j <= b.length; j++) row[j] = Math.min(old[j] + 1, row[j - 1] + 1, old[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); old = row }
  return old[b.length]
}
/** 1 = the same letters, 0 = nothing in common. */
export const alike = (a, b) => { const n = Math.max(a.length, b.length); return n ? 1 - distance(a, b) / n : 0 }
