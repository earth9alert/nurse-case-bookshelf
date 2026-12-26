import { SUTURES } from '../data/sutures'
import { anatomyCards } from './anatomyCards'
import { POSITIONS } from '../data/positions'
import { positionCards } from './positionCards'
import { sutureCards } from './sutureCards'
import type { Flashcard } from './flashcardDeck'

/** Every card of the built-in guides. Fetched only when one of them is due (see useDueCards) */
export const guideCards: Flashcard[] = [...anatomyCards(), ...sutureCards(SUTURES), ...positionCards(POSITIONS)]
