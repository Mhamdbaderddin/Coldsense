import type { UserRole } from './session'

export type Viewer = {
  role: UserRole
  locationIds: string[]
}

export function seesEveryPlace(viewer?: Viewer): boolean {
  return !viewer || viewer.role === 'owner'
}
