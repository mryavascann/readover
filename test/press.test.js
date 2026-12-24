import test from 'node:test'
import assert from 'node:assert/strict'
import { strays, strayKeys } from '../web/app/press.js'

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
