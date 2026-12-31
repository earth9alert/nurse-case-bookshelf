import { describe } from 'vitest'
import { ONE, SQUARE, checkFilm } from './filmTests'

describe('the film of the square knot', () => checkFilm('square', ONE, SQUARE))
