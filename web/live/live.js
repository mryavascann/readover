/**
 * Keeps one Sign-Speak realtime session healthy for as long as a talk lasts.
 *
 * Three rules here come from measuring the live API, not from the docs:
 *  1. After `slr.stop`, a new `slr.start` must wait for `slr.transcript.done`; otherwise that final text never arrives.
 *     The frames signed meanwhile are recovered with `preroll_frames`.
 *  2. A session goes silent after about ten minutes with no event, so the next one is opened earlier and takes over
 *     in a quiet moment. A new session can need fifteen seconds to warm up, so the old one works until then.
 *  3. A connection can drop with no API error, so the WebRTC state is watched as well.
 *
 * All times are in seconds.
 */
const FINAL = new Set(['quota_exceeded', 'insufficient_credits', 'account_suspended', 'daily_limit', 'rate_limited', 'closed', 'realtime_disabled', 'camera_denied'])

export function createLive({
  openCall, onEvent = () => {}, onStatus = () => {},
  clock = () => performance.now() / 1000,
  setTimer = (f, s) => setTimeout(f, s * 1000), clearTimer = clearTimeout,
  fps = 30, doneTimeout = 9, dropGrace = 4, renewAfter = 510, hardLimit = 570, retries = [0, 1, 2, 4, 8],
}) {
  let call = null, next = null, epoch = -1, running = false, moving = false, said = ''
  /** 'open': an utterance is being read · 'closing': stopped, waiting for its final text · 'none' */
  let utterance = 'none', stoppedAt = 0, stopAgain = false
  const timers = {}
  const arm = (name, s, f) => { disarm(name); timers[name] = setTimer(() => { delete timers[name]; f() }, s) }
  const disarm = (name) => { if (timers[name] !== undefined) { clearTimer(timers[name]); delete timers[name] } }
  const disarmAll = () => Object.keys(timers).forEach(disarm)
  const say = (status, detail) => { const key = status + (detail?.position ?? '') + (detail?.reason ?? ''); if (key !== said) { said = key; onStatus(status, detail) } }
  const send = (message) => call?.send({ event_id: crypto.randomUUID(), ...message })

  function openUtterance(preroll = 0) {
    utterance = 'open'
    send({ type: 'slr.start', ...(preroll > 0 && { preroll_frames: Math.round(preroll * fps) }) })
    if (stopAgain) { stopAgain = false; if (!moving) closeUtterance() }
  }
  function closeUtterance() {
    utterance = 'closing'; stoppedAt = clock()
    send({ type: 'slr.stop' })
    arm('done', doneTimeout, afterFinal)
  }
  function afterFinal() {
    disarm('done')
    if (next?.ready) return takeOver()
    openUtterance(clock() - stoppedAt)
  }

  /** One connection attempt. Its messages count only while it is the current session. */
  async function connect(slot) {
    return openCall({
      onMessage: (m) => { if (slot.epoch === epoch && running) receive(m) },
      onState: (s) => { if (slot.epoch === epoch && running) watch(s); else if (slot === next && (s === 'failed' || s === 'closed')) dropNext() },
    })
  }
  async function open(status, attempt = 0) {
    const slot = { epoch: ++epoch }
    say(status)
    let opened, failure
    try { opened = await connect(slot) } catch (e) { failure = e?.code ?? 'network' }
    if (slot.epoch !== epoch || !running) return opened?.close()
    if (failure) return retry(status, attempt, failure)
    use(opened)
  }
  function use(opened, preroll = 0) {
    call = opened; if (!preroll) stopAgain = false
    say('live')
    openUtterance(preroll)
    arm('renew', renewAfter, prepareNext)
    arm('limit', hardLimit, () => { if (!next?.ready) replace('renewing'); else if (utterance === 'open') closeUtterance(); else takeOver() })
  }
  async function prepareNext() {
    const slot = (next = { epoch: epoch + 1, ready: null })
    let opened; try { opened = await connect(slot) } catch { /* no free slot: the old session goes on, and the hard limit replaces it */ }
    if (next !== slot || !running) return opened?.close()
    if (!opened) return (next = null)
    slot.ready = opened; slot.since = clock()
    if (!moving && utterance === 'open') takeOver()
  }
  /** The next session has been receiving frames since it opened, so the sentence in progress is not lost. */
  function takeOver() {
    const { ready, since } = next, gap = utterance === 'closing' ? Math.min(clock() - stoppedAt, clock() - since) : 0
    next = null; disarmAll(); call?.close(); epoch++; use(ready, gap)
  }
  function dropNext() { next?.ready?.close(); next = null }
  function retry(status, attempt, reason) {
    if (FINAL.has(reason) || attempt + 1 >= retries.length) return lose(reason)
    epoch-- // a failed attempt is not a new epoch
    arm('retry', retries[attempt + 1], () => open(status, attempt + 1))
  }
  function endAll() { disarmAll(); dropNext(); call?.close(); call = null }
  function replace(status) { endAll(); open(status) }
  function lose(reason) { running = false; endAll(); say('lost', { reason }) }

  function watch(state) {
    if (state === 'connected') disarm('drop')
    else if (state === 'failed' || state === 'closed') replace('reconnecting')
    else if (state === 'disconnected' && timers.drop === undefined) arm('drop', dropGrace, () => replace('reconnecting'))
  }
  function receive(m) {
    if (m.type === 'session.waiting') say('waiting', { position: m.queue_position ?? null })
    else if (m.type === 'session.admitted') say('live')
    else if (m.type === 'error' && m.fatal) return FINAL.has(m.error?.code) ? lose(m.error.code) : replace('reconnecting')
    onEvent(m, clock(), epoch)
    if (m.type === 'slr.transcript.done' && utterance === 'closing') afterFinal()
  }

  return {
    start() { if (running) return; running = true; moving = false; said = ''; open('connecting') },
    stop() { if (!running && !call) return; running = false; endAll(); say('off') },
    /** From the pause detector: 'moving' when signing starts, 'still' when the hands come to rest. */
    hands(state) {
      const was = moving; moving = state === 'moving'
      if (moving || !was || !call) return
      if (utterance === 'open') closeUtterance()
      else if (utterance === 'closing') stopAgain = true
    },
    get epoch() { return epoch },
  }
}
