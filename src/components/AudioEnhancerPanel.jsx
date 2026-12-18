import { useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import {
  ENHANCER_PRESETS,
  getEnhancerState,
  setEnhancerPreset,
  setEnhancerEnabled,
  setEnhancerTone
} from '../lib/audioEnhancer.js'

function ToneSlider({ label, value, onChange }) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
        <span style={{ opacity: 0.7 }}>{label}</span>
        <span style={{ fontWeight: 700 }}>{value > 0 ? `+${value}` : value}</span>
      </div>
      <input
        type="range"
        min={-8}
        max={8}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ width: '100%', accentColor: 'var(--amber)' }}
      />
    </div>
  )
}

export default function AudioEnhancerPanel({ onClose }) {
  const [s, setS] = useState(() => getEnhancerState())

  function refresh() {
    setS(getEnhancerState())
  }

  return (
    <div style={{
      background: 'var(--bg-elevated)',
      border: '1px solid var(--line-strong)',
      borderRadius: 16,
      padding: 16,
      boxShadow: 'var(--shadow)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 14 }}>
          <SlidersHorizontal size={16} color="var(--amber)" />
          Audio Enhancer
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            className={`chip${s.enabled ? ' selected' : ''}`}
            onClick={() => { setEnhancerEnabled(!s.enabled); refresh() }}
            style={{ fontSize: 11, padding: '4px 12px' }}
          >
            {s.enabled ? 'On' : 'Off'}
          </button>
          {onClose && (
            <button className="btn-ghost" onClick={onClose} style={{ padding: 4 }}><X size={16} /></button>
          )}
        </div>
      </div>

      <div className="chip-select" style={{ marginBottom: 12 }}>
        {Object.keys(ENHANCER_PRESETS).map((p) => (
          <button
            key={p}
            type="button"
            className={`chip${s.preset === p ? ' selected' : ''}`}
            onClick={() => { setEnhancerPreset(p); refresh() }}
          >
            {p}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 12 }}>
        <ToneSlider label="Bass" value={s.bass} onChange={(v) => { setEnhancerTone({ bass: v }); refresh() }} />
        <ToneSlider label="Mids" value={s.mid} onChange={(v) => { setEnhancerTone({ mid: v }); refresh() }} />
        <ToneSlider label="Treble" value={s.treble} onChange={(v) => { setEnhancerTone({ treble: v }); refresh() }} />
      </div>
      <p className="field-hint" style={{ marginTop: 10, fontSize: 11 }}>
        Applies to feed playback and your previews. Saved on this device.
      </p>
    </div>
  )
}
