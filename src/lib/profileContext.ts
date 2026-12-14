import { createContext, useContext } from 'react'
import type { Profile } from './types'

interface ProfileContextValue {
  profile: Profile
  reloadProfile: () => Promise<void>
}

export const ProfileContext = createContext<ProfileContextValue | null>(null)

/** The signed-in user's profile (daily targets). Only usable after login. */
export function useProfile(): ProfileContextValue {
  const value = useContext(ProfileContext)
  if (!value) throw new Error('useProfile must be used inside <ProfileContext.Provider>')
  return value
}
