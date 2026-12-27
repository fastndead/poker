import { animated, useSpring, useSprings } from '@react-spring/web'
import Button from 'components/Button'
import React, { CSSProperties, useEffect, useMemo, useRef } from 'react'
import type { Player } from '../../types'
import Card from './components/Card'
import EmptyRoomBanner from './components/EmptyRoomBanner'
import { useUserCardSpring } from './hooks/useUserCardSprings'
import { getCardStyle, getPlayerStyle, recalculateFromStateForPlayer } from './utils'

type Props = {
  players: Player[]
  userValue: Player['value']
  isRevealed: boolean
  onShowAll(): void
  onReset(): void
}

export default function PlayingDesk({ players, userValue, onShowAll, onReset, isRevealed }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    recalculateFromStateForPlayer(players)
  }, [players])

  const userCardSpring = useUserCardSpring({
    userCard: userValue,
    containerHeight: ref.current?.offsetHeight,
    containerWidth: ref.current?.offsetWidth,
    isRevealed,
  })

  const [cardsSprings, cardSpringApi] = useSprings(
    players.length,
    (index: number) =>
      getCardStyle({
        containerHeight: ref.current?.offsetHeight,
        containerWidth: ref.current?.offsetWidth,
        index,
        players,
        isRevealed,
      }),
    [players.length, players, isRevealed]
  )

  const [playersSprings] = useSprings(
    players.length,
    (index: number) =>
      getPlayerStyle({
        containerHeight: ref.current?.offsetHeight,
        containerWidth: ref.current?.offsetWidth,
        index,
        players,
      }),
    [cardSpringApi, ref.current, players.length]
  )

  const canShowAll = useMemo(
    () => Boolean(userValue && players.length && !players.find((player) => !player.value)),
    [players, userValue]
  )
  const [showResultsButtonSprings] = useSpring(() => {
    if (canShowAll) {
      return {
        from: {
          opacity: 0,
          y: 10,
        },
        to: {
          opacity: 1,
          y: 0,
        },
      }
    }
    return {
      from: {
        opacity: 0,
      },
    }
  }, [canShowAll])

  return (
    <div className='table-stage relative flex min-h-0 w-full flex-1 items-center justify-center'>
      {Boolean(players.length) && (
        <div className='mobile-players'>
          {players.map((player) => (
            <div
              key={player.id}
              className='mobile-player'
            >
              <span className={player.value ? 'mini-card has-vote' : 'mini-card'}>
                {player.value ? (isRevealed ? player.value : '?') : '–'}
              </span>
              <span>{player.name}</span>
            </div>
          ))}
        </div>
      )}
      <div
        ref={ref}
        className='planning-table'
      >
        {!players.length && <EmptyRoomBanner />}
        {Boolean(players.length) && !canShowAll && (
          <p className='text-center text-sm text-secondary-dark'>
            {userValue ? 'Waiting for the others…' : 'Pick a card. Trust your instinct.'}
          </p>
        )}
        {canShowAll && (
          <animated.div
            style={{
              ...showResultsButtonSprings,
            }}
          >
            <Button
              htmlType='button'
              type='primary'
              className='w-56 max-w-full'
              onClick={isRevealed ? onReset : onShowAll}
              label={isRevealed ? 'Next round' : 'Show results'}
            />
          </animated.div>
        )}
      </div>
      {players.map(({ id, name, value }, index) => {
        return (
          <div
            key={id}
            className='desktop-player'
          >
            <Card
              value={value}
              isRevealed={isRevealed}
              animationProp={{
                ...cardsSprings[index],
              }}
            />
            <animated.div
              className='player-name absolute'
              style={{
                ...playersSprings[index],
              }}
            >
              <span>{name}</span>
            </animated.div>
          </div>
        )
      })}

      {userValue && (
        <div className='desktop-player'>
          <Card
            value={userValue || ''}
            isRevealed={isRevealed}
            animationProp={{
              ...(userCardSpring as unknown as CSSProperties),
            }}
          />
        </div>
      )}
    </div>
  )
}
