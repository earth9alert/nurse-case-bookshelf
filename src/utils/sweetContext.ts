import { createContext, useContext } from 'react'
import { DEFAULT_SWEET, type SweetDoc } from './sweet'

/** The "ข้อความจากแฟน" settings of the signed-in account (provided by App) */
export const SweetContext = createContext<SweetDoc>(DEFAULT_SWEET)

export const useSweet = () => useContext(SweetContext)
