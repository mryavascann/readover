/**
 * A second press right after the first is a shaking hand, not a second wish. When the first press has put something else in that place, the second one would do what nobody has read yet:
 * turn a sound on, or take a step too many. So it does nothing. A press somewhere else, or on the same thing again, is left alone.
 */
const SOON = 600, NEAR = 32

/** Is this press the tail of the last one that counted? `on`: what lies under it; a press on nothing has no tail. The time runs from the press that counted, however many were dropped since. `forget`: that one was no press after all. */
export function strays() {
  let last = null
  const stray = (press) => { const tail = Boolean(last?.on) && press.at - last.at < SOON && Math.hypot(press.x - last.x, press.y - last.y) < NEAR && press.on !== last.on; if (!tail) last = press; return tail }
  return Object.assign(stray, { forget() { last = null } })
}
/** The same for a key that is held down: the focus has moved on, the finger has not. Pressed twice, it only counts as one when another screen came in between: someone with a screen reader may well press two buttons in a row. */
export function strayKeys() {
  let last = null
  return ({ key, at, on, again, view }) => { if (key !== 'Enter' && key !== ' ') { last = null; return false } const tail = last !== null && last.key === key && last.on !== on && (again || (last.view !== view && at - last.at < SOON)); if (!tail) last = { key, at, on, view }; return tail }
}

/** Stops such presses before anything on the page hears of them. */
export function oncePerPress(target = window) {
  const pointer = strays(), keys = strayKeys(), drop = (e) => { e.preventDefault(); e.stopImmediatePropagation() }, thing = (el) => el.closest?.('button, a, summary, label, input, textarea, video, [role=slider]') ?? null; let stray = false
  target.addEventListener('pointerdown', (e) => { stray = pointer({ x: e.clientX, y: e.clientY, at: e.timeStamp, on: thing(e.target) }); if (stray) drop(e) }, true)
  target.addEventListener('pointercancel', () => { pointer.forget(); stray = false }, true) // the finger moved the page
  target.addEventListener('input', (e) => { if (e.inputType) pointer.forget() }, true) // words were written since: the first press did its work, and the next one is meant. A box that is ticked has no `inputType`
  for (const type of ['mousedown', 'click', 'dblclick']) target.addEventListener(type, (e) => { if (stray && e.isTrusted && e.detail) drop(e) }, true) // a click without a place comes from the keyboard
  target.addEventListener('keydown', (e) => { const on = document.activeElement; if (keys({ key: e.key, at: e.timeStamp, on, again: e.repeat, view: document.body.dataset.view }) && !on?.matches('input, textarea')) drop(e) }, true)
}
