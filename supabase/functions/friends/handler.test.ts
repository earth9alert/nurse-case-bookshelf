import { describe, expect, test, vi } from 'vitest'
import { handle, type Deps } from './handler.ts'

const CODE = 'a'.repeat(32)
const link = { id: 'link', resetFor: null, email: null }

function setup(over: Partial<Deps> = {}) {
  const deps = {
    look: vi.fn<Deps['look']>(async () => ({ kind: 'join', name: 'เมย์', email: null })),
    take: vi.fn<Deps['take']>(async () => link),
    back: vi.fn<Deps['back']>(async () => undefined),
    joined: vi.fn<Deps['joined']>(async () => undefined),
    createUser: vi.fn<Deps['createUser']>(async () => ({ id: 'user' })),
    setPassword: vi.fn<Deps['setPassword']>(async () => null),
    ...over,
  }
  const send = async (body: unknown) => {
    const res = await handle(new Request('https://x.test', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), deps)
    return [res.status, await res.json()] as const
  }
  return { deps, send }
}
const use = { action: 'use', code: CODE, email: ' May@Mail.com ', password: 'longenough' }

describe('the function that makes a friend’s account', () => {
  test('makes it once, under the email typed, and keeps the name from the link', async () => {
    const { deps, send } = setup()
    expect(await send(use)).toEqual([200, { email: 'may@mail.com' }])
    expect(deps.createUser).toHaveBeenCalledWith('may@mail.com', 'longenough')
    expect(deps.joined).toHaveBeenCalledWith('link', 'user')
    expect(deps.back).not.toHaveBeenCalled()
  })

  test('does nothing without a link that works', async () => {
    for (const body of ['', '[]', 'null', '{"action":"use"}', { ...use, code: 'x' }, { ...use, code: [CODE] }]) {
      const { deps, send } = setup()
      expect(await send(body)).toEqual([404, { error: 'link' }])
      expect(deps.look).not.toHaveBeenCalled()
      expect(deps.createUser).not.toHaveBeenCalled()
    }
    const gone = setup({ look: async () => null })
    expect(await gone.send(use)).toEqual([404, { error: 'link' }])
    const raced = setup({ take: async () => null })
    expect(await raced.send(use)).toEqual([404, { error: 'link' }])
    expect(raced.deps.createUser).not.toHaveBeenCalled()
  })

  test('a bad email or password does not use the link up', async () => {
    const { deps, send } = setup()
    expect(await send({ ...use, email: 'may' })).toEqual([400, { error: 'email' }])
    expect(await send({ ...use, password: 'short' })).toEqual([400, { error: 'weak_password' }])
    expect(await send({ ...use, password: 'x'.repeat(73) })).toEqual([400, { error: 'weak_password' }])
    expect(deps.take).not.toHaveBeenCalled()
  })

  test('the link works again when the account could not be made', async () => {
    const taken = setup({ createUser: async () => ({ error: 'email_exists' }) })
    expect(await taken.send(use)).toEqual([409, { error: 'email_exists' }])
    expect(taken.deps.back).toHaveBeenCalledWith('link')
    const down = setup({ createUser: async () => { throw new Error('down') } })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    expect(await down.send(use)).toEqual([500, { error: 'failed' }])
    expect(down.deps.back).toHaveBeenCalledWith('link')
  })

  test('a link for a new password changes only that friend’s, whatever email is sent', async () => {
    const { deps, send } = setup({
      look: async () => ({ kind: 'reset', name: '', email: 'may@mail.com' }),
      take: async () => ({ id: 'link', resetFor: 'may', email: 'may@mail.com' }),
    })
    expect(await send({ ...use, email: 'someone@else.com' })).toEqual([200, { email: 'may@mail.com' }])
    expect(deps.setPassword).toHaveBeenCalledWith('may', 'longenough')
    expect(deps.createUser).not.toHaveBeenCalled()
  })
})
