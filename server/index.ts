import express, { Express, NextFunction, Request, Response } from 'express'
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
const roomSettings: Record<string, { cardSystemId: CardSystemId; isRevealed: boolean }> = {}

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

  res.send(200)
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

  socket.on('reveal', () => {
    socket.rooms.forEach((roomName) => {
      if (rooms[roomName]) {
        socket.broadcast.to(roomName).emit('reveal')
      }
    })
  })

  socket.on('join', ({ roomName }: { roomName: string }) => {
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
    acknowledge?: (response: SettingsResponse) => void
  ) => {
    const reply = (response: SettingsResponse) => {
      if (typeof acknowledge === 'function') acknowledge(response)
    }
    const cardSystemId = payload && typeof payload === 'object' && 'cardSystemId' in payload
      ? payload.cardSystemId
      : undefined
    if (!isCardSystemId(cardSystemId)) {
      reply({ ok: false, error: 'Choose a valid card system.' })
      return
    }

    const roomName = [...socket.rooms].find((name) => rooms[name]?.[sessionId])
    if (!roomName) {
      reply({ ok: false, error: 'Only players in the room can change settings.' })
      return
    }

    if (roomSettings[roomName].cardSystemId !== cardSystemId) {
      roomSettings[roomName] = { cardSystemId, isRevealed: false }
      Object.values(rooms[roomName]).forEach((player) => {
        player.value = null
      })
      io.in(roomName).emit('settings_changed', { cardSystemId })
    }
    reply({ ok: true })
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

  socket.on('show_all', () => {
    socket.rooms.forEach((roomName) => {
      if (!rooms[roomName]) return
      roomSettings[roomName].isRevealed = true
      io.in(roomName).emit('show_all')
    })
  })

  socket.on('does_room_exist', ({ roomId }) => {
    if (rooms[roomId]) {
      socket.emit('does_room_exist', { doesRoomExist: true })
    } else {
      socket.emit('does_room_exist', { doesRoomExist: false })
    }
  })

  socket.on('reset', () => {
    socket.rooms.forEach((roomName) => {
      if (rooms[roomName]) {
        roomSettings[roomName].isRevealed = false
        Object.keys(rooms[roomName]).forEach((id) => {
          rooms[roomName][id].value = null
        })
      }
      io.in(roomName).emit('reset')
    })
  })

  socket.on('leave', ({ roomId }: { roomId: string }) => {
    roomId = roomId.toUpperCase()
    if (!socket.rooms.has(roomId)) return
    socket.leave(roomId)
    if (rooms[roomId]) {
      delete rooms[roomId][sessionId]
      socket.broadcast.to(roomId).emit('player_disconnect', { playerId: sessionId })
      if (!io.sockets.adapter.rooms.get(roomId)?.size) {
        delete rooms[roomId]
        delete roomSettings[roomId]
      }
    }
  })

  socket.on('disconnecting', () => {
    if (users[sessionId]) {
      socket.rooms.forEach((roomName) => {
        if (rooms[roomName]) {
          delete rooms[roomName][sessionId]
          socket.broadcast.to(roomName).emit('player_disconnect', { playerId: sessionId })
          if (io.sockets.adapter.rooms.get(roomName)?.size === 1) {
            delete rooms[roomName]
            delete roomSettings[roomName]
          }
        }
      })
      delete users[sessionId]
    }
  })
})
