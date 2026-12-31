import { describe } from 'vitest'
import { GRANNY, ONE, checkFilm } from './filmTests'

describe('the film of the granny knot', () => checkFilm('granny', ONE, GRANNY))
