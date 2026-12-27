import React, { useCallback, useMemo } from 'react'
import { animated, useSprings } from '@react-spring/web'
import { Player } from 'pages/room/types'
import { useWindowSize } from 'hooks/useWindowSize'
import styles from './PlayingCardsInput.module.css'
import { COFFEE_CARD } from '../../../../../shared/cardSystems'

type Props = {
  cards: string[]
  userValue: string | null
  onChange(value: Player['value']): void
  name?: string
}

function getCardConfigFactory(
  selectedIndex: number | number[],
  cardsAmount: number,
  cardSize: { width: number; height: number },
  maxSpread: number
) {
  return (index: number) => {
    const isSelected = Array.isArray(selectedIndex)
      ? selectedIndex.includes(index)
      : selectedIndex === index
    const offset = index - (cardsAmount - 1) / 2
    const distance = Math.abs(offset)
    const widthForOneCard = cardSize.width * 0.7
    const maxWidth = Math.min((cardsAmount * widthForOneCard) / 2, maxSpread)
    const rotateValue = offset * 5
    const xValue = offset * maxWidth / Math.max(1, (cardsAmount - 1) / 2)
    const yValue = distance * 3 + Math.max(0, distance - 1) * 10

    if (isSelected) {
      const coef = 30

      return {
        y: yValue - coef * Math.cos(rotateValue * (Math.PI / 180)),
        x: xValue + coef * Math.cos((90 - rotateValue) * (Math.PI / 180)),
        rotate: rotateValue,
        zIndex: index,
      }
    }

    return {
      y: yValue,
      x: xValue,
      rotate: rotateValue,
      zIndex: index,
    }
  }
}

export default function PlayingCardsInput({ onChange, cards, userValue, name }: Props) {
  const [width] = useWindowSize()
  const isCompact = width <= 1300
  const isPhone = width <= 540
  const isTiny = width < 360
  const cardSize = useMemo(
    () => ({
      width: isTiny ? 44 : isPhone ? 50 : isCompact ? 66 : 100,
      height: isTiny ? 74 : isPhone ? 84 : isCompact ? 106 : 160,
    }),
    [isCompact, isPhone, isTiny]
  )
  const chosenCardIndex = useMemo(() => {
    if (userValue) {
      return cards.findIndex((value) => value === userValue)
    }
    return -1
  }, [cards, userValue])
  const maxSpread = Math.min(230, Math.max(60, (width - cardSize.width - 72) / 2))

  const [springs, api] = useSprings(
    cards.length,
    getCardConfigFactory(chosenCardIndex, cards.length, cardSize, maxSpread),
    [chosenCardIndex, cards, cardSize, maxSpread]
  )

  const handleHover = useCallback(
    (index: number) => () => {
      api.start(getCardConfigFactory([index, chosenCardIndex], cards.length, cardSize, maxSpread))
    },
    [api, chosenCardIndex, cards.length, cardSize, maxSpread]
  )

  const handleHoverEnd = useCallback(
    () => () => {
      api.start(getCardConfigFactory(chosenCardIndex, cards.length, cardSize, maxSpread))
    },
    [api, cards, cardSize, chosenCardIndex, maxSpread]
  )

  const handleClick = useCallback(
    (index: number) => () => {
      if (cards[index] === userValue) {
        onChange(null)
        return
      }
      onChange(cards[index])
    },
    [cards, userValue, onChange]
  )

  return (
    <>
      {name && (
        <div className='my-name'>
          {name}
        </div>
      )}
      <div
        className='card-tray relative bottom-0 w-full md:w-6/12'
        style={{
          height: '23%',
        }}
      >
        <div
          className={
            'playing-cards-input-background absolute h-full w-full ' +
            styles.background
          }
        />
        <div
          className='absolute inset-x-2/4 -translate-x-1/2 scale-90 md:top-0'
          style={{
            ...cardSize,
          }}
        >
          {springs.map((springProps, index) => {
            const card = cards[index]
            return (
              <animated.div
                role='button'
                tabIndex={0}
                aria-label={card === COFFEE_CARD ? 'Vote coffee break' : `Vote ${card}`}
                title={card === COFFEE_CARD ? 'Coffee break' : card}
                aria-pressed={userValue === card}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    handleClick(index)()
                  }
                }}
                onMouseEnter={handleHover(index)}
                onMouseLeave={handleHoverEnd()}
                onClick={handleClick(index)}
                key={card}
                className='z-1 emphasis-text card-background absolute cursor-pointer rounded-lg border border-primary-emphasis bg-white shadow-card focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-dark'
                style={{
                  ...cardSize,
                  ...springProps,
                }}
              >
                <div className={`absolute inset-2/4 flex h-6 w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center text-2xl font-normal ${card === COFFEE_CARD ? 'coffee-value' : ''}`}>
                  {card}
                </div>
              </animated.div>
            )
          })}
        </div>
      </div>
    </>
  )
}
