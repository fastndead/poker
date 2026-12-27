const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { before, after, afterEach, test } = require('node:test')
const { setTimeout: delay } = require('node:timers/promises')
const { io } = require('socket.io-client')

const port = 3099
const baseURL = `http://127.0.0.1:${port}`
const clients = []
let server
let serverOutput = ''

function nextEvent(socket, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler)
      reject(new Error(`Timed out waiting for ${event}\n${serverOutput}`))
    }, 5000)
    function handler(value) {
      clearTimeout(timer)
      resolve(value)
    }
    socket.once(event, handler)
  })
}

async function connect(roomName, name = 'Player') {
  const socket = io(baseURL, { transports: ['websocket'], forceNew: true })
  clients.push(socket)
  await nextEvent(socket, 'connect')
  socket.emit('mynameis', { name })
  if (!roomName) return { socket }
  const initialState = nextEvent(socket, 'initial_state')
  socket.emit('join', { roomName })
  return { socket, state: await initialState }
}

function changeSettings(socket, cardSystemId) {
  return roomAction(socket, 'update_settings', { cardSystemId })
}

function roomAction(socket, event, payload) {
  return new Promise((resolve, reject) => {
    const acknowledge = (error, response) => {
      if (error) reject(error)
      else resolve(response)
    }
    if (payload) socket.timeout(5000).emit(event, payload, acknowledge)
    else socket.timeout(5000).emit(event, acknowledge)
  })
}

