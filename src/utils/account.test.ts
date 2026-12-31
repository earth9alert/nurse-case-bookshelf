import { beforeEach, describe, expect, test, vi } from 'vitest'
import { fakeStorage } from './testStorage'
import { adoptAccount, hasUnsyncedChanges, isDeviceAccount, savedRole, wouldLoseEdits } from './account'

const SHIFTS = 'nurse-bookshelf-shifts', CASES = 'nurse-case-bookshelf-cases', LICENSE = 'nurse-bookshelf-license'
const THEME = 'nurse-bookshelf-theme', PENDING = 'nurse-bookshelf-shifts-pending'

beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage())
  localStorage.setItem('nurse-bookshelf-account', 'nurse')
  localStorage.setItem(SHIFTS, '{"2027-01-01":["night"]}')
  localStorage.setItem(CASES, '[1]')
  localStorage.setItem(LICENSE, '{}')
  localStorage.setItem(THEME, 'dark')
  localStorage.setItem('sb-x-auth-token', '{}')
})
const has = (...keys: string[]) => keys.map((k) => localStorage.getItem(k) !== null)

describe('accounts on one device', () => {
  test('a device from before there were friends belongs to a member, and nothing of it goes', () => {
    expect(savedRole()).toBe('member')
    adoptAccount('nurse', 'member')
    expect(has(SHIFTS, CASES, LICENSE)).toEqual([true, true, true])
  })

  test('another member keeps the shared data, not the personal', () => {
    adoptAccount('second', 'member')
    expect(isDeviceAccount('second')).toBe(true)
    expect(has(SHIFTS, CASES)).toEqual([true, true])
  })

  test('nothing of the library is left for a friend, nor a friend’s roster for a member', () => {
    adoptAccount('may', 'friend')
    expect(savedRole()).toBe('friend')
    expect(has(SHIFTS, CASES, LICENSE)).toEqual([false, false, false])
    // The sign-in just made and the look of the device stay
    expect(has('sb-x-auth-token', THEME)).toEqual([true, true])

    localStorage.setItem(SHIFTS, '{"2027-01-02":["morning"]}')
    adoptAccount('may', 'friend')
    expect(has(SHIFTS)).toEqual([true])
    adoptAccount('nurse', 'member')
    expect(has(SHIFTS)).toEqual([false])
  })

  test('from one friend to the next, and when an account becomes a friend’s, it all goes', () => {
    adoptAccount('may', 'friend')
    localStorage.setItem(SHIFTS, '{}')
    adoptAccount('june', 'friend')
    expect(has(SHIFTS)).toEqual([false])
    adoptAccount('june', 'member')
    localStorage.setItem(CASES, '[1]')
    adoptAccount('june', 'friend')
    expect(has(CASES)).toEqual([false])
  })

  test('edits that never reached the cloud are asked about before they go', () => {
    expect(wouldLoseEdits('may', 'friend')).toBe(false)
    localStorage.setItem(PENDING, '["2027-01-01"]')
    expect(hasUnsyncedChanges()).toBe(true)
    expect(wouldLoseEdits('may', 'friend')).toBe(true)
    expect(wouldLoseEdits('second', 'member')).toBe(false)
    expect(wouldLoseEdits('nurse', 'member')).toBe(false)
  })
})
