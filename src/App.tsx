import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Priority, WishItem } from './types'
import { PRIORITIES, PRIORITY_LABEL } from './types'
import * as api from './api'
import './App.css'

type Filter = 'all' | 'wanted' | 'got'

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 }

const emptyDraft = {
  name: '',
  price: '',
  link: '',
  priority: 'medium' as Priority,
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

// Change this to your currency symbol if needed (e.g. '$', '€')
const CURRENCY = '₹'

function formatPrice(price: number | null): string | null {
  if (price === null || Number.isNaN(price)) return null
  return `${CURRENCY}${price.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
}

function App() {
  const [items, setItems] = useState<WishItem[]>([])
  const [filter, setFilter] = useState<Filter>('all')
  const [draft, setDraft] = useState(emptyDraft)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [scriptUrl, setScriptUrlInput] = useState(api.getScriptUrl())
  const connected = api.isConnected()

  useEffect(() => {
    void refresh()
  }, [])

  async function refresh() {
    setLoading(true)
    setError(null)
    try {
      setItems(await api.listItems())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  async function runMutation(fn: () => Promise<WishItem[]>) {
    setBusy(true)
    setError(null)
    try {
      setItems(await fn())
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      return false
    } finally {
      setBusy(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const name = draft.name.trim()
    if (!name) return
    const price = draft.price.trim() === '' ? null : Number(draft.price)
    const existing = editingId ? items.find((it) => it.id === editingId) : null
    const item: WishItem = {
      id: existing?.id ?? api.newId(),
      name,
      price: price !== null && Number.isNaN(price) ? null : price,
      link: draft.link.trim(),
      priority: draft.priority,
      bought: existing?.bought ?? false,
      added: existing?.added ?? today(),
    }
    const ok = await runMutation(() =>
      existing ? api.updateItem(item) : api.addItem(item),
    )
    if (ok) {
      setDraft(emptyDraft)
      setEditingId(null)
    }
  }

  function startEdit(item: WishItem) {
    setEditingId(item.id)
    setDraft({
      name: item.name,
      price: item.price === null ? '' : String(item.price),
      link: item.link,
      priority: item.priority,
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setEditingId(null)
    setDraft(emptyDraft)
  }

  function toggleBought(item: WishItem) {
    void runMutation(() => api.updateItem({ ...item, bought: !item.bought }))
  }

  function remove(item: WishItem) {
    if (!window.confirm(`Remove "${item.name}" from your wish list?`)) return
    void runMutation(() => api.deleteItem(item.id))
  }

  function saveConnection(e: FormEvent) {
    e.preventDefault()
    api.setScriptUrl(scriptUrl)
    setShowSettings(false)
    void refresh()
  }

  function disconnect() {
    api.setScriptUrl('')
    setScriptUrlInput('')
    void refresh()
  }

  const visible = useMemo(() => {
    const filtered = items.filter((it) =>
      filter === 'all' ? true : filter === 'got' ? it.bought : !it.bought,
    )
    return [...filtered].sort((a, b) => {
      if (a.bought !== b.bought) return a.bought ? 1 : -1
      const p = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
      return p !== 0 ? p : b.added.localeCompare(a.added)
    })
  }, [items, filter])

  const wantedTotal = useMemo(
    () =>
      items
        .filter((it) => !it.bought && it.price !== null)
        .reduce((sum, it) => sum + (it.price ?? 0), 0),
    [items],
  )

  const counts = {
    all: items.length,
    wanted: items.filter((it) => !it.bought).length,
    got: items.filter((it) => it.bought).length,
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>🎁 Wish List</h1>
        <button
          type="button"
          className={`status-chip ${connected ? 'is-connected' : ''}`}
          onClick={() => setShowSettings((s) => !s)}
          title="Connection settings"
        >
          {connected ? '● Synced with Google Sheets' : '○ Local only'}
        </button>
      </header>

      {showSettings && (
        <section className="panel settings">
          <h2>Google Sheets connection</h2>
          <p>
            Paste the web app URL of the Apps Script attached to your sheet.
            Setup steps are in the project README (about 2 minutes).
          </p>
          <form onSubmit={saveConnection} className="settings-form">
            <input
              type="url"
              placeholder="https://script.google.com/macros/s/…/exec"
              value={scriptUrl}
              onChange={(e) => setScriptUrlInput(e.target.value)}
            />
            <button type="submit" className="primary">
              Save & sync
            </button>
            {connected && (
              <button type="button" onClick={disconnect}>
                Disconnect
              </button>
            )}
          </form>
        </section>
      )}

      {error && (
        <div className="banner error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => void refresh()}>
            Retry
          </button>
        </div>
      )}

      <section className="panel">
        <h2>{editingId ? 'Edit item' : 'Add a wish'}</h2>
        <form onSubmit={handleSubmit} className="add-form">
          <input
            className="grow"
            placeholder="What do you wish for?"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            required
          />
          <input
            type="number"
            min="0"
            step="any"
            placeholder="Price"
            value={draft.price}
            onChange={(e) => setDraft({ ...draft, price: e.target.value })}
          />
          <input
            type="url"
            className="grow"
            placeholder="Link (optional)"
            value={draft.link}
            onChange={(e) => setDraft({ ...draft, link: e.target.value })}
          />
          <select
            value={draft.priority}
            onChange={(e) =>
              setDraft({ ...draft, priority: e.target.value as Priority })
            }
          >
            {PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABEL[p]}
              </option>
            ))}
          </select>
          <button type="submit" className="primary" disabled={busy}>
            {editingId ? 'Save changes' : 'Add'}
          </button>
          {editingId && (
            <button type="button" onClick={cancelEdit}>
              Cancel
            </button>
          )}
        </form>
      </section>

      <nav className="filters">
        {(['all', 'wanted', 'got'] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            className={filter === f ? 'is-active' : ''}
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? 'All' : f === 'wanted' ? 'Still wanted' : 'Got it'}{' '}
            <span className="count">{counts[f]}</span>
          </button>
        ))}
        {wantedTotal > 0 && (
          <span className="total">
            Wanted total: <strong>{formatPrice(wantedTotal)}</strong>
          </span>
        )}
      </nav>

      {loading ? (
        <p className="empty">Loading your wishes…</p>
      ) : visible.length === 0 ? (
        <p className="empty">
          {items.length === 0
            ? 'Nothing here yet — add your first wish above!'
            : 'No items match this filter.'}
        </p>
      ) : (
        <ul className="items">
          {visible.map((item) => {
            const price = formatPrice(item.price)
            return (
              <li
                key={item.id}
                className={`item ${item.bought ? 'is-bought' : ''}`}
              >
                <label className="check">
                  <input
                    type="checkbox"
                    checked={item.bought}
                    onChange={() => toggleBought(item)}
                    disabled={busy}
                  />
                </label>
                <div className="item-body">
                  <div className="item-title">
                    <span className="item-name">{item.name}</span>
                    <span className={`badge badge-${item.priority}`}>
                      {PRIORITY_LABEL[item.priority]}
                    </span>
                  </div>
                  <div className="item-meta">
                    {price && <span>{price}</span>}
                    {item.link && (
                      <a href={item.link} target="_blank" rel="noreferrer">
                        View ↗
                      </a>
                    )}
                    <span className="muted">added {item.added}</span>
                  </div>
                </div>
                <div className="item-actions">
                  <button type="button" onClick={() => startEdit(item)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => remove(item)}
                  >
                    Delete
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

export default App
