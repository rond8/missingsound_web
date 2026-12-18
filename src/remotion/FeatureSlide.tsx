import React, {useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, staticFile} from 'remotion';
import {
  ChevronLeft,
  Heart,
  MapPin,
  MessageSquare,
  Mic,
  Search,
  Send,
  X,
} from 'lucide-react';

const BG = '#16130f';
const ELEVATED = '#201b15';
const PAPER = '#ede6d6';
const INK = '#211b14';
const INK_SOFT = '#6b6250';
const RED = '#ff4d4d';
const TEAL = '#3f6b63';
const AMBER = '#c98a1e';
const PURPLE = '#6b5ca5';

const DISPLAY = "'Anton', 'Arial Narrow', sans-serif";
const BODY = "'Work Sans', system-ui, sans-serif";
const MONO = "'Space Mono', 'Courier New', monospace";

const fontCss = `
@font-face{font-family:'Anton';src:url('${staticFile('fonts/Anton-Regular.woff2')}') format('woff2');font-weight:400;font-style:normal;}
@font-face{font-family:'Space Mono';src:url('${staticFile('fonts/SpaceMono-Regular.woff2')}') format('woff2');font-weight:400;font-style:normal;}
@font-face{font-family:'Space Mono';src:url('${staticFile('fonts/SpaceMono-Bold.woff2')}') format('woff2');font-weight:700;font-style:normal;}
@font-face{font-family:'Work Sans';src:url('${staticFile('fonts/WorkSans-Variable.woff2')}') format('woff2');font-weight:100 900;font-style:normal;}
`;

type FeatureId = 'map' | 'chords' | 'charts' | 'favorites' | 'chat' | 'discover';

type SlideData = {
  eyebrow: string;
  kicker: string;
  titleA: string;
  titleB: string;
  copy: string;
  accent: string;
  number: string;
};

const SLIDES: Record<FeatureId, SlideData> = {
  map: {
    eyebrow: 'New feature — 01 of 06',
    kicker: 'Musician Map',
    titleA: 'FIND THE',
    titleB: 'JAM.',
    copy: 'See who is playing near you, sort by distance, and send a jam invite in one tap.',
    accent: TEAL,
    number: '01',
  },
  chords: {
    eyebrow: 'New feature — 02 of 06',
    kicker: 'Chords Library',
    titleA: 'EVERY',
    titleB: 'CHORD.',
    copy: 'Guitar shapes and piano keys for every chord and voicing — no tab hunting required.',
    accent: AMBER,
    number: '02',
  },
  charts: {
    eyebrow: 'New feature — 03 of 06',
    kicker: 'Song Charts',
    titleA: 'YOUR KEY.',
    titleB: 'ANY SONG.',
    copy: 'Save chord charts, transpose them on the spot, and keep your setlist ready to play.',
    accent: PURPLE,
    number: '03',
  },
  favorites: {
    eyebrow: 'New feature — 04 of 06',
    kicker: 'Favorite Artists',
    titleA: 'VOTE FOR',
    titleB: 'YOUR HEROES.',
    copy: 'Cast a daily vote for the artists you love, then spend coins to push them higher.',
    accent: RED,
    number: '04',
  },
  chat: {
    eyebrow: 'Updated — 05 of 06',
    kicker: 'Community Chat',
    titleA: 'TALK',
    titleB: 'SHOP.',
    copy: 'Real-time scene chat with reactions and voice notes. The green room, unlocked.',
    accent: TEAL,
    number: '05',
  },
  discover: {
    eyebrow: 'Updated — 06 of 06',
    kicker: 'Discover',
    titleA: 'SWIPE',
    titleB: 'SMARTER.',
    copy: 'Filter by instrument, genre, or distance, then meet the musician you actually need.',
    accent: AMBER,
    number: '06',
  },
};

const Chip: React.FC<{children: React.ReactNode; active?: boolean; color?: string}> = ({
  children,
  active,
  color = RED,
}) => (
  <span
    style={{
      fontFamily: MONO,
      fontSize: 12,
      fontWeight: 700,
      letterSpacing: 0.5,
      padding: '6px 11px',
      borderRadius: 999,
      whiteSpace: 'nowrap',
      color: active ? '#201400' : '#cbc0a3',
      background: active ? color : 'rgba(237,230,214,0.06)',
      border: `1px solid ${active ? color : 'rgba(237,230,214,0.18)'}`,
    }}
  >
    {children}
  </span>
);

/* ------------------------------- mocks ------------------------------- */

