const pressThreshold = 0.58
const releaseThreshold = 0.28

function axisValue(controller, index) {
  const value = controller?.axes?.[index]
  return Number.isFinite(value) && value >= -1 && value <= 1 ? value : 0
}

function direction(value, previous) {
  if (previous === 0) {
    if (value <= -pressThreshold) return -1
    if (value >= pressThreshold) return 1
    return 0
  }
  return Math.abs(value) <= releaseThreshold ? 0 : previous
}

function resetAxis(state, axis) {
  state['menuAxis' + axis] = 0
  state['menuAxisReady' + axis] = false
  state['menuAxisSuppressed' + axis] = false
}

/**
 * Read a conventional two-axis D-pad used by generic and older Gamepad
 * mappings. Standard mappings expose D-pad buttons and keep the existing
 * button path in controls.js.
 */
export function sampleMenuAxes(controller, state, blocked = false, occupied = new Set()) {
  if (!controller || controller.mapping === 'standard' || !controller.axes?.length) {
    resetAxis(state, 'X')
    resetAxis(state, 'Y')
    return {actions: [], held: {}}
  }

  const actions = []
  const held = {}
  for (const [index, axis, negative, positive] of [
    [6, 'X', 'prev', 'next'],
    [7, 'Y', 'trackPrev', 'trackNext']
  ]) {
    if (occupied.has(String(index))) {
      resetAxis(state, axis)
      continue
    }
    const currentKey = 'menuAxis' + axis
    const readyKey = 'menuAxisReady' + axis
    const suppressedKey = 'menuAxisSuppressed' + axis
    const current = state[currentKey] ?? 0
    const value = axisValue(controller, index)
    const next = direction(value, current)
    if (!state[readyKey]) {
      state[currentKey] = next
      if (next === 0) state[readyKey] = true
      continue
    }
    if (blocked) {
      state[currentKey] = next
      state[suppressedKey] = next !== 0
      continue
    }
    if (next === 0) {
      state[currentKey] = 0
      state[suppressedKey] = false
      continue
    }
    const field = next < 0 ? negative : positive
    held[field] = true
    if (state[suppressedKey]) {
      state[currentKey] = next
      continue
    }
    if (next !== current) {
      state[currentKey] = next
      actions.push(field)
    }
  }
  return {actions, held}
}
