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

export function Room() {
  const { roomName } = useParams<{ roomName: string }>()
  const [players, setPlayers] = useState<Player[]>([])
  const [isRevealed, setIsRevealed] = useState<boolean>(false)
  const [spectatorMode, setSpectatorMode] = useState<boolean>(false)
  const [cardSystemId, setCardSystemId] = useState<CardSystemId>(DEFAULT_CARD_SYSTEM_ID)
  const [isSettingsVisible, setIsSettingsVisible] = useState(false)
  const [userValue, setUserValue] = useState<Player['value']>(null)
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
    }: {
      players: Player[]
      spectator: boolean
      cardSystemId: CardSystemId
      isRevealed: boolean
      userValue: Player['value']
    }) => {
      setPlayers(players)
      setSpectatorMode(spectator)
      setCardSystemId(cardSystemId)
      setIsRevealed(isRevealed)
      setUserValue(userValue)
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
    socket.on('connect', joinRoom)
    socket.on('initial_state', handleInitialState)
    socket.on('update', handleUpdate)
    socket.on('player_disconnect', handleDisconnect)
    socket.on('player_voted', handleVote)
    socket.on('show_all', handleShowAll)
    socket.on('reset', handleReset)
    socket.on('settings_changed', handleSettingsChanged)
    socket.on('business_error', handleBusinessError)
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
      socket.emit('leave', { roomId: roomName })
    }
  }, [name, roomName, navigate])

  const handleSaveSettings = useCallback((cardSystemId: CardSystemId) => {
    return new Promise<void>((resolve, reject) => {
      socket.timeout(5000).emit(
        'update_settings',
        { cardSystemId },
        (error: Error | null, response: SettingsResponse) => {
          if (error) {
            reject(new Error('Could not reach the room. Check your connection and try again.'))
          } else if (!response.ok) {
            reject(new Error(response.error))
          } else {
            resolve()
          }
        }
      )
    })
  }, [])

  const handleUserCardChange = useCallback(
    (value: Player['value']) => {
      socket.emit('vote', { voteValue: value })
      setUserValue(value)
    },
    [setUserValue]
  )

  const handleShowAll = useCallback(() => {
    socket.emit('show_all')
  }, [])

  const handleReset = useCallback(() => {
    socket.emit('reset')
  }, [])

  const isMobile = useIsMobile()

  return (
    <div className={'width-screen flex flex-row overflow-hidden'}>
      {!isMobile && <Sidebar onOpenSettings={() => setIsSettingsVisible(true)} />}
      <div className={'relative flex h-screen w-full flex-col items-center justify-between'}>
        <div className='mt-7 flex w-full flex-wrap items-center justify-between gap-3 px-4 md:px-24'>
          <a href='/'>
            <h2 className='inline font-barriecito text-2xl text-primary-emphasis sm:text-3xl'>
              Planning poker
            </h2>
          </a>
          <div className='flex items-center gap-3'>
            <h3 className='inline font-barriecito text-2xl text-primary-emphasis sm:text-3xl'>
              Room: <span className='emphasis-text font-bangers'>{roomName}</span>
            </h3>
            {isMobile && (
              <button
                type='button'
                aria-label='Room settings'
                onClick={() => setIsSettingsVisible(true)}
                className='flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-secondary-idle focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-dark'
              >
                <SettingsIcon />
              </button>
            )}
          </div>
        </div>
        <PlayingDesk
          isRevealed={isRevealed}
          players={players}
          userValue={userValue}
          onShowAll={handleShowAll}
          onReset={handleReset}
        />
        {!spectatorMode && (
          <PlayingCardsInput
            name={name as string}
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
