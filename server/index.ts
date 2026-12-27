import express, { Express, Request, Response } from 'express'
import session from 'express-session'
import path from 'path'
import cors from 'cors'
import { Server, Socket } from 'socket.io'
import {
  CARD_SYSTEMS,
  CardSystemId,
  DEFAULT_CARD_SYSTEM_ID,
  isCardSystemId,
  SettingsResponse,
} from '../shared/cardSystems'

const isDev = process.env.NODE_ENV !== 'production'
const port = Number(process.env.PORT) || 8080

const app: Express = express()

const users: Record<string, Player> = {}

const rooms: Record<string, { [userId: string]: Player }> = {}
const roomSettings: Record<string, {
  cardSystemId: CardSystemId
  isRevealed: boolean
  hostId: string | null
}> = {}

const createNewUser = (name: string, id: string) => {
  console.log(`New user: ${name}`)

  users[id] = {
    id: id,
    value: null,
    name: name,
  }

  return users[id]
}

const createRoom = (name: string) => {
  if (name.length !== 4) {
    throw 'Error: room name is incorrect. It should be 4 letters/digits'
  }
  rooms[name.toUpperCase()] = {}
  roomSettings[name.toUpperCase()] = {
    cardSystemId: DEFAULT_CARD_SYSTEM_ID,
    isRevealed: false,
    hostId: null,
  }
}

const broadcastUpdate = (socket: Socket, roomName: string) => {
  const room = rooms[roomName]
  const serializedRoom = Object.keys(room)
    .filter((userId) => userId === socket.request.session.id)
    .map((userId) => room[userId])
  socket.broadcast.to(roomName).emit('update', { players: serializedRoom })
}

app.use(
  cors({
    origin: isDev && 'http://localhost:3000',
    methods: ['GET', 'POST'],
    credentials: true,
  })
)
app.use(express.static(path.join(__dirname, '..')))
const sessionMiddleware = session({
  secret: 'changeit',
  resave: false,
  saveUninitialized: true,
})

app.use(sessionMiddleware)
app.use(express.json())
app.get('/*', (_req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, '..', 'index.html'))
})

app.post('/mynameis', (req: Request, res: Response) => {
  const name = req.body.name
  const sessionId = req.session.id

  createNewUser(name, sessionId)

  res.sendStatus(200)
})

const server = app.listen(port, () => {
  console.log(`⚡️[server]: Server is running at http://localhost:${port}`)
})

const io = new Server(server, {
  cors: {
    origin: isDev && 'http://localhost:3000',
    methods: ['GET', 'POST'],
    credentials: true,
  },
})

io.engine.use(sessionMiddleware)

type Acknowledge = (response: SettingsResponse) => void

function reply(acknowledge: Acknowledge | undefined, response: SettingsResponse) {
  if (typeof acknowledge === 'function') acknowledge(response)
}

function getHostedRoom(socket: Socket) {
  const sessionId = socket.request.session.id
  return [...socket.rooms].find((name) =>
    rooms[name]?.[sessionId] && roomSettings[name]?.hostId === sessionId
  )
}

function ensureHost(roomName: string) {
  const settings = roomSettings[roomName]
  if (!settings || (settings.hostId && rooms[roomName][settings.hostId])) return
  settings.hostId = Object.keys(rooms[roomName])[0] ?? null
  io.in(roomName).emit('host_changed', { hostId: settings.hostId })
}

function removePlayer(socket: Socket, roomName: string, remainingSockets: number) {
  const room = rooms[roomName]
  if (!room) return
  const sessionId = socket.request.session.id
  const hasOtherConnection = [...(io.sockets.adapter.rooms.get(roomName) ?? [])].some((id) =>
    id !== socket.id && io.sockets.sockets.get(id)?.request.session.id === sessionId
  )
  if (!hasOtherConnection && room[sessionId]) {
    delete room[sessionId]
    socket.broadcast.to(roomName).emit('player_disconnect', { playerId: sessionId })
    ensureHost(roomName)
  }
  if (remainingSockets === 0) {
    delete rooms[roomName]
    delete roomSettings[roomName]
  }
}

export type Card = {
  value?: string
}

export type Player = {
  id: string
  value: string | null
  name: string
}

