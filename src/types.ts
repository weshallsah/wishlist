export type Priority = 'high' | 'medium' | 'low'

export interface WishItem {
  id: string
  name: string
  price: number | null
  link: string
  priority: Priority
  bought: boolean
  /** ISO date string, e.g. "2026-08-15" */
  added: string
}

export const PRIORITIES: Priority[] = ['high', 'medium', 'low']

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: 'Must have',
  medium: 'Would love',
  low: 'Someday',
}