before(async () => {
  server = spawn(process.execPath, ['build/server/index.js'], {
    env: { ...process.env, NODE_ENV: 'production', PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.on('data', (data) => { serverOutput += data })
  server.stderr.on('data', (data) => { serverOutput += data })
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(serverOutput)
    try {
      if ((await fetch(baseURL)).ok) return
    } catch { /* Wait for the server to listen. */ }
    await delay(50)
  }
  throw new Error(`Server did not start\n${serverOutput}`)
})

afterEach(() => {
  clients.splice(0).forEach((socket) => socket.disconnect())
})

after(() => {
  server?.kill()
})

test('new rooms start with T-shirt sizes', async () => {
  const { state } = await connect('DFLT')
  assert.equal(state.cardSystemId, 'tshirt')
  assert.equal(state.isRevealed, false)
  assert.equal(state.userValue, null)
})

test('settings sync to every participant, clear votes and persist for late joins', async () => {
  const first = await connect('SYNC', 'Alice')
  const second = await connect('SYNC', 'Bob')
  const voteReceived = nextEvent(second.socket, 'player_voted')
  first.socket.emit('vote', { voteValue: 'M' })
  assert.equal((await voteReceived).value, 'M')
  const revealed = nextEvent(second.socket, 'show_all')
  const secondVote = nextEvent(first.socket, 'player_voted')
  second.socket.emit('vote', { voteValue: 'S' })
  await secondVote
  first.socket.emit('show_all')
  await revealed

  const firstUpdate = nextEvent(first.socket, 'settings_changed')
  const secondUpdate = nextEvent(second.socket, 'settings_changed')
  assert.deepEqual(await changeSettings(first.socket, 'fibonacci'), { ok: true })
  assert.equal((await firstUpdate).cardSystemId, 'fibonacci')
  assert.equal((await secondUpdate).cardSystemId, 'fibonacci')

  const lateJoin = await connect('SYNC', 'Charlie')
  assert.equal(lateJoin.state.cardSystemId, 'fibonacci')
  assert.equal(lateJoin.state.isRevealed, false)
  assert.ok(lateJoin.state.players.every((player) => player.value === null))
})

test('the creator is the host and other players cannot manage settings or rounds', async () => {
  const host = await connect('HOST', 'Host')
  const member = await connect('HOST', 'Member')
  const outsider = await connect()
  assert.equal(host.state.hostId, host.state.id)
  assert.equal(member.state.hostId, host.state.id)
  assert.equal((await roomAction(host.socket, 'show_all')).ok, false)
  const voted = nextEvent(member.socket, 'player_voted')
  host.socket.emit('vote', { voteValue: 'M' })
  await voted
  const otherVote = nextEvent(host.socket, 'player_voted')
  member.socket.emit('vote', { voteValue: 'S' })
  await otherVote
  for (const client of [member, outsider]) {
    assert.equal((await changeSettings(client.socket, 'fibonacci')).ok, false)
    assert.equal((await roomAction(client.socket, 'show_all')).ok, false)
    assert.equal((await roomAction(client.socket, 'reveal')).ok, false)
    assert.equal((await roomAction(client.socket, 'reset')).ok, false)
    assert.equal((await roomAction(client.socket, 'transfer_host', { playerId: member.state.id })).ok, false)
  }
  const unchanged = nextEvent(host.socket, 'initial_state')
  host.socket.emit('join', { roomName: 'HOST' })
  const state = await unchanged
  assert.equal(state.isRevealed, false)
  assert.equal(state.userValue, 'M')
  assert.equal(state.players[0].value, 'S')
  assert.equal((await roomAction(host.socket, 'show_all')).ok, true)
  assert.equal((await roomAction(host.socket, 'reset')).ok, true)
})

test('the host can hand off controls only to an active player in the same room', async () => {
  const host = await connect('PASS')
  const member = await connect('PASS')
  const otherRoom = await connect('ELSE')
  for (const playerId of ['__proto__', 'constructor', 'missing', otherRoom.state.id]) {
    assert.equal((await roomAction(host.socket, 'transfer_host', { playerId })).ok, false)
  }
  const update = nextEvent(member.socket, 'host_changed')
  assert.equal((await roomAction(host.socket, 'transfer_host', { playerId: member.state.id })).ok, true)
  assert.equal((await update).hostId, member.state.id)
  assert.equal((await changeSettings(host.socket, 'fibonacci')).ok, false)
  assert.equal((await changeSettings(member.socket, 'fibonacci')).ok, true)
  const state = nextEvent(member.socket, 'initial_state')
  member.socket.emit('join', { roomName: 'PASS' })
  assert.equal((await state).hostId, member.state.id)
})

test('hosting passes automatically when the host leaves or disconnects', async () => {
  for (const [roomName, disconnect] of [['LEAV', false], ['DISC', true]]) {
    const host = await connect(roomName)
    const member = await connect(roomName)
    const update = nextEvent(member.socket, 'host_changed')
    if (disconnect) host.socket.disconnect()
    else host.socket.emit('leave', { roomId: roomName })
    assert.equal((await update).hostId, member.state.id)
    assert.equal((await changeSettings(member.socket, 'sequential')).ok, true)
  }
})

test('spectators never inherit hosting and a new player can host an otherwise empty room', async () => {
  const host = await connect('SPEC')
  await changeSettings(host.socket, 'fibonacci')
  const members = []
  for (let index = 0; index < 7; index++) members.push(await connect('SPEC'))
  const spectator = await connect('SPEC')
  assert.equal(spectator.state.spectator, true)
  assert.equal((await roomAction(host.socket, 'transfer_host', { playerId: spectator.state.id })).ok, false)
  for (const member of members) {
    const removed = nextEvent(spectator.socket, 'player_disconnect')
    member.socket.emit('leave', { roomId: 'SPEC' })
    assert.equal((await removed).playerId, member.state.id)
  }
  const noHost = nextEvent(spectator.socket, 'host_changed')
  host.socket.emit('leave', { roomId: 'SPEC' })
  assert.equal((await noHost).hostId, null)
  assert.equal((await changeSettings(spectator.socket, 'tshirt')).ok, false)
  const newHostEvent = nextEvent(spectator.socket, 'host_changed')
  const newHost = await connect('SPEC')
  assert.equal(newHost.state.hostId, newHost.state.id)
  assert.equal((await newHostEvent).hostId, newHost.state.id)
  assert.equal(newHost.state.cardSystemId, 'fibonacci')
})

test('coffee is a valid, revealable and resettable vote in every deck', async () => {
  const host = await connect('CAFE')
  const member = await connect('CAFE')
  for (const system of ['tshirt', 'fibonacci', 'powersOfTwo', 'sequential']) {
    await changeSettings(host.socket, system)
    const voted = nextEvent(member.socket, 'player_voted')
    host.socket.emit('vote', { voteValue: '☕' })
    assert.equal((await voted).value, '☕')
    const memberVote = nextEvent(host.socket, 'player_voted')
    member.socket.emit('vote', { voteValue: '☕' })
    await memberVote
    const revealed = nextEvent(member.socket, 'show_all')
    assert.equal((await roomAction(host.socket, 'show_all')).ok, true)
    await revealed
    const state = nextEvent(host.socket, 'initial_state')
    host.socket.emit('join', { roomName: 'CAFE' })
    const current = await state
    assert.equal(current.userValue, '☕')
    assert.equal(current.players[0].value, '☕')
    assert.equal((await roomAction(host.socket, 'reset')).ok, true)
  }
})

test('all presets work and an unchanged setting preserves the current round', async () => {
  const first = await connect('SETS')
  const second = await connect('SETS')
  for (const [system, voteValue] of [
    ['fibonacci', '13'],
    ['powersOfTwo', '64'],
    ['sequential', '4'],
    ['tshirt', 'XXL'],
  ]) {
    assert.deepEqual(await changeSettings(first.socket, system), { ok: true })
    const voted = nextEvent(second.socket, 'player_voted')
    first.socket.emit('vote', { voteValue })
    assert.equal((await voted).value, voteValue)
    assert.deepEqual(await changeSettings(first.socket, system), { ok: true })
    const state = nextEvent(first.socket, 'initial_state')
    first.socket.emit('join', { roomName: 'SETS' })
    assert.equal((await state).userValue, voteValue)
  }
})

test('invalid settings, nonplayers and spectators cannot change the room', async () => {
  const first = await connect('AUTH')
  for (const id of ['unknown', '__proto__', 'constructor', null, 2]) {
    assert.equal((await changeSettings(first.socket, id)).ok, false)
  }
  const outsider = await connect()
  assert.equal((await changeSettings(outsider.socket, 'fibonacci')).ok, false)
  for (let index = 0; index < 7; index++) await connect('AUTH')
  const spectator = await connect('AUTH')
  assert.equal(spectator.state.spectator, true)
  assert.equal((await changeSettings(spectator.socket, 'fibonacci')).ok, false)
  const state = nextEvent(first.socket, 'initial_state')
  first.socket.emit('join', { roomName: 'AUTH' })
  assert.equal((await state).spectator, false)
})

test('votes outside the selected deck are ignored and clearing a vote still works', async () => {
  const first = await connect('VOTE')
  const second = await connect('VOTE')
  await changeSettings(first.socket, 'sequential')
  first.socket.emit('vote', { voteValue: 'XXL' })
  const state = nextEvent(first.socket, 'initial_state')
  first.socket.emit('join', { roomName: 'VOTE' })
  assert.equal((await state).userValue, null)
  const voted = nextEvent(second.socket, 'player_voted')
  first.socket.emit('vote', { voteValue: '0' })
  assert.equal((await voted).value, '0')
  const cleared = nextEvent(second.socket, 'player_voted')
  first.socket.emit('vote', { voteValue: null })
  assert.equal((await cleared).value, null)
})

test('settings stay isolated between rooms and leaving revokes editing access', async () => {
  const first = await connect('ONE1')
  const second = await connect('TWO2')
  await changeSettings(first.socket, 'powersOfTwo')
  const otherState = nextEvent(second.socket, 'initial_state')
  second.socket.emit('join', { roomName: 'TWO2' })
  assert.equal((await otherState).cardSystemId, 'tshirt')
  first.socket.emit('leave', { roomId: 'ONE1' })
  assert.equal((await changeSettings(first.socket, 'fibonacci')).ok, false)
})
