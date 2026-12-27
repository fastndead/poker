import Sidebar from 'components/Sidebar'
import React, { useCallback, useEffect, useState } from 'react'
import {
  CARD_SYSTEMS,
  CardSystemId,
  DEFAULT_CARD_SYSTEM_ID,
  SettingsResponse,
} from '../../../shared/cardSystems'
import PlayingCardsInput from './features/PlayingCardsInput.tsx'
import { useNotifications } from 'hooks/useNotifications'
import PlayingDesk from './features/PlayingDesk'
import { Player } from './types'
import { socket } from 'sockets/socket'
import { useParams, useNavigate } from 'react-router-dom'
import EnterNameModal from 'components/EnterNameModal'
import { useLocalStorage } from 'hooks/useLocalStorage'
import { useIsMobile } from 'hooks/useIsMobile'
import RoomSettings from './features/RoomSettings'
import SettingsIcon from 'assets/settings.svg'

function requestRoomAction(event: string, payload?: Record<string, string>) {
  return new Promise<void>((resolve, reject) => {
    if (!socket.connected) {
      reject(new Error('You are disconnected. Rejoin the room and try again.'))
      return
    }
    const acknowledge = (error: Error | null, response?: SettingsResponse) => {
      if (error || !response) {
        reject(new Error('Could not reach the room. Check your connection and try again.'))
      } else if (!response.ok) {
        reject(new Error(response.error))
      } else {
        resolve()
      }
    }
    if (payload) socket.timeout(5000).emit(event, payload, acknowledge)
    else socket.timeout(5000).emit(event, acknowledge)
  })
}

