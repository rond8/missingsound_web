import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Mic2, Users, Star, Clock, MapPin, ChevronRight, Music } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'

export default function Auditions() {
  const { gigs, gigsLoading } = useApp()

  const featuredAuditions = gigs.filter(g => g.featured)

  return (
    <div className="app-screen">
      <div className="section-title">
        <div>
          <span className="eyebrow">Center Stage</span>
          <h2>Auditions</h2>
        </div>
      </div>

      <p className="field-hint" style={{ marginBottom: 24 }}>
        Find open calls for bands, touring projects, and session work.
      </p>

      <div className="auditions-list">
        {featuredAuditions.length > 0 && (
          <>
            <h3 style={{ fontSize: 18, marginBottom: 16, color: 'var(--amber)' }}>Featured Open Calls</h3>
            {featuredAuditions.map(aud => (
              <div key={aud.id} className="gig-card" style={{ position: 'relative', borderLeft: '4px solid var(--amber)' }}>
                <div style={{ position: 'absolute', top: 12, right: 12 }}>
                  <Star size={16} fill="var(--amber)" color="var(--amber)" />
                </div>
                <div className="gig-card__meta">
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Users size={12} /> {aud.postedBy}
                  </span>
                </div>
                <h4 className="gig-card__title" style={{ fontSize: 18, marginTop: 4 }}>{aud.title}</h4>

                <div className="tag-row" style={{ marginTop: 8 }}>
                  {aud.genres.map(t => <span key={t} className="tag-pill instrument" style={{ fontSize: 10 }}>{t}</span>)}
                  <span className="tag-pill instrument" style={{ fontSize: 10 }}>{aud.instrumentNeeded}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, fontSize: 12, opacity: 0.7 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} /> {aud.location}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={12} /> Posted {aud.postedAgo}
                  </span>
                </div>

                <Link to={`/gigs/${aud.id}`} className="btn btn-primary btn-block" style={{ marginTop: 16, padding: '10px', textDecoration: 'none' }}>
                  View Audition
                </Link>
              </div>
            ))}
          </>
        )}

        {!gigsLoading && featuredAuditions.length === 0 && (
          <div style={{ padding: '40px 20px', textAlign: 'center', background: 'var(--bg-soft)', borderRadius: 12, border: '1px solid var(--line)', marginBottom: 24 }}>
            <Star size={32} style={{ opacity: 0.2, marginBottom: 12 }} />
            <h3 style={{ fontSize: 18, color: 'var(--paper)' }}>No featured calls</h3>
            <p className="field-hint">Check back soon for curated opportunities.</p>
          </div>
        )}
      </div>

      <div style={{ marginTop: 32, padding: 20, background: 'rgba(255,77,77,0.1)', borderRadius: 12, textAlign: 'center', border: '1px dashed var(--amber)' }}>
        <Mic2 size={32} color="var(--amber)" style={{ marginBottom: 12 }} />
        <h4>Hosting an audition?</h4>
        <p className="field-hint" style={{ marginTop: 8, marginBottom: 16 }}>Post an open call to find the perfect addition to your lineup.</p>
        <Link to="/gigs/new" className="btn btn-outline">Post Open Call</Link>
      </div>
    </div>
  )
}
