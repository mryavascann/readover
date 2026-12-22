/**
 * Keeps one Sign-Speak realtime session healthy for as long as a talk lasts.
 *
 * Three rules here come from measuring the live API, not from the docs:
 *  1. After `slr.stop`, a new `slr.start` must wait for `slr.transcript.done`; otherwise that final text never arrives.
 *     The frames signed meanwhile are recovered with `preroll_frames`.
 *  2. A session goes silent after about ten minutes with no event, so it is renewed earlier, in a quiet moment.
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
  let call = null, epoch = -1, running = false, openedAt = 0, moving = false
  /** 'open': an utterance is being read · 'closing': stopped, waiting for its final text · 'none' */
  let utterance = 'none', stoppedAt = 0, stopAgain = false
  const timers = {}
  const arm = (name, s, f) => { disarm(name); timers[name] = setTimer(() => { delete timers[name]; f() }, s) }
  const disarm = (name) => { if (timers[name] !== undefined) { clearTimer(timers[name]); delete timers[name] } }
  const disarmAll = () => Object.keys(timers).forEach(disarm)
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
    if (!moving && !stopAgain && clock() - openedAt >= renewAfter) return replace('renewing')
    openUtterance(clock() - stoppedAt)
  }

  async function open(status, attempt = 0) {
    const mine = ++epoch
    onStatus(status)
    let opened, failure
    try {
      opened = await openCall({
        onMessage: (m) => { if (mine === epoch && running) receive(m) },
        onState: (s) => { if (mine === epoch && running) watch(s) },
      })
    } catch (e) { failure = e?.code ?? 'network' }
    if (mine !== epoch || !running) return opened?.close()
    if (failure) return retry(status, attempt, failure)
    call = opened; openedAt = clock(); utterance = 'none'; stopAgain = false
    onStatus('live')
    openUtterance()
    arm('renew', renewAfter, () => { if (!moving && utterance === 'open') replace('renewing') })
    arm('limit', hardLimit, () => replace('renewing'))
  }
  function retry(status, attempt, reason) {
    if (FINAL.has(reason) || attempt + 1 >= retries.length) return lose(reason)
    epoch-- // a failed attempt is not a new epoch
    arm('retry', retries[attempt + 1], () => open(status, attempt + 1))
  }
  function replace(status) { disarmAll(); call?.close(); call = null; open(status) }
  function lose(reason) { running = false; disarmAll(); call?.close(); call = null; onStatus('lost', { reason }) }

  function watch(state) {
    if (state === 'connected') disarm('drop')
    else if (state === 'failed' || state === 'closed') replace('reconnecting')
    else if (state === 'disconnected' && timers.drop === undefined) arm('drop', dropGrace, () => replace('reconnecting'))
  }
  function receive(m) {
    if (m.type === 'session.waiting') onStatus('waiting', { position: m.queue_position ?? null })
    else if (m.type === 'session.admitted') onStatus('live')
    else if (m.type === 'error' && m.fatal) return FINAL.has(m.error?.code) ? lose(m.error.code) : replace('reconnecting')
    onEvent(m, clock(), epoch)
    if (m.type === 'slr.transcript.done' && utterance === 'closing') afterFinal()
  }

  return {
    start() { if (running) return; running = true; moving = false; open('connecting') },
    stop() { if (!running && !call) return; running = false; disarmAll(); call?.close(); call = null; onStatus('off') },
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