export function Room() {
  const { roomName } = useParams<{ roomName: string }>()
  const [players, setPlayers] = useState<Player[]>([])
  const [isRevealed, setIsRevealed] = useState<boolean>(false)
  const [spectatorMode, setSpectatorMode] = useState<boolean>(false)
  const [cardSystemId, setCardSystemId] = useState<CardSystemId>(DEFAULT_CARD_SYSTEM_ID)
  const [isSettingsVisible, setIsSettingsVisible] = useState(false)
  const [userValue, setUserValue] = useState<Player['value']>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [hostId, setHostId] = useState<string | null>(null)
  const { addNotification } = useNotifications()
  const navigate = useNavigate()

  const [name, setName] = useLocalStorage<string | null>('userName', null)
  const [isNameModalVisible, setIsNameModalVisible] = useState(false)

  useEffect(() => {
    if (spectatorMode) {
      addNotification({
        type: 'error',
        text: 'This room is full right now, you joined as a spectator',
      })
    }
  }, [addNotification, spectatorMode])

  useEffect(() => {
    if (!name) {
      setIsNameModalVisible(true)
      return
    }

    const joinRoom = () => {
      socket.emit('mynameis', { name })
      socket.emit('join', { roomName })
    }

    const handleInitialState = ({
      players,
      spectator,
      cardSystemId,
      isRevealed,
      userValue,
      id,
      hostId,
    }: {
      players: Player[]
      spectator: boolean
      cardSystemId: CardSystemId
      isRevealed: boolean
      userValue: Player['value']
      id: string
      hostId: string | null
    }) => {
      setPlayers(players)
      setSpectatorMode(spectator)
      setCardSystemId(cardSystemId)
      setIsRevealed(isRevealed)
      setUserValue(userValue)
      setUserId(id)
      setHostId(hostId)
    }

    const handleUpdate = ({ players }: { players: Player[] }) => {
      setPlayers((previous) => [
        ...previous.filter((player) => !players.some(({ id }) => player.id === id)),
        ...players,
      ])
    }

    const handleDisconnect = ({ playerId }: { playerId: string }) => {
      setPlayers((previous) => previous.filter((player) => player.id !== playerId))
    }

    const handleVote = ({ value, playerId }: { value: Player['value']; playerId: string }) => {
      setPlayers((previous) => {
        return previous.map((player) => (player.id === playerId ? { ...player, value } : player))
      })
    }

    const handleShowAll = () => setIsRevealed(true)

    const handleReset = () => {
      setIsRevealed(false)
      setPlayers((previous) => previous.map((player) => ({ ...player, value: null })))
      setUserValue(null)
    }

    const handleSettingsChanged = ({ cardSystemId }: { cardSystemId: CardSystemId }) => {
      setCardSystemId(cardSystemId)
      handleReset()
    }

    const handleBusinessError = () => navigate('/')
    const handleHostChanged = ({ hostId }: { hostId: string | null }) => setHostId(hostId)
    socket.on('connect', joinRoom)
    socket.on('initial_state', handleInitialState)
    socket.on('update', handleUpdate)
    socket.on('player_disconnect', handleDisconnect)
    socket.on('player_voted', handleVote)
    socket.on('show_all', handleShowAll)
    socket.on('reset', handleReset)
    socket.on('settings_changed', handleSettingsChanged)
    socket.on('business_error', handleBusinessError)
    socket.on('host_changed', handleHostChanged)
    if (socket.connected) joinRoom()

    return () => {
      socket.off('connect', joinRoom)
      socket.off('initial_state', handleInitialState)
      socket.off('update', handleUpdate)
      socket.off('player_disconnect', handleDisconnect)
      socket.off('player_voted', handleVote)
      socket.off('show_all', handleShowAll)
      socket.off('reset', handleReset)
      socket.off('settings_changed', handleSettingsChanged)
      socket.off('business_error', handleBusinessError)
      socket.off('host_changed', handleHostChanged)
      socket.emit('leave', { roomId: roomName })
    }
  }, [name, roomName, navigate])

  const handleSaveSettings = useCallback((cardSystemId: CardSystemId) => {
    return requestRoomAction('update_settings', { cardSystemId })
  }, [])

  const handleTransferHost = useCallback((playerId: string) => {
    return requestRoomAction('transfer_host', { playerId })
  }, [])
  const handleUserCardChange = useCallback(
    (value: Player['value']) => {
      socket.emit('vote', { voteValue: value })
      setUserValue(value)
    },
    [setUserValue]
  )

  const handleShowAll = useCallback(() => {
    void requestRoomAction('show_all').catch((error: Error) => {
      addNotification({ type: 'error', text: error.message })
    })
  }, [addNotification])

  const handleReset = useCallback(() => {
    void requestRoomAction('reset').catch((error: Error) => {
      addNotification({ type: 'error', text: error.message })
    })
  }, [addNotification])

  const isMobile = useIsMobile()
  const isHost = !spectatorMode && userId !== null && hostId === userId
  const hostName = hostId === userId ? name : players.find(({ id }) => id === hostId)?.name

  return (
    <div className='room-shell'>
      {!isMobile && <Sidebar onOpenSettings={() => setIsSettingsVisible(true)} />}
      <div className='room-layout'>
        <header className='room-header'>
          <div>
            <a href='/'>
              <h2 className='font-barriecito text-3xl text-secondary-dark'>
                Planning poker
              </h2>
            </a>
            <p
              className='mt-1 text-xs text-secondary-dark'
              aria-live='polite'
            >
              {isHost ? 'You’re the host' : hostName ? `Host: ${hostName}` : 'Choosing a host…'}
            </p>
          </div>
          <div className='flex items-center gap-3'>
            <span className='room-code'>Room <strong>{roomName}</strong></span>
            {isMobile && (
              <button
                type='button'
                aria-label='Room settings'
                onClick={() => setIsSettingsVisible(true)}
                className='close-button'
              >
                <SettingsIcon />
              </button>
            )}
          </div>
        </header>
        <PlayingDesk
          isRevealed={isRevealed}
          players={players}
          userValue={userValue}
          onShowAll={handleShowAll}
          onReset={handleReset}
          isHost={isHost}
          hostId={hostId}
          isSpectator={spectatorMode}
        />
        {!spectatorMode && (
          <PlayingCardsInput
            name={isHost ? `${name} · host` : name as string}
            onChange={handleUserCardChange}
            userValue={userValue}
            cards={CARD_SYSTEMS[cardSystemId].cards}
          />
        )}
      </div>
      {isSettingsVisible && (
        <RoomSettings
          cardSystemId={cardSystemId}
          spectatorMode={spectatorMode}
          canEdit={isHost}
          players={players}
          onTransferHost={handleTransferHost}
          onClose={() => setIsSettingsVisible(false)}
          onSave={handleSaveSettings}
        />
      )}
      <EnterNameModal
        isVisible={isNameModalVisible}
        onClose={(inputName: string) => {
          setIsNameModalVisible(false)
          setName(inputName)
        }}
      />
    </div>
  )
}
