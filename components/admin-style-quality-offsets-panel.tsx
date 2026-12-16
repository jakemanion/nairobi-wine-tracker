'use client'

import { useState, type CSSProperties } from 'react'
import {
  adminSaveStyleQualityOffsets,
} from '@/app/admin/actions'
import {
  DEFAULT_STYLE_QUALITY_OFFSETS,
  type StyleQualityOffsetEntry,
} from '@/lib/ratings/quality-rating'

type AdminStyleQualityOffsetsPanelProps = {
  initialEntries: StyleQualityOffsetEntry[]
}

const STYLE_DISPLAY_ORDER = [
  'Red',
  'White',
  'Rosé',
  'Sparkling',
  'Sweet Red',
  'Sweet White',
  'Sweet Rosé',
  'Desert Wine',
] as const

const tableStyle: CSSProperties = {
  borderCollapse: 'collapse',
  width: '100%',
  maxWidth: 480,
  fontSize: 13,
}

const thStyle: CSSProperties = {
  textAlign: 'left',
  padding: '6px 8px',
  borderBottom: '1px solid #ddd',
  color: '#555',
  fontWeight: 600,
}

const tdStyle: CSSProperties = {
  padding: '4px 8px',
  borderBottom: '1px solid #eee',
}

const inputStyle: CSSProperties = {
  width: 80,
  font: 'inherit',
  fontSize: 13,
  border: '1px solid #99a',
  borderRadius: 3,
  padding: '2px 6px',
}

function sortEntries(entries: StyleQualityOffsetEntry[]): StyleQualityOffsetEntry[] {
  const orderIndex = new Map(
    STYLE_DISPLAY_ORDER.map((style, index) => [style.toLowerCase(), index]),
  )
  return [...entries].sort((a, b) => {
    const aIndex = orderIndex.get(a.style.toLowerCase())
    const bIndex = orderIndex.get(b.style.toLowerCase())
    if (aIndex != null && bIndex != null) return aIndex - bIndex
    if (aIndex != null) return -1
    if (bIndex != null) return 1
    return a.style.localeCompare(b.style, undefined, { sensitivity: 'base' })
  })
}

function entriesFromDefaults(): StyleQualityOffsetEntry[] {
  return sortEntries([...DEFAULT_STYLE_QUALITY_OFFSETS])
}

export function AdminStyleQualityOffsetsPanel({
  initialEntries,
}: AdminStyleQualityOffsetsPanelProps) {
  const [entries, setEntries] = useState<StyleQualityOffsetEntry[]>(() =>
    initialEntries.length > 0 ? sortEntries(initialEntries) : entriesFromDefaults(),
  )
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  function patchRow(index: number, patch: Partial<StyleQualityOffsetEntry>) {
    setEntries((current) =>
      current.map((row, i) => (i === index ? { ...row, ...patch } : row)),
    )
  }

  function addRow() {
    setEntries((current) => [...current, { style: '', offset: 0 }])
  }

  function removeRow(index: number) {
    setEntries((current) => current.filter((_, i) => i !== index))
  }

  async function handleSave() {
    setBusy(true)
    setError(null)
    setMessage(null)
    const result = await adminSaveStyleQualityOffsets(entries)
    setBusy(false)
    if (result.error) {
      setError(result.error)
      return
    }
    setMessage(`Saved ${result.saved} style offsets.`)
  }

  function handleResetDefaults() {
    setEntries(entriesFromDefaults())
    setMessage(null)
    setError(null)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto' }}>
      <p style={{ margin: 0, fontSize: 13, color: '#555', maxWidth: 560 }}>
        Add or subtract stars from calculated quality for every wine of a given type. Per-wine
        overrides ignore this modifier. Stored <code>quality_rating</code> values are not changed.
      </p>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button type="button" disabled={busy} onClick={() => void handleSave()}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button type="button" disabled={busy} onClick={addRow}>
          Add row
        </button>
        <button type="button" disabled={busy} onClick={handleResetDefaults}>
          Reset to defaults
        </button>
        {message ? <span style={{ color: '#0a7', fontSize: 13 }}>{message}</span> : null}
        {error ? <span style={{ color: '#c05050', fontSize: 13 }}>{error}</span> : null}
      </div>

      <table style={tableStyle}>
        <thead>
          <tr>
            <th style={thStyle}>Type</th>
            <th style={thStyle}>Offset</th>
            <th style={thStyle} />
          </tr>
        </thead>
        <tbody>
          {entries.map((row, index) => (
            <tr key={index}>
              <td style={tdStyle}>
                <input
                  style={{ ...inputStyle, width: 140 }}
                  value={row.style}
                  disabled={busy}
                  onChange={(event) => patchRow(index, { style: event.target.value })}
                  aria-label={`Style row ${index + 1}`}
                />
              </td>
              <td style={tdStyle}>
                <input
                  style={inputStyle}
                  type="number"
                  min={-5}
                  max={5}
                  step={0.25}
                  value={row.offset}
                  disabled={busy}
                  onChange={(event) => {
                    const n = Number(event.target.value)
                    if (Number.isFinite(n)) patchRow(index, { offset: n })
                  }}
                  aria-label={`Offset row ${index + 1}`}
                />
              </td>
              <td style={tdStyle}>
                <button
                  type="button"
                  disabled={busy || entries.length <= 1}
                  onClick={() => removeRow(index)}
                >
                  Remove
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
