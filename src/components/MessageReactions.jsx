import { useState } from 'react'
import { SmilePlus } from 'lucide-react'

export const REACTION_EMOJIS = ['❤️', '🔥', '👏', '🎸', '😮', '😂']

export function groupReactions(reactions = [], myId) {
  const groups = {}
  reactions.forEach((r) => {
    if (!groups[r.emoji]) groups[r.emoji] = { emoji: r.emoji, count: 0, mine: false }
    groups[r.emoji].count += 1
    if (r.user_id === myId) groups[r.emoji].mine = true
  })
  return Object.values(groups)
}

export default function MessageReactions({ reactions = [], userId, onToggle, dark = false }) {
  const [showPicker, setShowPicker] = useState(false)
  const groups = groupReactions(reactions, userId)

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
      {groups.map((g) => (
        <button
          key={g.emoji}
          onClick={() => onToggle(g.emoji, g.mine)}
          title={g.mine ? 'Remove reaction' : 'React'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
            fontSize: 12,
            padding: '2px 8px',
            borderRadius: 999,
            border: g.mine ? '1px solid var(--amber)' : '1px solid var(--line)',
            background: g.mine ? 'rgba(242, 169, 59, 0.2)' : dark ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.06)',
            color: 'var(--paper)',
            cursor: 'pointer',
            lineHeight: 1.5
          }}
        >
          <span>{g.emoji}</span>
          <span style={{ fontWeight: 700, fontSize: 11 }}>{g.count}</span>
        </button>
      ))}

      <div style={{ position: 'relative' }}>
        <button
          onClick={() => setShowPicker((v) => !v)}
          title="Add reaction"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 24,
            height: 24,
            borderRadius: '50%',
            border: '1px solid var(--line)',
            background: 'transparent',
            color: 'var(--paper)',
            opacity: 0.55,
            cursor: 'pointer'
          }}
        >
          <SmilePlus size={13} />
        </button>

        {showPicker && (
          <>
            <div
              onClick={() => setShowPicker(false)}
              style={{ position: 'fixed', inset: 0, zIndex: 50 }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: 28,
                left: 0,
                zIndex: 51,
                display: 'flex',
                gap: 2,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--line-strong)',
                borderRadius: 999,
                padding: '6px 8px',
                boxShadow: 'var(--shadow)'
              }}
            >
              {REACTION_EMOJIS.map((e) => (
                <button
                  key={e}
                  onClick={() => {
                    const mine = groups.find((g) => g.emoji === e)?.mine || false
                    onToggle(e, mine)
                    setShowPicker(false)
                  }}
                  style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', padding: '2px 4px' }}
                >
                  {e}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
