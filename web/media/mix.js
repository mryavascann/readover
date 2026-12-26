/** Lays every voice where the page showed it, whole, in one sound; and writes a sound as a WAV file. */
export async function mix(voices, seconds) {
  const rate = 48000, room = new OfflineAudioContext(1, Math.ceil(seconds * rate), rate)
  for (const { at, buffer } of voices) { const s = room.createBufferSource(); s.buffer = ready(buffer); s.connect(room.destination); s.start(at) }
  return room.startRendering()
}
/** A voice that was slowed down on this page is plain samples until a player needs it. */
function ready(b) { if (b instanceof AudioBuffer) return b; const out = new AudioBuffer({ numberOfChannels: 1, length: b.length, sampleRate: b.sampleRate }); out.copyToChannel(b.getChannelData(0), 0); return out }
export function toWav(buffer) {
  const data = buffer.getChannelData(0), out = new DataView(new ArrayBuffer(44 + data.length * 2)), text = (at, s) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF'); out.setUint32(4, 36 + data.length * 2, true); text(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, buffer.sampleRate, true); out.setUint32(28, buffer.sampleRate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); text(36, 'data'); out.setUint32(40, data.length * 2, true)
  for (let i = 0; i < data.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 32767, true)
  return new Blob([out], { type: 'audio/wav' })
}
