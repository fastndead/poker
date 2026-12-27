export const COFFEE_CARD = '☕'

export const CARD_SYSTEMS = {
  tshirt: {
    name: 'T-shirt sizes',
    description: 'Size work from extra small to extra large.',
    cards: ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', COFFEE_CARD],
  },
  fibonacci: {
    name: 'Fibonacci',
    description: 'Leave more room for uncertainty as estimates grow.',
    cards: ['0', '1', '2', '3', '5', '8', '13', '21', '?', COFFEE_CARD],
  },
  powersOfTwo: {
    name: 'Powers of two',
    description: 'Double the estimate at each step.',
    cards: ['0', '1', '2', '4', '8', '16', '32', '64', '?', COFFEE_CARD],
  },
  sequential: {
    name: 'Sequential',
    description: 'Keep estimates on a simple, compact scale.',
    cards: ['0', '1', '2', '3', '4', '5', '?', COFFEE_CARD],
  },
}

export type CardSystemId = keyof typeof CARD_SYSTEMS

export const DEFAULT_CARD_SYSTEM_ID: CardSystemId = 'tshirt'

export function isCardSystemId(value: unknown): value is CardSystemId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(CARD_SYSTEMS, value)
}

export type SettingsResponse = { ok: true } | { ok: false; error: string }
