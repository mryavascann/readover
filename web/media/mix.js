/** Puts the pieces of voice where the page showed them, in one sound; and writes a sound as a WAV file. */
export async function mix(parts, seconds) {
  const rate = 48000, room = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate)
  for (const p of parts) {
    const s = room.createBufferSource(), soft = room.createGain(), end = p.at + p.to - p.from, edge = Math.min(0.006, (p.to - p.from) / 4); s.buffer = p.buffer; s.connect(soft); soft.connect(room.destination)
    if (p.from > 0) { soft.gain.setValueAtTime(0, p.at); soft.gain.linearRampToValueAtTime(1, p.at + edge) } // a voice that is opened between two words starts and stops without a click
    if (p.to < p.buffer.duration - 0.001) { soft.gain.setValueAtTime(1, end - edge); soft.gain.linearRampToValueAtTime(0, end) }
    s.start(p.at, p.from, p.to - p.from)
  }
  return room.startRendering()
}
export function toWav(buffer) {
  const data = buffer.getChannelData(0), out = new DataView(new ArrayBuffer(44 + data.length * 2)), text = (at, s) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF'); out.setUint32(4, 36 + data.length * 2, true); text(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, buffer.sampleRate, true); out.setUint32(28, buffer.sampleRate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); text(36, 'data'); out.setUint32(40, data.length * 2, true)
  for (let i = 0; i < data.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 32767, true)
  return new Blob([out], { type: 'audio/wav' })
}