const MapMock: React.FC = () => {
  const pins = [
    {name: 'Rosa', role: 'Drums · 1.2 km', color: '#c1443c', x: 215, y: 120},
    {name: 'Kenji', role: 'Bass · 2.4 km', color: TEAL, x: 470, y: 235},
    {name: 'Ada', role: 'Vocals · 3.1 km', color: AMBER, x: 350, y: 330},
    {name: 'Priya', role: 'Synth · 4.6 km', color: PURPLE, x: 640, y: 95},
  ];
  return (
    <Panel>
      <div style={{position: 'absolute', inset: 0, background: '#14201c'}}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'linear-gradient(rgba(237,230,214,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(237,230,214,0.05) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />
        {/* river */}
        <svg width="100%" height="100%" viewBox="0 0 900 430" style={{position: 'absolute', inset: 0}}>
          <path d="M -20 330 C 170 300 240 380 420 340 S 760 240 940 300" stroke="#24443c" strokeWidth="54" fill="none" />
          <path d="M -20 330 C 170 300 240 380 420 340 S 760 240 940 300" stroke="#2c544a" strokeWidth="3" fill="none" opacity="0.6" />
          <path d="M 120 -20 L 300 460" stroke="rgba(237,230,214,0.13)" strokeWidth="16" />
          <path d="M 560 -20 L 500 460" stroke="rgba(237,230,214,0.1)" strokeWidth="10" />
          <path d="M -20 110 L 940 150" stroke="rgba(237,230,214,0.1)" strokeWidth="12" />
        </svg>
        {pins.map((p) => (
          <div key={p.name} style={{position: 'absolute', left: p.x, top: p.y}}>
            <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
              <div
                style={{
                  background: '#201b15',
                  border: `2px solid ${p.color}`,
                  borderRadius: 12,
                  padding: '5px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  boxShadow: '0 8px 20px rgba(0,0,0,0.45)',
                }}
              >
                <div style={{width: 8, height: 8, borderRadius: '50%', background: p.color}} />
                <div style={{fontFamily: BODY, fontWeight: 700, fontSize: 14, color: PAPER}}>{p.name}</div>
                <div style={{fontFamily: MONO, fontSize: 10, color: '#a99f89'}}>{p.role}</div>
              </div>
              <div
                style={{
                  width: 2,
                  height: 10,
                  background: p.color,
                }}
              />
              <div
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: p.color,
                  boxShadow: `0 0 0 4px ${p.color}33, 0 0 18px ${p.color}88`,
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div style={{position: 'absolute', top: 18, left: 18, display: 'flex', gap: 8, flexWrap: 'wrap'}}>
        <Chip active color={TEAL}>Near me</Chip>
        <Chip>Instrument</Chip>
        <Chip>Genre</Chip>
        <Chip>Open to jam</Chip>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 18,
          bottom: 18,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          background: 'rgba(22,19,15,0.86)',
          border: '1px solid rgba(237,230,214,0.14)',
          borderRadius: 999,
          padding: '9px 14px',
        }}
      >
        <MapPin size={15} color={TEAL} />
        <span style={{fontFamily: MONO, fontSize: 12, color: PAPER}}>12 musicians within 5 km</span>
      </div>
      <div style={{position: 'absolute', right: 18, bottom: 18}}>
        <div
          style={{
            background: RED,
            color: '#201400',
            fontFamily: BODY,
            fontWeight: 800,
            fontSize: 14,
            borderRadius: 999,
            padding: '10px 16px',
          }}
        >
          Send jam invite
        </div>
      </div>
    </Panel>
  );
};

const ChordDiagram: React.FC = () => {
  const strings = [0, 1, 2, 3, 4, 5].map((i) => 50 + i * 34);
  const frets = [0, 1, 2, 3, 4].map((i) => 50 + i * 44);
  const dots = [
    {s: 2, f: 1},
    {s: 3, f: 2},
    {s: 4, f: 2},
  ];
  return (
    <svg width="270" height="270" viewBox="0 0 270 270">
      {strings.map((x) => (
        <line key={x} x1={x} y1={44} x2={x} y2={226} stroke="#8a806a" strokeWidth="2" />
      ))}
      {frets.map((y, i) => (
        <line key={y} x1={50} y1={y} x2={220} y2={y} stroke={i === 0 ? '#ede6d6' : '#8a806a'} strokeWidth={i === 0 ? 6 : 2} />
      ))}
      {dots.map((d) => (
        <circle key={`${d.s}${d.f}`} cx={50 + d.s * 34} cy={50 + d.f * 44 - 22} r="13" fill={TEAL} />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <text
          key={i}
          x={50 + i * 34}
          y={28}
          fill={i === 0 ? '#8a806a' : '#cbc0a3'}
          fontSize="13"
          fontFamily="Space Mono, monospace"
          textAnchor="middle"
        >
          {['x', 'A', 'D', 'G', 'B', 'e'][i]}
        </text>
      ))}
    </svg>
  );
};

const Piano: React.FC = () => {
  const whites = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C', 'D', 'E'];
  const blacks = [0.7, 1.7, 3.7, 4.7, 5.7, 7.7, 8.7];
  const active = ['C', 'E', 'A'];
  return (
    <div style={{position: 'relative', display: 'flex', height: 128, width: 380}}>
      {whites.map((note, i) => {
        const on = active.includes(note);
        return (
          <div
            key={i}
            style={{
              flex: 1,
              border: '1px solid rgba(33,27,20,0.4)',
              borderRight: i === whites.length - 1 ? '1px solid rgba(33,27,20,0.4)' : 'none',
              background: on ? TEAL : PAPER,
              borderRadius: '0 0 6px 6px',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              paddingBottom: 8,
              color: on ? PAPER : INK_SOFT,
              fontFamily: MONO,
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {note}
          </div>
        );
      })}
      {blacks.map((pos, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: pos * 38,
            top: 0,
            width: 24,
            height: 78,
            borderRadius: '0 0 5px 5px',
            background: INK,
          }}
        />
      ))}
    </div>
  );
};

const ChordsMock: React.FC = () => (
  <Panel>
    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
      <div style={{display: 'flex', alignItems: 'baseline', gap: 10}}>
        <span style={{fontFamily: DISPLAY, fontSize: 40, color: PAPER}}>A MINOR</span>
        <span style={{fontFamily: MONO, fontSize: 12, color: AMBER}}>GUITAR · PIANO</span>
      </div>
      <div style={{display: 'flex', gap: 8}}>
        <Chip color={AMBER}>Guitar</Chip>
        <Chip>Piano</Chip>
      </div>
    </div>

    <div style={{display: 'flex', gap: 40, alignItems: 'center', marginTop: 10, flex: 1}}>
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8}}>
        <div style={{fontFamily: MONO, fontSize: 10, letterSpacing: 1.5, color: '#8a806a', alignSelf: 'flex-start'}}>GUITAR VOICING</div>
        <ChordDiagram />
        <div style={{fontFamily: MONO, fontSize: 11, color: '#8a806a'}}>x 0 2 2 1 0</div>
      </div>
      <div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 18}}>
        <div style={{fontFamily: MONO, fontSize: 10, letterSpacing: 1.5, color: '#8a806a'}}>PIANO NOTES</div>
        <Piano />
        <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
          {['Am', 'C', 'Dm', 'Em', 'F', 'G'].map((c, i) => (
            <Chip key={c} active={i === 0} color={AMBER}>
              {c}
            </Chip>
          ))}
        </div>
      </div>
    </div>

    <div style={{display: 'flex', alignItems: 'center', gap: 7, marginTop: 12, flexWrap: 'wrap'}}>
      <span style={{fontFamily: MONO, fontSize: 10, letterSpacing: 1.5, color: '#8a806a', marginRight: 4}}>CHORD TYPES</span>
      {['m', 'maj7', 'm7', 'sus2', 'sus4', 'dim', 'aug', '6', '9'].map((t) => (
        <Chip key={t}>{t}</Chip>
      ))}
    </div>

    <div
      style={{
        marginTop: 14,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderTop: '1px solid rgba(237,230,214,0.12)',
        paddingTop: 14,
      }}
    >
      <span style={{fontFamily: MONO, fontSize: 10, color: '#8a806a', letterSpacing: 1}}>CAPO 0 · STANDARD TUNING</span>
      <span style={{fontFamily: BODY, fontSize: 15, color: '#a99f89'}}>
        Related: <strong style={{color: PAPER}}>C major</strong>, <strong style={{color: PAPER}}>E major</strong>
      </span>
      <span style={{fontFamily: MONO, fontSize: 11, color: AMBER}}>TAP ANY CHORD →</span>
    </div>
  </Panel>
);

