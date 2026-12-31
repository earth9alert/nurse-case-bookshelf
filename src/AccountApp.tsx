import { Suspense } from 'react'
import App from './App'
import { isFriend } from './hooks/useSupabase'
import { lazyPage } from './utils/lazyPage'

const RosterApp = lazyPage(() => import('./RosterApp').then((m) => m.RosterApp))

/** The library for a member; a friend has a roster of their own and none of the rest */
export function AccountApp() {
  return isFriend() ? <Suspense fallback={null}><RosterApp /></Suspense> : <App />
}
