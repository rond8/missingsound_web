import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Music, Heart, Users, MessageSquare, Rocket, Trophy, ChevronRight, Check } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import { consumePendingRedirect } from '../lib/appLinks.js'

const STEPS = [
  {
    title: 'Welcome to Missing Sound',
    description: 'The premier noticeboard for musicians to connect, jam, and gig.',
    icon: <Music size={48} color="var(--amber)" />,
    color: 'var(--amber)'
  },
  {
    title: 'Discover Talent',
    description: 'Swipe right on musicians you want to collaborate with. Mutual likes create a match!',
    icon: <Heart size={48} color="#FF4D4D" />,
    color: '#FF4D4D'
  },
  {
    title: 'The Audio Feed',
    description: 'Share your sounds! Upload audio samples or text updates to the global feed.',
    icon: <Users size={48} color="#5CA595" />,
    color: '#5CA595'
  },
  {
    title: 'Coins & Rewards',
    description: 'Earn coins through daily rewards and ads. Use them to Mega Like or Boost other musicians.',
    icon: <Trophy size={48} color="#FFD700" />,
    color: '#FFD700'
  },
  {
    title: 'Get Gigging',
    description: 'Browse gig listings or post your own. Audition for bands and start your next project.',
    icon: <Rocket size={48} color="var(--amber)" />,
    color: 'var(--amber)'
  }
]

export default function Tutorial() {
  const [step, setStep] = useState(0)
  const navigate = useNavigate()
  const { userId, setProfileState } = useApp()
  const current = STEPS[step]

  async function finish() {
    if (userId) {
      await supabase.from('profiles').update({ has_seen_tutorial: true }).eq('id', userId)
      setProfileState(prev => ({ ...prev, hasSeenTutorial: true }))
    }
    navigate(consumePendingRedirect() || '/home', { replace: true })
  }

  function next() {
    if (step < STEPS.length - 1) {
      setStep(step + 1)
    } else {
      finish()
    }
  }

  return (
    <div className="app-screen hero" style={{ justifyContent: 'center', textAlign: 'center', padding: '40px 20px' }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
        <div style={{
          width: 100,
          height: 100,
          borderRadius: '50%',
          background: 'rgba(255,255,255,0.05)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 30,
          border: `2px solid ${current.color}`,
          boxShadow: `0 0 30px ${current.color}44`
        }}>
          {current.icon}
        </div>

        <h2 style={{ fontSize: 32, marginBottom: 16 }}>{current.title}</h2>
        <p style={{ fontSize: 18, opacity: 0.8, lineHeight: 1.6, maxWidth: '30ch', margin: '0 auto' }}>
          {current.description}
        </p>

        <div style={{ display: 'flex', gap: 8, marginTop: 40 }}>
          {STEPS.map((_, i) => (
            <div
              key={i}
              style={{
                width: i === step ? 24 : 8,
                height: 8,
                borderRadius: 4,
                background: i === step ? current.color : 'rgba(255,255,255,0.2)',
                transition: 'all 0.3s ease'
              }}
            />
          ))}
        </div>
      </div>

      <div style={{ width: '100%', marginTop: 40 }}>
        <button className="btn btn-primary btn-block" onClick={next} style={{ height: 60, fontSize: 18 }}>
          {step === STEPS.length - 1 ? (
            <>Get Started <Check size={20} /></>
          ) : (
            <>Next <ChevronRight size={20} /></>
          )}
        </button>
        {step < STEPS.length - 1 && (
          <button className="btn btn-ghost btn-block" onClick={finish} style={{ marginTop: 12, opacity: 0.5 }}>
            Skip Tutorial
          </button>
        )}
      </div>
    </div>
  )
}
