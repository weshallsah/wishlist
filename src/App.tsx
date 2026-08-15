import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Priority, WishItem } from './types'
import { PRIORITIES, PRIORITY_LABEL } from './types'
import * as api from './api'
import './App.css'

type Filter = 'all' | 'wanted' | 'got'

const PRIORITY_ORDER: Record<Priority, number> = { high: 0, medium: 1, low: 2 }

// Change this to your currency symbol if needed (e.g. '$', '€')
const CURRENCY = '₹'

const emptyDraft = {
  name: '',
  price: '',
  link: '',
  priority: 'medium' as Priority,
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

/**
 * Pull a numeric value out of free-text price like "1299", "1.5k", "₹500",
 * "2,000rs", "1.2 lakh". Returns null if there's no parsable number ("TBD").
 */
function parsePrice(raw: string): number | null {
  const s = raw.trim().toLowerCase().replace(/rs\.?|inr|[₹$€£,\s]/g, '')
  const m = s.match(/^(\d+(?:\.\d+)?)(k|l|lakh|lac|m|cr|crore)?$/)
  if (!m) return null
  const mult: Record<string, number> = {
    k: 1e3,
    l: 1e5,
    lakh: 1e5,
    lac: 1e5,
    m: 1e6,
    cr: 1e7,
    crore: 1e7,
  }
  return parseFloat(m[1]) * (m[2] ? mult[m[2]] : 1)
}

function formatAmount(amount: number): string {
  return `${CURRENCY}${amount.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
}

/** Show a typed price: prettify plain numbers, leave anything else as typed. */
function displayPrice(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return formatAmount(Number(trimmed))
  return trimmed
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
    const existing = editingId ? items.find((it) => it.id === editingId) : null
    const item: WishItem = {
      id: existing?.id ?? api.newId(),
      name,
      price: draft.price.trim(),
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
      price: item.price,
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
        .filter((it) => !it.bought)
        .reduce((sum, it) => sum + (parsePrice(it.price) ?? 0), 0),
    [items],
  )

  const counts = {
    all: items.length,
    wanted: items.filter((it) => !it.bought).length,
    got: items.filter((it) => it.bought).length,
  }
  const progress = counts.all === 0 ? 0 : Math.round((counts.got / counts.all) * 100)

  return (
    <div className="app">
      <div className="glow" aria-hidden="true" />

      <header className="app-header">
        <div className="brand">
          <span className="brand-icon" aria-hidden="true">
            🎁
          </span>
          <div>
            <h1>Wish List</h1>
            <p className="tagline">Everything you're dreaming of, in one place</p>
          </div>
        </div>
        <button
          type="button"
          className={`status-chip ${connected ? 'is-connected' : ''}`}
          onClick={() => setShowSettings((s) => !s)}
          title="Connection settings"
        >
          <span className="dot" aria-hidden="true" />
          {connected ? 'Synced with Google Sheets' : 'Local only'}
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

      {counts.all > 0 && (
        <section className="stats">
          <div className="stats-text">
            <span>
              <strong>{counts.got}</strong> of <strong>{counts.all}</strong>{' '}
              wishes granted
            </span>
            {wantedTotal > 0 && (
              <span className="stats-total">
                Still wishing for <strong>{formatAmount(wantedTotal)}</strong>
              </span>
            )}
          </div>
          <div
            className="progress"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Wishes granted"
          >
            <div className="progress-fill" style={{ width: `${progress}%` }} />
          </div>
        </section>
      )}

      <section className={`panel add-panel ${editingId ? 'is-editing' : ''}`}>
        <h2>{editingId ? '✏️ Edit item' : '✨ Add a wish'}</h2>
        <form onSubmit={handleSubmit} className="add-form">
          <label className="field grow">
            <span>Wish</span>
            <input
              placeholder="What do you wish for?"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              required
            />
          </label>
          <label className="field field-price">
            <span>Price</span>
            <input
              type="text"
              inputMode="text"
              placeholder="e.g. 1299 or 1.5k"
              value={draft.price}
              onChange={(e) => setDraft({ ...draft, price: e.target.value })}
            />
          </label>
          <label className="field grow">
            <span>Link</span>
            <input
              type="url"
              placeholder="https:// (optional)"
              value={draft.link}
              onChange={(e) => setDraft({ ...draft, link: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Priority</span>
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
          </label>
          <div className="form-actions">
            <button type="submit" className="primary" disabled={busy}>
              {editingId ? 'Save changes' : '+ Add wish'}
            </button>
            {editingId && (
              <button type="button" onClick={cancelEdit}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <nav className="filters" aria-label="Filter wishes">
        {(['all', 'wanted', 'got'] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            className={filter === f ? 'is-active' : ''}
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? 'All' : f === 'wanted' ? 'Still wanted' : 'Got it'}
            <span className="count">{counts[f]}</span>
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true">
            ⏳
          </span>
          <p>Loading your wishes…</p>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true">
            {items.length === 0 ? '🌠' : '🔍'}
          </span>
          <p>
            {items.length === 0
              ? 'Nothing here yet — make your first wish above!'
              : 'No items match this filter.'}
          </p>
        </div>
      ) : (
        <ul className="items">
          {visible.map((item) => {
            const price = displayPrice(item.price)
            return (
              <li
                key={item.id}
                className={`item ${item.bought ? 'is-bought' : ''}`}
              >
                <input
                  type="checkbox"
                  className="check"
                  checked={item.bought}
                  onChange={() => toggleBought(item)}
                  disabled={busy}
                  aria-label={
                    item.bought
                      ? `Mark "${item.name}" as still wanted`
                      : `Mark "${item.name}" as got`
                  }
                />
                <div className="item-body">
                  <div className="item-title">
                    <span className="item-name">{item.name}</span>
                    <span className={`badge badge-${item.priority}`}>
                      {PRIORITY_LABEL[item.priority]}
                    </span>
                  </div>
                  <div className="item-meta">
                    {price && <span className="price">{price}</span>}
                    {item.link && (
                      <a href={item.link} target="_blank" rel="noreferrer">
                        View item ↗
                      </a>
                    )}
                    {item.added && (
                      <span className="muted">added {item.added}</span>
                    )}
                  </div>
                </div>
                <div className="item-actions">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    title="Edit"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => remove(item)}
                    title="Delete"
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