io.on('connection', (socket) => {
  const sessionId = socket.request.session.id

  socket.on('mynameis', ({ name }: { name: string }) => {
    if (users[sessionId]) {
      users[sessionId].name = name
    } else {
      createNewUser(name, sessionId)
    }
    socket.emit('mynameis', { name })
  })

  socket.on('join', ({ roomName }: { roomName: string }) => {
    if (typeof roomName !== 'string' || !/^[a-z0-9]{4}$/i.test(roomName)) {
      socket.emit('business_error', { error: 'Room codes must contain four letters or digits.' })
      return
    }
    roomName = roomName.toUpperCase()
    if (!users[sessionId]) {
      createNewUser('Anonimous', sessionId)
    }

    if (!rooms[roomName]) {
      try {
        createRoom(roomName)
      } catch (e) {
        socket.emit('business_error', { error: e })
        return
      }
    }

    const room = rooms[roomName]

    const isRoomFull = !room[sessionId] && Object.keys(room).length >= 8

    if (!isRoomFull) {
      room[sessionId] = users[sessionId]
    }

    socket.join(roomName)
    ensureHost(roomName)
    const serializedRoom = Object.keys(room)
      .filter((key) => key !== sessionId)
      .map((key) => room[key])

    socket.emit('initial_state', {
      players: serializedRoom,
      spectator: isRoomFull,
      id: sessionId,
      ...roomSettings[roomName],
      userValue: room[sessionId]?.value ?? null,
    })

    broadcastUpdate(socket, roomName)
  })

  socket.on('update_settings', (
    payload: unknown,
    acknowledge?: Acknowledge
  ) => {
    const cardSystemId = payload && typeof payload === 'object' && 'cardSystemId' in payload
      ? payload.cardSystemId
      : undefined
    if (!isCardSystemId(cardSystemId)) {
      reply(acknowledge, { ok: false, error: 'Choose a valid card system.' })
      return
    }

    const roomName = getHostedRoom(socket)
    if (!roomName) {
      reply(acknowledge, { ok: false, error: 'Only the room host can change settings.' })
      return
    }

    if (roomSettings[roomName].cardSystemId !== cardSystemId) {
      roomSettings[roomName] = { ...roomSettings[roomName], cardSystemId, isRevealed: false }
      Object.values(rooms[roomName]).forEach((player) => {
        player.value = null
      })
      io.in(roomName).emit('settings_changed', { cardSystemId })
    }
    reply(acknowledge, { ok: true })
  })

  socket.on('transfer_host', (payload: unknown, acknowledge?: Acknowledge) => {
    const roomName = getHostedRoom(socket)
    if (!roomName) {
      reply(acknowledge, { ok: false, error: 'Only the room host can pass hosting to another player.' })
      return
    }
    const playerId = payload && typeof payload === 'object' && 'playerId' in payload
      ? payload.playerId
      : undefined
    if (typeof playerId !== 'string' || !Object.prototype.hasOwnProperty.call(rooms[roomName], playerId)) {
      reply(acknowledge, { ok: false, error: 'Choose a player who is still in this room.' })
      return
    }
    roomSettings[roomName].hostId = playerId
    io.in(roomName).emit('host_changed', { hostId: playerId })
    reply(acknowledge, { ok: true })
  })

  socket.on('vote', ({ voteValue }: { voteValue: string | null }) => {
    socket.rooms.forEach((roomName) => {
      try {
        if (!rooms[roomName]?.[sessionId]) return
        const cards = CARD_SYSTEMS[roomSettings[roomName].cardSystemId].cards
        if (voteValue !== null && !cards.includes(voteValue)) return
        rooms[roomName][sessionId].value = voteValue
        socket.broadcast
          .to(roomName)
          .emit('player_voted', { value: voteValue, playerId: sessionId })
      } catch (e) {
        console.log(e)
        socket.emit('business_error', {
          error: 'Internal server error. Your vote was not counted, Please reload the page',
        })
      }
    })
  })

  const revealCards = (acknowledge?: Acknowledge) => {
    const roomName = getHostedRoom(socket)
    if (!roomName) {
      reply(acknowledge, { ok: false, error: 'Only the room host can reveal cards.' })
      return
    }
    if (Object.values(rooms[roomName]).some((player) => player.value === null)) {
      reply(acknowledge, { ok: false, error: 'Wait for everyone to pick a card.' })
      return
    }
    roomSettings[roomName].isRevealed = true
    io.in(roomName).emit('show_all')
    reply(acknowledge, { ok: true })
  }
  socket.on('show_all', revealCards)
  socket.on('reveal', revealCards)

  socket.on('does_room_exist', ({ roomId }) => {
    if (rooms[roomId]) {
      socket.emit('does_room_exist', { doesRoomExist: true })
    } else {
      socket.emit('does_room_exist', { doesRoomExist: false })
    }
  })

  socket.on('reset', (acknowledge?: Acknowledge) => {
    const roomName = getHostedRoom(socket)
    if (!roomName) {
      reply(acknowledge, { ok: false, error: 'Only the room host can start the next round.' })
      return
    }
    roomSettings[roomName].isRevealed = false
    Object.values(rooms[roomName]).forEach((player) => {
      player.value = null
    })
    io.in(roomName).emit('reset')
    reply(acknowledge, { ok: true })
  })

  socket.on('leave', ({ roomId }: { roomId: string }) => {
    roomId = roomId.toUpperCase()
    if (!socket.rooms.has(roomId)) return
    socket.leave(roomId)
    removePlayer(socket, roomId, io.sockets.adapter.rooms.get(roomId)?.size ?? 0)
  })

  socket.on('disconnecting', () => {
    if (users[sessionId]) {
      socket.rooms.forEach((roomName) => {
        removePlayer(socket, roomName, (io.sockets.adapter.rooms.get(roomName)?.size ?? 1) - 1)
      })
      const hasOtherConnection = [...io.sockets.sockets.values()].some((connection) =>
        connection.id !== socket.id && connection.request.session.id === sessionId
      )
      if (!hasOtherConnection) delete users[sessionId]
    }
  })
})
