import type { Priority, WishItem } from './types'
import { PRIORITIES } from './types'

const SCRIPT_URL_KEY = 'wishlist:scriptUrl'
const LOCAL_ITEMS_KEY = 'wishlist:items'

export function getScriptUrl(): string {
  return localStorage.getItem(SCRIPT_URL_KEY) ?? ''
}

export function setScriptUrl(url: string): void {
  if (url.trim()) {
    localStorage.setItem(SCRIPT_URL_KEY, url.trim())
  } else {
    localStorage.removeItem(SCRIPT_URL_KEY)
  }
}

export function isConnected(): boolean {
  return getScriptUrl() !== ''
}

/**
 * Coerce an item from any source (old Apps Script deployments, old
 * localStorage formats, hand-edited sheet rows) into the current shape.
 * Older versions stored price as a number or null; priority may arrive
 * with any casing or be blank.
 */
function normalize(raw: unknown): WishItem {
  const it = (raw ?? {}) as Record<string, unknown>
  const priority = String(it.priority ?? 'medium').toLowerCase()
  return {
    id: String(it.id ?? ''),
    name: String(it.name ?? ''),
    price: it.price == null ? '' : String(it.price),
    link: String(it.link ?? ''),
    priority: (PRIORITIES as string[]).includes(priority)
      ? (priority as Priority)
      : 'medium',
    bought: it.bought === true || String(it.bought).toUpperCase() === 'TRUE',
    added: String(it.added ?? ''),
  }
}

// ---------- local backend ----------

function readLocal(): WishItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_ITEMS_KEY)
    const items = raw ? (JSON.parse(raw) as unknown[]) : []
    return items.map(normalize)
  } catch {
    return []
  }
}

function writeLocal(items: WishItem[]): WishItem[] {
  localStorage.setItem(LOCAL_ITEMS_KEY, JSON.stringify(items))
  return items
}

// ---------- Apps Script backend ----------

interface ScriptResponse {
  ok: boolean
  items?: WishItem[]
  error?: string
}

async function callScript(body?: object): Promise<WishItem[]> {
  const url = getScriptUrl()
  // POST body is a plain JSON string with no Content-Type header so the
  // browser sends a "simple" request — Apps Script cannot answer CORS
  // preflights (OPTIONS).
  const res = await fetch(
    body ? url : `${url}?action=list`,
    body ? { method: 'POST', body: JSON.stringify(body) } : undefined,
  )
  if (!res.ok) {
    throw new Error(`Google Sheets request failed (HTTP ${res.status})`)
  }
  const data = (await res.json()) as ScriptResponse
  if (!data.ok || !data.items) {
    throw new Error(data.error ?? 'Google Sheets returned an error')
  }
  return data.items.map(normalize)
}

// ---------- public interface ----------

export function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export async function listItems(): Promise<WishItem[]> {
  if (isConnected()) return callScript()
  return readLocal()
}

export async function addItem(item: WishItem): Promise<WishItem[]> {
  if (isConnected()) return callScript({ action: 'add', item })
  return writeLocal([...readLocal(), item])
}

export async function updateItem(item: WishItem): Promise<WishItem[]> {
  if (isConnected()) return callScript({ action: 'update', item })
  return writeLocal(readLocal().map((it) => (it.id === item.id ? item : it)))
}

export async function deleteItem(id: string): Promise<WishItem[]> {
  if (isConnected()) return callScript({ action: 'delete', item: { id } })
  return writeLocal(readLocal().filter((it) => it.id !== id))
}