const ChartsMock: React.FC = () => (
  <Panel>
    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
        <Search size={16} color="#8a806a" />
        <span style={{fontFamily: MONO, fontSize: 12, color: '#8a806a'}}>Search charts…</span>
      </div>
      <div style={{display: 'flex', gap: 8}}>
        <Chip>Favourites</Chip>
        <Chip color={PURPLE} active>
          My charts
        </Chip>
      </div>
    </div>

    <div
      style={{
        marginTop: 18,
        flex: 1,
        display: 'flex',
        gap: 26,
        alignItems: 'center',
      }}
    >
      <div
        style={{
          flex: 1.15,
          background: PAPER,
          borderRadius: 6,
          padding: '24px 26px',
          transform: 'rotate(-1.2deg)',
          boxShadow: '0 18px 40px rgba(0,0,0,0.45)',
          color: INK,
          alignSelf: 'stretch',
        }}
      >
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
          <div style={{fontFamily: DISPLAY, fontSize: 24}}>HOUSE OF THE RISING SUN</div>
          <div style={{fontFamily: MONO, fontSize: 10, color: INK_SOFT}}>TRAD.</div>
        </div>
        <div style={{display: 'flex', gap: 8, marginTop: 8, alignItems: 'center'}}>
          <span style={{fontFamily: MONO, fontSize: 10, color: INK_SOFT}}>KEY G · 4/4 · CAPO 0</span>
          <span
            style={{
              marginLeft: 'auto',
              fontFamily: MONO,
              fontSize: 10,
              fontWeight: 700,
              background: PURPLE,
              color: PAPER,
              borderRadius: 999,
              padding: '4px 9px',
            }}
          >
            −1 +1 ♪
          </span>
        </div>
        <div style={{marginTop: 16, fontFamily: MONO, fontSize: 15, lineHeight: 2.05}}>
          <div style={{fontSize: 9, letterSpacing: 1.5, color: PURPLE, fontWeight: 700}}>VERSE 1</div>
          <div>
            <span style={{color: PURPLE, fontWeight: 700}}>G</span> There is a{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>C</span> house in New Or
            <span style={{color: PURPLE, fontWeight: 700}}>G</span>leans
          </div>
          <div>
            They <span style={{color: PURPLE, fontWeight: 700}}>G</span> call the{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>C</span> Rising{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>G</span> Sun
          </div>
          <div>
            And it's <span style={{color: PURPLE, fontWeight: 700}}>G</span> been the{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>C</span> ruin of{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>G</span> many a poor{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>D</span> boy
          </div>
          <div>
            And <span style={{color: PURPLE, fontWeight: 700}}>G</span> God, I{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>C</span> know I'm{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>G</span> one{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>D</span>
          </div>
          <div style={{fontSize: 9, letterSpacing: 1.5, color: PURPLE, fontWeight: 700, marginTop: 8}}>CHORUS</div>
          <div>
            <span style={{color: PURPLE, fontWeight: 700}}>G</span> Oh, mother,{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>C</span> tell your{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>G</span> children
          </div>
          <div>
            Not to <span style={{color: PURPLE, fontWeight: 700}}>G</span> do what{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>C</span> I have{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>G</span> done
          </div>
          <div style={{fontSize: 9, letterSpacing: 1.5, color: PURPLE, fontWeight: 700, marginTop: 8}}>BRIDGE</div>
          <div>
            <span style={{color: PURPLE, fontWeight: 700}}>G</span> One foot on the{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>C</span> platform
          </div>
          <div>
            <span style={{color: PURPLE, fontWeight: 700}}>G</span> The other on the{' '}
            <span style={{color: PURPLE, fontWeight: 700}}>C</span> train
          </div>
        </div>
      </div>

      <div style={{flex: 0.85, display: 'flex', flexDirection: 'column', gap: 12}}>
        <div style={{fontFamily: MONO, fontSize: 10, letterSpacing: 1.5, color: '#8a806a'}}>TRANSPOSE</div>
        <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              border: '1px solid rgba(237,230,214,0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: DISPLAY,
              fontSize: 26,
              color: PAPER,
            }}
          >
            −
          </div>
          <div
            style={{
              flex: 1,
              height: 52,
              borderRadius: 14,
              background: 'rgba(107,92,165,0.18)',
              border: `1px solid ${PURPLE}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              fontFamily: MONO,
              fontSize: 13,
              color: PAPER,
            }}
          >
            KEY <strong style={{fontSize: 20, color: PAPER}}>G</strong>
          </div>
          <div
            style={{
              width: 52,
              height: 52,
              borderRadius: 14,
              border: '1px solid rgba(237,230,214,0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: DISPLAY,
              fontSize: 26,
              color: PAPER,
            }}
          >
            +
          </div>
        </div>
        <div style={{fontFamily: MONO, fontSize: 11, color: '#a99f89', lineHeight: 1.6}}>
          Chords update instantly.
          <br />
          Favourite it for the set.
        </div>

        <div style={{marginTop: 16, borderTop: '1px solid rgba(237,230,214,0.12)', paddingTop: 12}}>
          <div style={{fontFamily: MONO, fontSize: 10, letterSpacing: 1.5, color: '#8a806a', marginBottom: 8}}>IN YOUR SETLIST</div>
          {[
            {title: 'House of the Rising Sun', key: 'G', on: true},
            {title: 'Folsom Prison Blues', key: 'A', on: false},
            {title: 'Jolene', key: 'C', on: false},
          ].map((s) => (
            <div
              key={s.title}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 9px',
                borderRadius: 8,
                background: s.on ? 'rgba(107,92,165,0.18)' : 'transparent',
                border: `1px solid ${s.on ? 'rgba(107,92,165,0.5)' : 'transparent'}`,
                marginBottom: 2,
              }}
            >
              <span style={{flex: 1, fontFamily: BODY, fontWeight: s.on ? 700 : 500, fontSize: 12.5, color: s.on ? PAPER : '#a99f89', whiteSpace: 'nowrap'}}>
                {s.title}
              </span>
              <span
                style={{
                  fontFamily: MONO,
                  fontSize: 10,
                  fontWeight: 700,
                  color: s.on ? '#201400' : '#a99f89',
                  background: s.on ? PURPLE : 'rgba(237,230,214,0.08)',
                  border: `1px solid ${s.on ? PURPLE : 'rgba(237,230,214,0.18)'}`,
                  borderRadius: 6,
                  padding: '2px 7px',
                }}
              >
                {s.key}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  </Panel>
);

const FavoritesMock: React.FC = () => {
  const rows = [
    {rank: 1, name: 'The Midnight Owls', meta: 'Indie rock · 3 votes ahead', votes: 128, color: '#c1443c', mine: true},
    {rank: 2, name: 'Rosa Vela', meta: 'Soul · Austin', votes: 96, color: TEAL, mine: false},
    {rank: 3, name: 'Kenji Trio', meta: 'Jazz · 4-piece', votes: 71, color: AMBER, mine: false},
    {rank: 4, name: 'Ada Bloom', meta: 'Synth-pop', votes: 43, color: PURPLE, mine: false},
    {rank: 5, name: 'Nova & The Tide', meta: 'Dream pop · 5-piece', votes: 31, color: '#8a5a44', mine: false},
    {rank: 6, name: 'Diego Ruiz', meta: 'Percussion · Session player', votes: 24, color: TEAL, mine: false},
  ];
  return (
    <Panel>
      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
          <Heart size={20} color={RED} />
          <span style={{fontFamily: BODY, fontWeight: 800, fontSize: 18, color: PAPER}}>Today's favourite artists</span>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 7,
            background: 'rgba(201,138,30,0.16)',
            border: '1px solid rgba(201,138,30,0.5)',
            borderRadius: 999,
            padding: '6px 12px',
            fontFamily: MONO,
            fontSize: 12,
            color: '#f2a93b',
          }}
        >
          ◉ 12 coins
        </div>
      </div>

      <div style={{marginTop: 16, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 9, flex: 1}}>
        {rows.map((r) => (
          <div
            key={r.rank}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              background: r.mine ? 'rgba(255,77,77,0.1)' : 'rgba(237,230,214,0.04)',
              border: `1px solid ${r.mine ? 'rgba(255,77,77,0.45)' : 'rgba(237,230,214,0.1)'}`,
              borderRadius: 14,
              padding: '11px 14px',
            }}
          >
            <span style={{fontFamily: DISPLAY, fontSize: 24, color: r.mine ? RED : '#8a806a', width: 26}}>{r.rank}</span>
            <div style={{width: 38, height: 38, borderRadius: '50%', background: r.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISPLAY, fontSize: 18, color: '#201400'}}>
              {r.name[0]}
            </div>
            <div style={{flex: 1, minWidth: 0}}>
              <div style={{fontFamily: BODY, fontWeight: 700, fontSize: 16, color: PAPER, whiteSpace: 'nowrap'}}>{r.name}</div>
              <div style={{fontFamily: MONO, fontSize: 10, color: '#8a806a'}}>{r.meta}</div>
            </div>
            <div style={{textAlign: 'right'}}>
              <div style={{fontFamily: DISPLAY, fontSize: 22, color: r.mine ? RED : PAPER, lineHeight: 1}}>{r.votes}</div>
              <div style={{fontFamily: MONO, fontSize: 9, color: '#8a806a', letterSpacing: 1}}>VOTES</div>
            </div>
            <div
              style={{
                fontFamily: MONO,
                fontSize: 10,
                fontWeight: 700,
                color: r.mine ? '#201400' : PAPER,
                background: r.mine ? RED : 'transparent',
                border: `1px solid ${r.mine ? RED : 'rgba(237,230,214,0.28)'}`,
                borderRadius: 999,
                padding: '6px 10px',
                whiteSpace: 'nowrap',
              }}
            >
              {r.mine ? 'VOTED' : 'VOTE'}
            </div>
          </div>
        ))}
      </div>

      <div style={{marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
        <span style={{fontFamily: MONO, fontSize: 11, color: '#8a806a'}}>1 free vote per day · coins buy extra</span>
        <span style={{fontFamily: MONO, fontSize: 11, color: RED}}>NOMINATE AN ARTIST +</span>
      </div>
    </Panel>
  );
};

const ChatMock: React.FC = () => (
  <Panel>
    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(237,230,214,0.1)', paddingBottom: 12}}>
      <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
        <MessageSquare size={18} color={TEAL} />
        <span style={{fontFamily: BODY, fontWeight: 800, fontSize: 17, color: PAPER}}>Community Chat</span>
      </div>
      <span style={{fontFamily: MONO, fontSize: 11, color: '#8a806a'}}>● 48 online</span>
    </div>

    <div style={{marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12, flex: 1}}>
      <div style={{display: 'flex', gap: 10, alignItems: 'flex-end'}}>
        <div style={{width: 30, height: 30, borderRadius: '50%', background: '#c1443c', flexShrink: 0}} />
        <div>
          <div style={{fontFamily: MONO, fontSize: 9, color: '#8a806a', marginBottom: 4}}>DANA · 2M</div>
          <div style={{background: '#26201a', border: '1px solid rgba(237,230,214,0.1)', borderRadius: '16px 16px 16px 4px', padding: '11px 14px', fontFamily: BODY, fontSize: 15, color: PAPER, maxWidth: 500}}>
            Anyone got a bass amp to lend for Friday's show?
          </div>
        </div>
      </div>

      <div style={{display: 'flex', justifyContent: 'flex-end'}}>
        <div style={{background: RED, color: '#201400', borderRadius: '16px 16px 4px 16px', padding: '11px 14px', fontFamily: BODY, fontWeight: 600, fontSize: 15, maxWidth: 470}}>
          I've got a Hartke 3500. DM me — I can drop it at soundcheck.
        </div>
      </div>

      <div style={{display: 'flex', gap: 10, alignItems: 'flex-end'}}>
        <div style={{width: 30, height: 30, borderRadius: '50%', background: TEAL, flexShrink: 0}} />
        <div>
          <div style={{fontFamily: MONO, fontSize: 9, color: '#8a806a', marginBottom: 4}}>KENJI</div>
          <div style={{display: 'flex', alignItems: 'center', gap: 10, background: '#26201a', border: '1px solid rgba(237,230,214,0.1)', borderRadius: '16px 16px 16px 4px', padding: '9px 12px', width: 320}}>
            <div style={{width: 28, height: 28, borderRadius: '50%', background: TEAL, display: 'flex', alignItems: 'center', justifyContent: 'center', color: PAPER, fontSize: 11}}>▶</div>
            <div style={{display: 'flex', alignItems: 'center', gap: 2, flex: 1}}>
              {[8, 16, 11, 22, 14, 26, 9, 18, 12, 20, 7, 15, 10, 21, 13, 8, 17].map((h, i) => (
                <div key={i} style={{width: 2.5, height: h, borderRadius: 2, background: 'rgba(237,230,214,0.55)'}} />
              ))}
            </div>
            <span style={{fontFamily: MONO, fontSize: 10, color: '#8a806a'}}>0:12</span>
          </div>
          <div style={{display: 'flex', gap: 6, marginTop: 6}}>
            {[
              {emoji: '🔥', count: 3},
              {emoji: '🎸', count: 2},
            ].map((r) => (
              <span
                key={r.emoji}
                style={{
                  fontFamily: MONO,
                  fontSize: 11,
                  color: PAPER,
                  background: 'rgba(237,230,214,0.08)',
                  border: '1px solid rgba(237,230,214,0.18)',
                  borderRadius: 999,
                  padding: '3px 8px',
                }}
              >
                {r.emoji} {r.count}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div style={{display: 'flex', gap: 10, alignItems: 'flex-end'}}>
        <div style={{width: 30, height: 30, borderRadius: '50%', background: AMBER, flexShrink: 0}} />
        <div>
          <div style={{fontFamily: MONO, fontSize: 9, color: '#8a806a', marginBottom: 4}}>PRIYA</div>
          <div style={{background: '#26201a', border: '1px solid rgba(237,230,214,0.1)', borderRadius: '16px 16px 16px 4px', padding: '11px 14px', fontFamily: BODY, fontSize: 15, color: PAPER, maxWidth: 520}}>
            Count me in. I'll bring the setlist and a spare cable.
          </div>
        </div>
      </div>

      <div style={{display: 'flex', justifyContent: 'flex-end'}}>
        <div style={{background: RED, color: '#201400', borderRadius: '16px 16px 4px 16px', padding: '11px 14px', fontFamily: BODY, fontWeight: 600, fontSize: 15}}>
          Perfect — 4pm load-in. See you there.
        </div>
      </div>

      <div style={{display: 'flex', alignItems: 'center', gap: 9, marginTop: 2}}>
        <div style={{display: 'flex', gap: 3}}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{width: 5, height: 5, borderRadius: '50%', background: '#8a806a'}} />
          ))}
        </div>
        <span style={{fontFamily: MONO, fontSize: 10, color: '#8a806a'}}>Dana is typing…</span>
      </div>
    </div>

    <div style={{marginTop: 12, display: 'flex', alignItems: 'center', gap: 10, background: '#26201a', border: '1px solid rgba(237,230,214,0.14)', borderRadius: 999, padding: '10px 14px'}}>
      <span style={{fontFamily: BODY, fontSize: 14, color: '#8a806a', flex: 1}}>Message the scene…</span>
      <Mic size={17} color={TEAL} />
      <Send size={16} color={RED} />
    </div>
  </Panel>
);

const DiscoverMock: React.FC = () => (
  <Panel>
    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
      <div style={{display: 'flex', gap: 8}}>
        <Chip active color={AMBER}>All</Chip>
        <Chip>Drums</Chip>
        <Chip>Guitar</Chip>
        <Chip>Vocals</Chip>
      </div>
      <div style={{display: 'flex', alignItems: 'center', gap: 7, fontFamily: MONO, fontSize: 11, color: '#a99f89'}}>
        <MapPin size={14} color={AMBER} /> SORT BY DISTANCE
      </div>
    </div>

    <div style={{flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', marginTop: 10}}>
      <div style={{position: 'relative', alignSelf: 'center', width: '74%'}}>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: '#d9cfba',
            borderRadius: 16,
            transform: 'rotate(2.4deg) translate(6px, 12px)',
            boxShadow: '0 14px 30px rgba(0,0,0,0.35)',
          }}
        />
        <div
          style={{
            position: 'relative',
            background: PAPER,
            borderRadius: 16,
            padding: '18px 24px',
            color: INK,
            transform: 'rotate(-1.5deg)',
            boxShadow: '0 20px 45px rgba(0,0,0,0.5)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{position: 'absolute', top: 16, right: 18, transform: 'rotate(-8deg)', border: `4px solid ${RED}`, borderRadius: 10, color: RED, fontFamily: MONO, fontWeight: 700, fontSize: 20, padding: '2px 12px'}}>
            LIKE
          </div>
          <div style={{display: 'flex', alignItems: 'center', gap: 16}}>
            <div style={{width: 74, height: 74, borderRadius: '50%', background: '#c1443c', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: DISPLAY, fontSize: 36, color: '#201400'}}>R</div>
            <div>
              <div style={{fontFamily: DISPLAY, fontSize: 40, lineHeight: 1}}>Rosa</div>
              <div style={{fontFamily: MONO, fontSize: 11, color: INK_SOFT, marginTop: 5}}>AUSTIN · 6 YRS · 1.2 KM AWAY</div>
            </div>
          </div>
          <div style={{display: 'flex', gap: 7, marginTop: 12, flexWrap: 'wrap'}}>
            {['DRUMS', 'ROCK', 'FUNK', 'AVAILABLE'].map((t) => (
              <span key={t} style={{fontFamily: MONO, fontSize: 10, fontWeight: 700, color: TEAL, background: 'rgba(63,107,99,0.13)', border: '1px solid rgba(63,107,99,0.4)', borderRadius: 999, padding: '4px 9px'}}>
                {t}
              </span>
            ))}
          </div>
          <div style={{fontFamily: BODY, fontSize: 13.5, lineHeight: 1.45, color: INK, marginTop: 14}}>
            Pocket-first drummer. Dirty garage tones, long outros, no click track.
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginTop: 14,
              background: 'rgba(33,27,20,0.06)',
              border: '1px solid rgba(33,27,20,0.12)',
              borderRadius: 10,
              padding: '8px 10px',
            }}
          >
            <div style={{width: 26, height: 26, borderRadius: '50%', background: RED, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#201400', fontSize: 10, flexShrink: 0}}>▶</div>
            <div style={{display: 'flex', alignItems: 'center', gap: 2, flex: 1}}>
              {[6, 12, 8, 16, 10, 18, 7, 14, 9, 17, 11, 15, 6, 13].map((h, i) => (
                <div key={i} style={{width: 3, height: h, borderRadius: 2, background: 'rgba(33,27,20,0.38)'}} />
              ))}
            </div>
            <span style={{fontFamily: MONO, fontSize: 9, color: INK_SOFT, flexShrink: 0}}>DEMO · 0:24</span>
          </div>
          <div style={{fontFamily: BODY, fontWeight: 600, fontSize: 14, color: INK, background: 'rgba(255,77,77,0.2)', borderRadius: 8, padding: '8px 12px', marginTop: 14}}>
            Looking for: a garage-rock band
          </div>
        </div>
      </div>
    </div>

    <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 22, marginTop: 12}}>
      <div style={{width: 44, height: 44, borderRadius: '50%', border: '2px solid #c1443c', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
        <X size={20} color="#c1443c" />
      </div>
      <div style={{width: 54, height: 54, borderRadius: '50%', background: RED, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
        <Heart size={24} color="#201400" fill="#201400" />
      </div>
      <div style={{width: 44, height: 44, borderRadius: '50%', border: '2px solid rgba(237,230,214,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
        <ChevronLeft size={20} color="#cbc0a3" style={{transform: 'rotate(180deg)'}} />
      </div>
    </div>
  </Panel>
);

/* ------------------------------- frame ------------------------------- */

const Panel: React.FC<{children: React.ReactNode}> = ({children}) => (
  <div
    style={{
      position: 'relative',
      flex: 1,
      background: ELEVATED,
      border: '1px solid rgba(237,230,214,0.14)',
      borderRadius: 22,
      padding: 22,
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      boxShadow: '0 18px 40px rgba(0,0,0,0.35)',
    }}
  >
    {children}
  </div>
);

const MOCKS: Record<FeatureId, React.ReactNode> = {
  map: <MapMock />,
  chords: <ChordsMock />,
  charts: <ChartsMock />,
  favorites: <FavoritesMock />,
  chat: <ChatMock />,
  discover: <DiscoverMock />,
};

export const FeatureSlide: React.FC<{featureId: FeatureId}> = ({featureId = 'map'}) => {
  const data = SLIDES[featureId] ?? SLIDES.map;
  const [handle] = useState(() => delayRender('Loading slide fonts'));

  useEffect(() => {
    const loads = [
      '400 100px Anton',
      '400 30px "Space Mono"',
      '700 30px "Space Mono"',
      '400 30px "Work Sans"',
      '600 30px "Work Sans"',
      '800 30px "Work Sans"',
    ];
    Promise.all(loads.map((f) => document.fonts.load(f)))
      .then(() => document.fonts.ready)
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle));
  }, [handle]);

  return (
    <AbsoluteFill style={{background: BG}}>
      <style>{fontCss}</style>
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 760px 520px at 50% -14%, ${data.accent}33, rgba(0,0,0,0) 70%), radial-gradient(ellipse 500px 400px at 104% 104%, ${data.accent}22, rgba(0,0,0,0) 72%)`,
        }}
      />
      <AbsoluteFill style={{background: 'radial-gradient(ellipse 72% 62% at 50% 50%, rgba(0,0,0,0) 52%, rgba(0,0,0,0.55) 100%)'}} />

      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          padding: '44px 52px 38px',
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
        }}
      >
        {/* header */}
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
          <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
            <div style={{width: 13, height: 13, borderRadius: '50%', background: RED, boxShadow: `0 0 18px ${RED}`}} />
            <div style={{fontFamily: DISPLAY, fontSize: 25, letterSpacing: 1.5, color: PAPER}}>MISSING SOUND</div>
          </div>
          <div
            style={{
              fontFamily: MONO,
              fontSize: 12,
              letterSpacing: 1.6,
              color: '#cbc0a3',
              border: '1.5px dashed rgba(237,230,214,0.32)',
              borderRadius: 999,
              padding: '7px 15px',
            }}
          >
            {data.eyebrow.toUpperCase()}
          </div>
        </div>

        {/* headline */}
        <div style={{marginTop: 30}}>
          <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
            <div style={{width: 26, height: 3, background: data.accent}} />
            <div style={{fontFamily: MONO, fontSize: 13, letterSpacing: 3, color: data.accent, textTransform: 'uppercase'}}>
              {data.kicker}
            </div>
          </div>
          <div style={{fontFamily: DISPLAY, fontSize: 92, lineHeight: 0.96, color: PAPER, marginTop: 12}}>
            {data.titleA}
            <br />
            <span style={{color: data.accent}}>{data.titleB}</span>
          </div>
          <div style={{fontFamily: BODY, fontSize: 21, lineHeight: 1.4, color: '#cbc0a3', marginTop: 14, maxWidth: 820}}>
            {data.copy}
          </div>
        </div>

        {/* mock */}
        <div style={{marginTop: 24, flex: 1, display: 'flex', minHeight: 0}}>{MOCKS[featureId]}</div>

        {/* footer */}
        <div
          style={{
            marginTop: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontFamily: MONO,
            fontSize: 11,
            letterSpacing: 1.2,
          }}
        >
          <span style={{color: '#8a806a'}}>FIND YOUR LINEUP · FREE ON ANDROID</span>
          <span style={{color: data.accent}}>{data.number} / 06</span>
        </div>
      </div>

      {/* ghost number */}
      <div
        style={{
          position: 'absolute',
          right: 26,
          top: 128,
          fontFamily: DISPLAY,
          fontSize: 250,
          lineHeight: 1,
          color: 'rgba(237,230,214,0.045)',
          pointerEvents: 'none',
        }}
      >
        {data.number}
      </div>
    </AbsoluteFill>
  );
};
