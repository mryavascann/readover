import test from 'node:test'
import assert from 'node:assert/strict'
import { strays, strayKeys, oncePerPress } from '../web/app/press.js'

const see = { id: 'see' }, sound = { id: 'sound' }, again = { id: 'again' }
test('a second press at the same place that would land on something new does nothing, and neither does a third', () => {
  const stray = strays(); assert.equal(stray({ x: 100, y: 100, at: 0, on: see }), false); assert.equal(stray({ x: 103, y: 98, at: 130, on: sound }), true); assert.equal(stray({ x: 101, y: 100, at: 500, on: sound }), true); assert.equal(stray({ x: 101, y: 100, at: 1200, on: sound }), false, 'after a pause it is meant')
})
test('the same button again, or another place, is a press of its own', () => {
  const stray = strays(); stray({ x: 100, y: 100, at: 0, on: see }); assert.equal(stray({ x: 100, y: 100, at: 90, on: see }), false, 'a step button may be pressed fast'); assert.equal(stray({ x: 300, y: 100, at: 200, on: sound }), false); assert.equal(stray({ x: 300, y: 104, at: 300, on: null }), true); assert.equal(stray({ x: 300, y: 104, at: 400, on: sound }), false, 'back on what was pressed first')
})
test('Enter that is held down while the focus moves on does nothing more; on the button it began on it goes on', () => {
  const stray = strayKeys(); assert.equal(stray({ key: 'Enter', at: 0, on: see, again: false }), false); assert.equal(stray({ key: 'Enter', at: 500, on: see, again: true }), false); for (const at of [530, 900, 2500]) assert.equal(stray({ key: 'Enter', at, on: again, again: true }), true, `${at}`)
  assert.equal(stray({ key: 'Enter', at: 4000, on: again, again: false }), false, 'a new press is a new wish')
})
test('a key pressed twice while the screen changes counts once; after another key, or a pause, it counts again', () => {
  const stray = strayKeys(); stray({ key: 'Enter', at: 0, on: see, again: false, view: 'first' }); assert.equal(stray({ key: 'Enter', at: 200, on: again, again: false, view: 'work' }), true); assert.equal(stray({ key: 'Tab', at: 300, on: again, again: false }), false); assert.equal(stray({ key: 'Enter', at: 400, on: sound, again: false }), false)
  assert.equal(stray({ key: ' ', at: 450, on: again, again: false }), false, 'another key')
})
test('two buttons on one screen, one right after the other, are two wishes: a screen reader goes from one to the next without a key the page hears of', () => {
  const stray = strayKeys(); stray({ key: 'Enter', at: 0, on: see, again: false, view: 'work' }); assert.equal(stray({ key: 'Enter', at: 250, on: sound, again: false, view: 'work' }), false)
})
test('a first press on nothing at all is not one that a second press can be the tail of', () => {
  const stray = strays(); assert.equal(stray({ x: 100, y: 100, at: 0, on: null }), false); assert.equal(stray({ x: 104, y: 100, at: 250, on: see }), false, 'the first one missed the button')
})
test('a press that was dropped does not make the wait longer: the time runs from the first one', () => {
  const stray = strays(); stray({ x: 100, y: 100, at: 0, on: see }); assert.equal(stray({ x: 100, y: 100, at: 500, on: sound }), true); assert.equal(stray({ x: 100, y: 100, at: 650, on: sound }), false)
  const key = strayKeys(); key({ key: 'Enter', at: 0, on: see, again: false, view: 'first' }); assert.equal(key({ key: 'Enter', at: 500, on: sound, again: false, view: 'work' }), true); assert.equal(key({ key: 'Enter', at: 650, on: sound, again: false, view: 'work' }), false)
})
test('a finger that moved the page has pressed nothing, so the next press counts', () => {
  const page = Object.assign(new EventTarget(), { on: see, closest: () => page.on }), send = (type, at) => { const e = Object.defineProperties(new Event(type, { cancelable: true }), { timeStamp: { value: at }, clientX: { value: 100 }, clientY: { value: 100 } }); page.dispatchEvent(e); return e.defaultPrevented }
  oncePerPress(page); assert.equal(send('pointerdown', 0), false); page.on = sound; assert.equal(send('pointerdown', 200), true, 'without a move it is a second press')
  assert.equal(send('pointerdown', 2000), false); page.on = again; send('pointercancel', 2050); assert.equal(send('pointerdown', 2200), false)
})
test('words written after a press end its wait: the next press is meant, also where the list has moved up under the pointer; a ticked box ends nothing', () => {
  const page = Object.assign(new EventTarget(), { on: see, closest: () => page.on }), send = (type, at, more = {}) => { const e = Object.defineProperties(new Event(type, { cancelable: true }), { timeStamp: { value: at }, clientX: { value: 100 }, clientY: { value: 100 }, ...more }); page.dispatchEvent(e); return e.defaultPrevented }
  oncePerPress(page); send('pointerdown', 0); page.on = sound; send('input', 60); assert.equal(send('pointerdown', 120), true, 'a box that was ticked')
  send('input', 180, { inputType: { value: 'insertFromPaste' } }); assert.equal(send('pointerdown', 240), false); page.on = again; assert.equal(send('pointerdown', 300), true, 'and that press has a wait of its own')
})
