import { useEffect, useRef, useState } from 'react'
import {
  getBusState,
  setBusVolume,
  setBusPan,
  toggleBusMute,
  toggleBusSolo,
  getBusLevel
} from '../lib/virtualInstruments.js'

const STRIPS = [
  { id: 'keys', label: 'KEYS', color: '#F2A93B' },
  { id: 'drums', label: 'DRUMS', color: '#C1443C' },
  { id: 'click', label: 'CLICK', color: '#5CA595' }
]

function levelColor(v) {
  if (v > 0.85) return '#ff4d4d'
  if (v > 0.6) return '#F2A93B'
  return '#4CAF50'
}

export default function StudioMixer({ masterVolume, onMasterVolume }) {
  const [buses, setBuses] = useState(() => getBusState())
  const meterRefs = useRef({})
  const masterMeterRef = useRef(null)
  const raf = useRef(null)

  useEffect(() => {
    const loop = () => {
      STRIPS.forEach((s) => {
        const el = meterRefs.current[s.id]
        if (el) {
          const v = getBusLevel(s.id)
          el.style.height = `${Math.round(v * 100)}%`
          el.style.background = levelColor(v)
        }
      })
      if (masterMeterRef.current) {
        const v = getBusLevel('master')
        masterMeterRef.current.style.height = `${Math.round(v * 100)}%`
        masterMeterRef.current.style.background = levelColor(v)
      }
      raf.current = requestAnimationFrame(loop)
    }
    raf.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf.current)
  }, [])

  function refresh() {
    setBuses(getBusState())
  }

  return (
    <div style={{
      background: 'linear-gradient(180deg, #23201b 0%, #171512 100%)',
      border: '1px solid var(--line-strong)',
      borderRadius: 20,
      padding: 16,
      marginBottom: 14,
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <div style={{ fontWeight: 900, fontSize: 13, letterSpacing: 2, color: 'var(--amber)' }}>● MIXER</div>
        <div style={{ fontSize: 10, opacity: 0.5, letterSpacing: 1 }}>M = MUTE · S = SOLO</div>
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'space-around' }}>
        {STRIPS.map((s) => {
          const st = buses[s.id] || { vol: 0.9, pan: 0, mute: false, solo: false }
          return (
            <div key={s.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1 }}>
              <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 1, color: s.color }}>{s.label}</div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
                {/* Meter */}
                <div style={{ width: 8, height: 110, background: 'rgba(0,0,0,0.6)', borderRadius: 4, position: 'relative', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' }}>
                  <div
                    ref={(el) => { meterRefs.current[s.id] = el }}
                    style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '0%', background: '#4CAF50', transition: 'height 0.05s linear' }}
                  />
                </div>
                {/* Fader */}
                <input
                  type="range"
                  min={0}
                  max={120}
                  value={Math.round(st.vol * 100)}
                  onChange={(e) => { setBusVolume(s.id, Number(e.target.value) / 100); refresh() }}
                  style={{ writingMode: 'vertical-lr', direction: 'rtl', width: 28, height: 110, accentColor: s.color, cursor: 'pointer' }}
                  aria-label={`${s.label} volume`}
                />
              </div>
              <div style={{ fontSize: 10, fontWeight: 700, opacity: 0.8 }}>{Math.round(st.vol * 100)}</div>
              {/* Pan */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span style={{ fontSize: 9, opacity: 0.5 }}>L</span>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={Math.round(st.pan * 50)}
                  onChange={(e) => { setBusPan(s.id, Number(e.target.value) / 50); refresh() }}
                  style={{ width: 56, accentColor: 'var(--amber)' }}
                  aria-label={`${s.label} pan`}
                />
                <span style={{ fontSize: 9, opacity: 0.5 }}>R</span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  onClick={() => { toggleBusMute(s.id); refresh() }}
                  style={{
                    width: 30, height: 26, borderRadius: 6, fontSize: 11, fontWeight: 900, cursor: 'pointer',
                    background: st.mute ? '#ff4d4d' : 'rgba(255,255,255,0.07)',
                    color: st.mute ? '#000' : 'var(--paper)',
                    border: '1px solid var(--line-strong)'
                  }}
                >
                  M
                </button>
                <button
                  onClick={() => { toggleBusSolo(s.id); refresh() }}
                  style={{
                    width: 30, height: 26, borderRadius: 6, fontSize: 11, fontWeight: 900, cursor: 'pointer',
                    background: st.solo ? 'var(--amber)' : 'rgba(255,255,255,0.07)',
                    color: st.solo ? '#000' : 'var(--paper)',
                    border: '1px solid var(--line-strong)'
                  }}
                >
                  S
                </button>
              </div>
            </div>
          )
        })}

        {/* Master strip */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, flex: 1, borderLeft: '1px solid var(--line-strong)', paddingLeft: 10 }}>
          <div style={{ fontSize: 10, fontWeight: 900, letterSpacing: 1, color: '#fff' }}>MASTER</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
            <div style={{ width: 8, height: 110, background: 'rgba(0,0,0,0.6)', borderRadius: 4, position: 'relative', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div
                ref={masterMeterRef}
                style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '0%', background: '#4CAF50', transition: 'height 0.05s linear' }}
              />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={masterVolume}
              onChange={(e) => onMasterVolume(Number(e.target.value))}
              style={{ writingMode: 'vertical-lr', direction: 'rtl', width: 28, height: 110, accentColor: '#fff', cursor: 'pointer' }}
              aria-label="Master volume"
            />
          </div>
          <div style={{ fontSize: 10, fontWeight: 700, opacity: 0.8 }}>{masterVolume}</div>
          <div style={{ fontSize: 9, opacity: 0.4, marginTop: 22 }}>STEREO OUT</div>
        </div>
      </div>
    </div>
  )
}
