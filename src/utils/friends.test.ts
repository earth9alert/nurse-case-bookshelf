import { expect, test } from 'vitest'
import { inviteText, joinCodeOf, joinLink } from './friends'

const CODE = '0123456789abcdef0123456789abcdef'

test('a link opens the app at its code, which stays out of the address the server sees', () => {
  const url = new URL(joinLink('https://app.test', CODE))
  expect(joinCodeOf(url.hash)).toBe(CODE)
  expect(url.pathname + url.search).not.toContain(CODE)
  expect(url.searchParams.get('app')).toBe('roster')
  expect(inviteText(url.href).endsWith(url.href)).toBe(true)
})

test('nothing else in the address counts as a code', () => {
  for (const hash of ['', '#join=', `#join=${CODE}0`, `#join=${CODE.toUpperCase()}`, `#access_token=${CODE}`, `#x&join=${CODE}`]) {
    expect(joinCodeOf(hash)).toBeNull()
  }
})
