import React, {useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, staticFile} from 'remotion';
import {
  Bell,
  Bookmark,
  Check,
  ChevronLeft,
  CircleUser,
  Coins,
  Flame,
  Guitar,
  Heart,
  Home,
  MapPin,
  Menu,
  MessageSquare,
  Mic,
  Music2,
  Navigation,
  Play,
  Search,
  Send,
  Share2,
  SlidersHorizontal,
  Speaker,
  Users,
  Volume2,
  Wrench,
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

type ScreenId = 'map' | 'chords' | 'charts' | 'favorites' | 'chat' | 'discover';

const NAV = [
  {label: 'Home', icon: Home},
  {label: 'Swipe', icon: CircleUser},
  {label: 'Tools', icon: Wrench},
  {label: 'Matches', icon: Heart},
  {label: 'Gigs', icon: Speaker},
] as const;

const Chip: React.FC<{
  children: React.ReactNode;
  active?: boolean;
  color?: string;
  size?: number;
}> = ({children, active, color = RED, size = 22}) => (
  <span
    style={{
      fontFamily: MONO,
      fontSize: size,
      fontWeight: 700,
      letterSpacing: 0.3,
      padding: size > 20 ? '9px 16px' : '6px 12px',
      borderRadius: 999,
      whiteSpace: 'nowrap',
      color: active ? '#201400' : '#cbc0a3',
      background: active ? color : 'rgba(237,230,214,0.06)',
      border: `1.5px solid ${active ? color : 'rgba(237,230,214,0.2)'}`,
      flexShrink: 0,
    }}
  >
    {children}
  </span>
);

/* ------------------------------ app chrome ------------------------------ */

const Signal: React.FC = () => (
  <div style={{display: 'flex', alignItems: 'flex-end', gap: 3}}>
    {[8, 12, 16, 20].map((h) => (
      <div key={h} style={{width: 4, height: h, borderRadius: 1, background: PAPER}} />
    ))}
  </div>
);

const Wifi: React.FC = () => (
  <svg width="27" height="21" viewBox="0 0 27 21">
    <path d="M2 7.5a17.5 17.5 0 0 1 23 0" fill="none" stroke={PAPER} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M6.4 12.2a11 11 0 0 1 14.2 0" fill="none" stroke={PAPER} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M10.8 16.8a4.6 4.6 0 0 1 5.4 0" fill="none" stroke={PAPER} strokeWidth="2.6" strokeLinecap="round" />
  </svg>
);

const Battery: React.FC = () => (
  <div style={{display: 'flex', alignItems: 'center', gap: 3}}>
    <div style={{width: 38, height: 19, border: '2px solid rgba(237,230,214,0.65)', borderRadius: 5, padding: 2}}>
      <div style={{width: '74%', height: '100%', borderRadius: 2, background: PAPER}} />
    </div>
    <div style={{width: 3, height: 8, borderRadius: 2, background: 'rgba(237,230,214,0.65)'}} />
  </div>
);

const StatusBar: React.FC = () => (
  <div
    style={{
      height: 58,
      flexShrink: 0,
      padding: '0 32px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      fontFamily: BODY,
      fontWeight: 600,
      fontSize: 25,
      color: PAPER,
    }}
  >
    <span>9:41</span>
    <div style={{display: 'flex', alignItems: 'center', gap: 9}}>
      <Signal />
      <Wifi />
      <Battery />
    </div>
  </div>
);

const AppHeader: React.FC<{
  title?: string;
  brand?: boolean;
  back?: boolean;
  right?: React.ReactNode;
}> = ({title, brand, back, right}) => (
  <div
    style={{
      height: 88,
      flexShrink: 0,
      padding: '0 26px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottom: '1px solid rgba(237,230,214,0.1)',
    }}
  >
    <div style={{display: 'flex', alignItems: 'center', gap: 14, minWidth: 0}}>
      {brand ? (
        <>
          <Menu size={28} color={PAPER} />
          <div style={{display: 'flex', alignItems: 'center', gap: 9}}>
            <div style={{width: 11, height: 11, borderRadius: '50%', background: RED, boxShadow: `0 0 14px ${RED}`}} />
            <span style={{fontFamily: DISPLAY, fontSize: 27, letterSpacing: 1.4, color: PAPER, whiteSpace: 'nowrap'}}>
              MISSING SOUND
            </span>
          </div>
        </>
      ) : (
        <>
          {back && <ChevronLeft size={32} color={PAPER} />}
          <span style={{fontFamily: DISPLAY, fontSize: 34, letterSpacing: 0.4, color: PAPER, whiteSpace: 'nowrap'}}>{title}</span>
        </>
      )}
    </div>
    <div style={{display: 'flex', alignItems: 'center', gap: 18}}>{right}</div>
  </div>
);

const BellButton: React.FC = () => (
  <div style={{position: 'relative'}}>
    <Bell size={26} color={PAPER} />
    <div
      style={{
        position: 'absolute',
        top: -4,
        right: -5,
        minWidth: 17,
        height: 17,
        borderRadius: 999,
        background: RED,
        color: '#201400',
        fontFamily: MONO,
        fontSize: 10,
        fontWeight: 700,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 3px',
      }}
    >
      3
    </div>
  </div>
);

const BottomNav: React.FC<{active: string}> = ({active}) => (
  <div
    style={{
      height: 118,
      flexShrink: 0,
      borderTop: '1px solid rgba(237,230,214,0.12)',
      background: '#13100d',
      display: 'flex',
      alignItems: 'flex-start',
      paddingTop: 16,
    }}
  >
    {NAV.map(({label, icon: Icon}) => {
      const on = label === active;
      return (
        <div
          key={label}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 6,
            color: on ? RED : '#8a806a',
          }}
        >
          <Icon size={27} strokeWidth={on ? 2.6 : 2} />
          <span style={{fontFamily: MONO, fontSize: 12, fontWeight: on ? 700 : 400, letterSpacing: 0.3}}>{label}</span>
        </div>
      );
    })}
  </div>
);

const Chrome: React.FC<{
  children: React.ReactNode;
  header: React.ReactNode;
  active: string;
  accent: string;
}> = ({children, header, active, accent}) => (
  <AbsoluteFill style={{background: BG}}>
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse 760px 480px at 50% -18%, ${accent}30, rgba(0,0,0,0) 70%), radial-gradient(ellipse 620px 520px at 110% 108%, ${accent}1f, rgba(0,0,0,0) 72%)`,
      }}
    />
    <div style={{position: 'relative', height: '100%', display: 'flex', flexDirection: 'column'}}>
      <StatusBar />
      {header}
      <div style={{flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column'}}>{children}</div>
      <BottomNav active={active} />
      <div style={{height: 22, background: '#13100d', flexShrink: 0}} />
    </div>
  </AbsoluteFill>
);

/* --------------------------------- map --------------------------------- */

const MapPinCard: React.FC<{name: string; role: string; color: string; x: number; y: number}> = ({
  name,
  role,
  color,
  x,
  y,
}) => (
  <div style={{position: 'absolute', left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -100%)'}}>
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 9,
        background: '#201b15',
        border: `2px solid ${color}`,
        borderRadius: 16,
        padding: '9px 13px',
        boxShadow: '0 10px 24px rgba(0,0,0,0.5)',
        whiteSpace: 'nowrap',
      }}
    >
      <div style={{width: 10, height: 10, borderRadius: '50%', background: color}} />
      <span style={{fontFamily: BODY, fontWeight: 800, fontSize: 24, color: PAPER}}>{name}</span>
      <span style={{fontFamily: MONO, fontSize: 17, color: '#a99f89'}}>{role}</span>
    </div>
    <div style={{width: 2, height: 16, background: color, margin: '0 auto'}} />
    <div
      style={{
        width: 14,
        height: 14,
        borderRadius: '50%',
        background: color,
        margin: '0 auto',
        boxShadow: `0 0 0 6px ${color}2e, 0 0 26px ${color}99`,
      }}
    />
  </div>
);

const MapScreen: React.FC = () => (
  <Chrome
    accent={TEAL}
    active="Swipe"
    header={<AppHeader brand right={<><BellButton /><Search size={26} color={PAPER} /></>} />}
  >
    <div style={{flex: 1, display: 'flex', flexDirection: 'column', padding: '20px 24px 22px', minHeight: 0}}>
      <div style={{display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between'}}>
        <div>
          <div style={{fontFamily: MONO, fontSize: 15, letterSpacing: 3, color: RED}}>MUSICIANS NEAR YOU</div>
          <div style={{fontFamily: DISPLAY, fontSize: 56, lineHeight: 0.95, color: PAPER, marginTop: 8}}>MAP</div>
        </div>
        <Chip active color={TEAL} size={18}>
          12 WITHIN 5 KM
        </Chip>
      </div>

      <div
        style={{
          marginTop: 18,
          height: 66,
          borderRadius: 16,
          border: '1px solid rgba(237,230,214,0.16)',
          background: ELEVATED,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '0 20px',
        }}
      >
        <Search size={24} color="#8a806a" />
        <span style={{fontFamily: BODY, fontSize: 24, color: '#8a806a'}}>Search a city or neighbourhood…</span>
      </div>

      <div style={{display: 'flex', gap: 10, marginTop: 14}}>
        <Chip active color={TEAL} size={18}>Near me</Chip>
        <Chip size={18}>Instrument</Chip>
        <Chip size={18}>Genre</Chip>
        <Chip size={18}>Open to jam</Chip>
      </div>

      <div
        style={{
          position: 'relative',
          flex: 1,
          marginTop: 18,
          borderRadius: 26,
          border: '1px solid rgba(237,230,214,0.16)',
          overflow: 'hidden',
          background: '#14201c',
          minHeight: 0,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundImage:
              'linear-gradient(rgba(237,230,214,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(237,230,214,0.05) 1px, transparent 1px)',
            backgroundSize: '72px 72px',
          }}
        />
        <div style={{position: 'absolute', left: '4%', top: '8%', width: '34%', height: '26%', background: 'rgba(63,107,99,0.16)', borderRadius: 60}} />
        <div style={{position: 'absolute', right: '6%', top: '30%', width: '30%', height: '30%', background: 'rgba(201,138,30,0.09)', borderRadius: 70}} />
        <svg width="100%" height="100%" viewBox="0 0 1000 1180" preserveAspectRatio="none" style={{position: 'absolute', inset: 0}}>
          <path d="M -40 880 C 180 800 300 960 500 880 S 800 700 1040 790" stroke="#23443c" strokeWidth="70" fill="none" />
          <path d="M -40 880 C 180 800 300 960 500 880 S 800 700 1040 790" stroke="#2f5c51" strokeWidth="3" fill="none" opacity="0.6" />
          <path d="M 180 -40 L 380 1220" stroke="rgba(237,230,214,0.14)" strokeWidth="20" />
          <path d="M 720 -40 L 620 1220" stroke="rgba(237,230,214,0.11)" strokeWidth="14" />
          <path d="M -40 250 L 1040 330" stroke="rgba(237,230,214,0.12)" strokeWidth="16" />
          <path d="M -40 560 L 1040 610" stroke="rgba(237,230,214,0.07)" strokeWidth="10" />
        </svg>

        <MapPinCard name="Rosa" role="Drums · 1.2 km" color="#c1443c" x={25} y={22} />
        <MapPinCard name="Priya" role="Synth · 4.6 km" color={PURPLE} x={75} y={17} />
        <MapPinCard name="Kenji" role="Bass · 2.4 km" color={TEAL} x={58} y={36} />
        <MapPinCard name="Ada" role="Vocals · 3.1 km" color={AMBER} x={34} y={47} />

        <div
          style={{
            position: 'absolute',
            top: 16,
            left: 16,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(22,19,15,0.85)',
            border: '1px solid rgba(237,230,214,0.14)',
            borderRadius: 999,
            padding: '8px 14px',
          }}
        >
          <Navigation size={16} color={TEAL} />
          <span style={{fontFamily: MONO, fontSize: 15, color: PAPER}}>Manila · 5 km</span>
        </div>

        <div
          style={{
            position: 'absolute',
            left: 18,
            right: 18,
            bottom: 18,
            background: PAPER,
            borderRadius: 22,
            padding: '20px 22px',
            boxShadow: '0 22px 48px rgba(0,0,0,0.55)',
            color: INK,
          }}
        >
          <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
            <span style={{fontFamily: MONO, fontSize: 15, letterSpacing: 1.6, color: '#c1443c', fontWeight: 700}}>FREE TONIGHT</span>
            <span style={{fontFamily: MONO, fontSize: 15, color: INK_SOFT}}>3 players</span>
          </div>
          {[
            {name: 'Rosa', role: 'Drums · Rock', color: '#c1443c', dist: '1.2 km'},
            {name: 'Kenji', role: 'Bass · Funk', color: TEAL, dist: '2.4 km'},
            {name: 'Ada', role: 'Vocals · Soul', color: AMBER, dist: '3.1 km'},
          ].map((p) => (
            <div key={p.name} style={{display: 'flex', alignItems: 'center', gap: 13, marginTop: 13}}>
              <div
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: '50%',
                  background: p.color,
                  color: '#201400',
                  fontFamily: DISPLAY,
                  fontSize: 22,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {p.name[0]}
              </div>
              <div style={{flex: 1}}>
                <div style={{fontFamily: BODY, fontWeight: 700, fontSize: 24, lineHeight: 1.1}}>{p.name}</div>
                <div style={{fontFamily: MONO, fontSize: 15, color: INK_SOFT}}>{p.role}</div>
              </div>
              <span style={{fontFamily: MONO, fontSize: 16, color: INK_SOFT}}>{p.dist}</span>
            </div>
          ))}
          <div
            style={{
              marginTop: 18,
              height: 62,
              borderRadius: 14,
              background: RED,
              color: '#201400',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 9,
              fontFamily: MONO,
              fontWeight: 700,
              fontSize: 18,
              letterSpacing: 1,
            }}
          >
            <Send size={19} /> SEND JAM INVITES
          </div>
        </div>
      </div>
    </div>
  </Chrome>
);

/* -------------------------------- chords -------------------------------- */

const BigChordDiagram: React.FC = () => {
  const strings = [0, 1, 2, 3, 4, 5].map((i) => 58 + i * 45);
  const frets = [0, 1, 2, 3, 4].map((i) => 62 + i * 58);
  const dots = [
    {s: 2, f: 1},
    {s: 3, f: 2},
    {s: 4, f: 2},
  ];
  return (
    <svg width="360" height="380" viewBox="0 0 360 380">
      {strings.map((x) => (
        <line key={x} x1={x} y1={56} x2={x} y2={330} stroke="#8a806a" strokeWidth="2.5" />
      ))}
      {frets.map((y, i) => (
        <line key={y} x1={58} y1={y} x2={283} y2={y} stroke={i === 0 ? PAPER : '#8a806a'} strokeWidth={i === 0 ? 8 : 2.5} />
      ))}
      {dots.map((d) => (
        <circle key={`${d.s}${d.f}`} cx={58 + d.s * 45} cy={62 + d.f * 58 - 29} r="17" fill={TEAL} />
      ))}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <text
          key={i}
          x={58 + i * 45}
          y={36}
          fill={i === 0 ? '#8a806a' : '#cbc0a3'}
          fontSize="18"
          fontFamily="Space Mono, monospace"
          textAnchor="middle"
        >
          {['x', 'A', 'D', 'G', 'B', 'e'][i]}
        </text>
      ))}
    </svg>
  );
};

const Piano: React.FC<{width: number; height: number}> = ({width, height}) => {
  const whites = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'C', 'D', 'E'];
  const kw = width / whites.length;
  const blacks = [0.7, 1.7, 3.7, 4.7, 5.7, 7.7, 8.7];
  const active = ['C', 'E', 'A'];
  return (
    <div style={{position: 'relative', display: 'flex', height, width}}>
      {whites.map((note, i) => {
        const on = active.includes(note);
        return (
          <div
            key={i}
            style={{
              flex: 1,
              border: '1.5px solid rgba(33,27,20,0.4)',
              borderRight: i === whites.length - 1 ? '1.5px solid rgba(33,27,20,0.4)' : 'none',
              background: on ? TEAL : PAPER,
              borderRadius: '0 0 8px 8px',
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              paddingBottom: 12,
              color: on ? PAPER : INK_SOFT,
              fontFamily: MONO,
              fontSize: 16,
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
            left: pos * kw,
            top: 0,
            width: kw * 0.6,
            height: height * 0.62,
            borderRadius: '0 0 6px 6px',
            background: INK,
          }}
        />
      ))}
    </div>
  );
};

const ChordsScreen: React.FC = () => (
  <Chrome
    accent={AMBER}
    active="Tools"
    header={<AppHeader back title="Chords Library" right={<Heart size={26} color={PAPER} />} />}
  >
    <div style={{flex: 1, display: 'flex', flexDirection: 'column', padding: '20px 26px 24px', minHeight: 0}}>
      <div style={{display: 'flex', gap: 8, overflow: 'hidden'}}>
        {['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].map((k) => (
          <Chip key={k} active={k === 'A'} color={AMBER} size={19}>
            {k}
          </Chip>
        ))}
      </div>

      <div style={{display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 22}}>
        <div>
          <div style={{fontFamily: MONO, fontSize: 14, letterSpacing: 2.6, color: AMBER}}>GUITAR + PIANO</div>
          <div style={{fontFamily: DISPLAY, fontSize: 62, lineHeight: 0.95, color: PAPER, marginTop: 8}}>A MINOR</div>
        </div>
        <div style={{display: 'flex', gap: 8}}>
          <Chip active color={AMBER} size={18}>Guitar</Chip>
          <Chip size={18}>Piano</Chip>
        </div>
      </div>

      <div
        style={{
          marginTop: 18,
          background: ELEVATED,
          border: '1px solid rgba(237,230,214,0.14)',
          borderRadius: 22,
          padding: '22px 24px',
          display: 'flex',
          gap: 30,
          alignItems: 'center',
        }}
      >
        <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6}}>
          <BigChordDiagram />
          <div style={{fontFamily: MONO, fontSize: 16, color: '#8a806a'}}>x 0 2 2 1 0</div>
        </div>
        <div style={{flex: 1, minWidth: 0}}>
          <div style={{fontFamily: MONO, fontSize: 14, letterSpacing: 2, color: '#8a806a'}}>PIANO NOTES</div>
          <div style={{marginTop: 12}}>
            <Piano width={520} height={250} />
          </div>
          <div style={{display: 'flex', gap: 8, marginTop: 18, flexWrap: 'wrap'}}>
            {['Am', 'C', 'Dm', 'Em', 'F', 'G'].map((c, i) => (
              <Chip key={c} active={i === 0} color={AMBER} size={17}>
                {c}
              </Chip>
            ))}
          </div>
        </div>
      </div>

        <div style={{marginTop: 24}}>
          <div style={{fontFamily: MONO, fontSize: 14, letterSpacing: 2.4, color: '#8a806a'}}>CHORD TYPES</div>
          <div style={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 9, marginTop: 12}}>
            {['minor', 'major 7', 'minor 7', 'sus 2', 'sus 4', 'dim', 'aug', '6th', '9th'].map((t, i) => (
              <div
                key={t}
                style={{
                  height: 58,
                  borderRadius: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: MONO,
                  fontSize: 16,
                  fontWeight: 700,
                  color: i === 0 ? '#201400' : '#cbc0a3',
                  background: i === 0 ? AMBER : 'rgba(237,230,214,0.05)',
                  border: `1.5px solid ${i === 0 ? AMBER : 'rgba(237,230,214,0.16)'}`,
                }}
              >
                {t}
              </div>
            ))}
          </div>
        </div>

      <div style={{marginTop: 24, display: 'flex', gap: 12}}>
        {[
          {name: 'C major', meta: 'Relative major', color: TEAL},
          {name: 'E major', meta: 'Dominant', color: PURPLE},
          {name: 'F major', meta: 'Subdominant', color: '#c1443c'},
        ].map((c) => (
          <div
            key={c.name}
            style={{
              flex: 1,
              background: 'rgba(237,230,214,0.05)',
              border: '1px solid rgba(237,230,214,0.14)',
              borderRadius: 14,
              padding: '14px 16px',
            }}
          >
            <div style={{width: 9, height: 9, borderRadius: '50%', background: c.color}} />
            <div style={{fontFamily: DISPLAY, fontSize: 27, color: PAPER, marginTop: 8}}>{c.name}</div>
            <div style={{fontFamily: MONO, fontSize: 13, color: '#8a806a'}}>{c.meta}</div>
          </div>
        ))}
      </div>
      <div style={{marginTop: 24}}>
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
          <div style={{fontFamily: MONO, fontSize: 14, letterSpacing: 2.4, color: '#8a806a'}}>RECENTLY VIEWED</div>
          <div style={{fontFamily: MONO, fontSize: 14, color: AMBER}}>SEE ALL →</div>
        </div>
        <div style={{display: 'flex', gap: 12, marginTop: 12}}>
          {[
            {name: 'C', meta: 'major', color: TEAL},
            {name: 'G', meta: 'major', color: AMBER},
            {name: 'Em', meta: 'minor', color: PURPLE},
          ].map((c) => (
            <div
              key={c.name}
              style={{
                flex: 1,
                background: 'rgba(237,230,214,0.05)',
                border: '1px solid rgba(237,230,214,0.14)',
                borderRadius: 14,
                padding: '14px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <div
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 10,
                  background: `${c.color}2a`,
                  border: `1px solid ${c.color}66`,
                  color: c.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: DISPLAY,
                  fontSize: 22,
                }}
              >
                {c.name}
              </div>
              <div>
                <div style={{fontFamily: BODY, fontWeight: 700, fontSize: 21, color: PAPER}}>{c.name}</div>
                <div style={{fontFamily: MONO, fontSize: 13, color: '#8a806a'}}>{c.meta}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div
        style={{
          marginTop: 18,
          background: 'rgba(201,138,30,0.08)',
          border: '1px solid rgba(201,138,30,0.35)',
          borderRadius: 16,
          padding: '14px 18px',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
        }}
      >
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: '50%',
            background: AMBER,
            color: '#201400',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Play size={18} fill="#201400" />
        </div>
        <div style={{flex: 1}}>
          <div style={{fontFamily: MONO, fontSize: 13, letterSpacing: 1.6, color: AMBER}}>TRY THIS PROGRESSION</div>
          <div style={{fontFamily: BODY, fontWeight: 600, fontSize: 21, color: PAPER, marginTop: 3}}>Am · C · G · Em</div>
        </div>
        <Volume2 size={22} color="#8a806a" />
      </div>

      <div
        style={{
          marginTop: 14,
          display: 'flex',
          alignItems: 'center',
          gap: 13,
          background: 'rgba(63,107,99,0.1)',
          border: '1px solid rgba(63,107,99,0.35)',
          borderRadius: 14,
          padding: '12px 16px',
        }}
      >
        <div
          style={{
            width: 38,
            height: 38,
            borderRadius: '50%',
            background: 'rgba(63,107,99,0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Guitar size={19} color="#8fd0c2" />
        </div>
        <div style={{flex: 1}}>
          <div style={{fontFamily: MONO, fontSize: 12, letterSpacing: 1.6, color: '#8fd0c2'}}>FINGERING TIP</div>
          <div style={{fontFamily: BODY, fontSize: 18, color: '#cbc0a3', marginTop: 2}}>
            Let the high E ring — mute it with your palm if it buzzes.
          </div>
        </div>
      </div>
    </div>
  </Chrome>
);

const LyricLine: React.FC<{children: React.ReactNode}> = ({children}) => (
  <div style={{fontFamily: MONO, fontSize: 23, lineHeight: 2.3, color: INK}}>{children}</div>
);

const Ch: React.FC<{children: React.ReactNode}> = ({children}) => (
  <span style={{color: PURPLE, fontWeight: 700}}>{children}</span>
);

const Section: React.FC<{children: React.ReactNode}> = ({children}) => (
  <div style={{fontFamily: MONO, fontSize: 13, letterSpacing: 2, color: PURPLE, fontWeight: 700, marginTop: 18}}>{children}</div>
);

const ChartsScreen: React.FC = () => (
  <Chrome
    accent={PURPLE}
    active="Tools"
    header={<AppHeader back title="Song Charts" right={<Bookmark size={26} color={PAPER} />} />}
  >
    <div style={{flex: 1, display: 'flex', flexDirection: 'column', padding: '18px 24px 20px', minHeight: 0}}>
      <div style={{display: 'flex', gap: 10}}>
        <div
          style={{
            flex: 1,
            height: 62,
            borderRadius: 15,
            border: '1px solid rgba(237,230,214,0.16)',
            background: ELEVATED,
            display: 'flex',
            alignItems: 'center',
            gap: 11,
            padding: '0 18px',
          }}
        >
          <Search size={22} color="#8a806a" />
          <span style={{fontFamily: BODY, fontSize: 22, color: '#8a806a'}}>Search songs, artists, keys…</span>
        </div>
        <div
          style={{
            width: 62,
            height: 62,
            borderRadius: 15,
            border: '1px solid rgba(237,230,214,0.16)',
            background: ELEVATED,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SlidersHorizontal size={24} color={PAPER} />
        </div>
      </div>

      <div style={{display: 'flex', gap: 10, marginTop: 14}}>
        <Chip active color={PURPLE} size={18}>My charts</Chip>
        <Chip size={18}>Favourites</Chip>
        <Chip size={18}>Recently played</Chip>
      </div>

      <div
        style={{
          flex: 1,
          marginTop: 16,
          background: PAPER,
          borderRadius: 18,
          padding: '24px 28px',
          color: INK,
          boxShadow: '0 20px 50px rgba(0,0,0,0.45)',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'}}>
          <div>
            <div style={{fontFamily: DISPLAY, fontSize: 44, lineHeight: 1}}>HOUSE OF THE RISING SUN</div>
            <div style={{fontFamily: MONO, fontSize: 15, color: INK_SOFT, marginTop: 8}}>TRADITIONAL · 4/4 · CAPO 0</div>
          </div>
          <Heart size={26} color="#c1443c" fill="#c1443c" style={{marginTop: 4}} />
        </div>

        <div style={{display: 'flex', alignItems: 'center', gap: 12, marginTop: 18}}>
          <div
            style={{
              height: 58,
              borderRadius: 12,
              background: 'rgba(107,92,165,0.14)',
              border: `1.5px solid ${PURPLE}`,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '0 16px',
              flex: 1,
            }}
          >
            <span style={{fontFamily: MONO, fontSize: 13, color: INK_SOFT, letterSpacing: 1}}>KEY</span>
            <span style={{fontFamily: DISPLAY, fontSize: 32}}>G</span>
            <span style={{marginLeft: 'auto', fontFamily: MONO, fontSize: 13, color: INK_SOFT}}>transpose</span>
            <div style={{display: 'flex', gap: 6}}>
              {['−', '+'].map((s) => (
                <div
                  key={s}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 9,
                    border: '1.5px solid rgba(33,27,20,0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: DISPLAY,
                    fontSize: 22,
                  }}
                >
                  {s}
                </div>
              ))}
            </div>
          </div>
          <div
            style={{
              width: 58,
              height: 58,
              borderRadius: 12,
              border: '1.5px solid rgba(33,27,20,0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Play size={22} fill={INK} color={INK} />
          </div>
        </div>

        <div style={{marginTop: 8, overflow: 'hidden'}}>
          <Section>VERSE 1</Section>
          <LyricLine>
            <Ch>G</Ch> There is a <Ch>C</Ch> house in New Or<Ch>G</Ch>leans
          </LyricLine>
          <LyricLine>
            They <Ch>G</Ch> call the <Ch>C</Ch> Rising <Ch>G</Ch> Sun
          </LyricLine>
          <LyricLine>
            And it's <Ch>G</Ch> been the <Ch>C</Ch> ruin of <Ch>G</Ch> many a poor <Ch>D</Ch> boy
          </LyricLine>
          <LyricLine>
            And <Ch>G</Ch> God, I <Ch>C</Ch> know I'm <Ch>G</Ch> one <Ch>D</Ch>
          </LyricLine>
          <Section>CHORUS</Section>
          <LyricLine>
            <Ch>G</Ch> Oh, mother, <Ch>C</Ch> tell your <Ch>G</Ch> children
          </LyricLine>
          <LyricLine>
            Not to <Ch>G</Ch> do what <Ch>C</Ch> I have <Ch>G</Ch> done
          </LyricLine>
          <Section>BRIDGE</Section>
          <LyricLine>
            <Ch>G</Ch> One foot on the <Ch>C</Ch> platform
          </LyricLine>
          <LyricLine>
            <Ch>G</Ch> The other on the <Ch>C</Ch> train
          </LyricLine>
          <LyricLine>
            <Ch>G</Ch> Go tell my <Ch>C</Ch> baby <Ch>G</Ch> sister
          </LyricLine>
          <Section>VERSE 2</Section>
          <LyricLine>
            <Ch>G</Ch> There is a <Ch>C</Ch> house in New Or<Ch>G</Ch>leans
          </LyricLine>
          <LyricLine>
            They <Ch>G</Ch> call the <Ch>C</Ch> Rising <Ch>G</Ch> Sun
          </LyricLine>
          <LyricLine>
            And it's <Ch>G</Ch> been the <Ch>C</Ch> ruin of <Ch>G</Ch> many a poor <Ch>D</Ch> boy
          </LyricLine>
          <LyricLine>
            And <Ch>G</Ch> God, I <Ch>C</Ch> know I'm <Ch>G</Ch> one <Ch>D</Ch>
          </LyricLine>
          <Section>OUTRO</Section>
          <LyricLine>
            <Ch>G</Ch> One foot on the <Ch>C</Ch> platform
          </LyricLine>
          <LyricLine>
            <Ch>G</Ch> The other on the <Ch>C</Ch> train
          </LyricLine>
        </div>

        <div
          style={{
            marginTop: 'auto',
            paddingTop: 16,
            borderTop: '1px solid rgba(33,27,20,0.15)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{fontFamily: MONO, fontSize: 14, color: INK_SOFT}}>IN YOUR SETLIST · 3 SONGS</span>
          <span style={{fontFamily: MONO, fontSize: 14, color: PURPLE, fontWeight: 700}}>OPEN SETLIST →</span>
        </div>
      </div>
    </div>
  </Chrome>
);

/* ------------------------------- favorites ------------------------------- */

const FavoritesScreen: React.FC = () => (
  <Chrome
    accent={RED}
    active="Home"
    header={<AppHeader back title="Favorite Artists" right={<Chip color={AMBER} active size={16}>◉ 12</Chip>} />}
  >
    <div style={{flex: 1, display: 'flex', flexDirection: 'column', padding: '18px 24px 20px', minHeight: 0}}>
      <div
        style={{
          background: PAPER,
          borderRadius: 20,
          padding: '22px 24px',
          color: INK,
          boxShadow: '0 18px 40px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
          <span style={{fontFamily: MONO, fontSize: 14, letterSpacing: 2, color: '#c1443c', fontWeight: 700}}>TODAY'S TOP ARTIST</span>
          <Heart size={22} color="#c1443c" fill="#c1443c" />
        </div>
        <div style={{display: 'flex', alignItems: 'center', gap: 18, marginTop: 16}}>
          <div
            style={{
              width: 92,
              height: 92,
              borderRadius: '50%',
              background: '#c1443c',
              color: '#201400',
              fontFamily: DISPLAY,
              fontSize: 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            T
          </div>
          <div style={{flex: 1}}>
            <div style={{fontFamily: DISPLAY, fontSize: 44, lineHeight: 1}}>The Midnight Owls</div>
            <div style={{fontFamily: MONO, fontSize: 15, color: INK_SOFT, marginTop: 6}}>INDIE ROCK · 3 VOTES AHEAD</div>
          </div>
          <div style={{textAlign: 'right'}}>
            <div style={{fontFamily: DISPLAY, fontSize: 52, color: '#c1443c', lineHeight: 0.9}}>128</div>
            <div style={{fontFamily: MONO, fontSize: 12, color: INK_SOFT, letterSpacing: 1}}>VOTES</div>
          </div>
        </div>
        <div style={{height: 10, borderRadius: 999, background: 'rgba(33,27,20,0.12)', marginTop: 16, overflow: 'hidden'}}>
          <div style={{width: '78%', height: '100%', background: '#c1443c', borderRadius: 999}} />
        </div>
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10}}>
          <span style={{fontFamily: MONO, fontSize: 13, color: INK_SOFT}}>Your vote is counting today</span>
          <span style={{fontFamily: MONO, fontSize: 13, fontWeight: 700, color: '#c1443c'}}>VOTED ✓</span>
        </div>
      </div>

      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 22}}>
        <span style={{fontFamily: MONO, fontSize: 14, letterSpacing: 2.2, color: '#8a806a'}}>THE CHART · TODAY</span>
        <span style={{fontFamily: MONO, fontSize: 14, color: '#8a806a'}}>1 free vote / day</span>
      </div>

      <div style={{display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12}}>
        {[
          {rank: 2, name: 'Rosa Vela', meta: 'Soul · Austin', votes: 96, color: TEAL},
          {rank: 3, name: 'Kenji Trio', meta: 'Jazz · 4-piece', votes: 71, color: AMBER},
          {rank: 4, name: 'Ada Bloom', meta: 'Synth-pop', votes: 43, color: PURPLE},
          {rank: 5, name: 'Nova & The Tide', meta: 'Dream pop · 5-piece', votes: 31, color: '#8a5a44'},
          {rank: 6, name: 'Diego Ruiz', meta: 'Percussion · Session', votes: 24, color: TEAL},
          {rank: 7, name: 'Paper Lanterns', meta: 'Folk · Duo', votes: 18, color: AMBER},
          {rank: 8, name: 'The Static Hearts', meta: 'Garage · 3-piece', votes: 12, color: PURPLE},
        ].map((r) => (
          <div
            key={r.rank}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              background: 'rgba(237,230,214,0.04)',
              border: '1px solid rgba(237,230,214,0.1)',
              borderRadius: 14,
              padding: '12px 16px',
            }}
          >
            <span style={{fontFamily: DISPLAY, fontSize: 30, color: '#8a806a', width: 28}}>{r.rank}</span>
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: r.color,
                color: '#201400',
                fontFamily: DISPLAY,
                fontSize: 24,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {r.name[0]}
            </div>
            <div style={{flex: 1}}>
              <div style={{fontFamily: BODY, fontWeight: 700, fontSize: 25, color: PAPER, lineHeight: 1.15}}>{r.name}</div>
              <div style={{fontFamily: MONO, fontSize: 14, color: '#8a806a'}}>{r.meta}</div>
            </div>
            <div style={{textAlign: 'right'}}>
              <div style={{fontFamily: DISPLAY, fontSize: 30, color: PAPER, lineHeight: 1}}>{r.votes}</div>
              <div style={{fontFamily: MONO, fontSize: 11, color: '#8a806a'}}>VOTES</div>
            </div>
            <div
              style={{
                fontFamily: MONO,
                fontSize: 13,
                fontWeight: 700,
                color: PAPER,
                border: '1.5px solid rgba(237,230,214,0.28)',
                borderRadius: 999,
                padding: '8px 14px',
              }}
            >
              VOTE
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          marginTop: 18,
          background: 'rgba(63,107,99,0.1)',
          border: '1px solid rgba(63,107,99,0.4)',
          borderRadius: 16,
          padding: '14px 16px',
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
          <Users size={18} color={TEAL} />
          <span style={{fontFamily: MONO, fontSize: 13, letterSpacing: 1.4, color: TEAL, fontWeight: 700}}>PEOPLE YOU FOLLOW VOTED TODAY</span>
        </div>
        <div style={{display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontFamily: BODY, fontSize: 20, color: '#cbc0a3'}}>
          <strong style={{color: PAPER}}>Dana</strong> voted for <strong style={{color: PAPER}}>Rosa Vela</strong>
          <span style={{marginLeft: 'auto', fontFamily: MONO, fontSize: 13, color: '#8a806a'}}>2 votes</span>
        </div>
      </div>

      <div
        style={{
          marginTop: 14,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          background: 'rgba(237,230,214,0.04)',
          border: '1px solid rgba(237,230,214,0.1)',
          borderRadius: 16,
          padding: '13px 16px',
        }}
      >
        <Flame size={22} color={RED} />
        <div style={{flex: 1}}>
          <div style={{fontFamily: MONO, fontSize: 12, letterSpacing: 1.4, color: '#8a806a'}}>VOTING STREAK</div>
          <div style={{fontFamily: BODY, fontWeight: 700, fontSize: 20, color: PAPER, marginTop: 2}}>4 days — keep it going</div>
        </div>
        <div style={{display: 'flex', gap: 5}}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                background: i < 4 ? RED : 'rgba(237,230,214,0.14)',
              }}
            />
          ))}
        </div>
      </div>

      <div
        style={{
          marginTop: 'auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          border: '1.5px dashed rgba(237,230,214,0.3)',
          borderRadius: 14,
          padding: '16px 0',
          fontFamily: MONO,
          fontSize: 16,
          fontWeight: 700,
          letterSpacing: 1.4,
          color: PAPER,
        }}
      >
        <span style={{fontSize: 22, lineHeight: 0}}>+</span> NOMINATE AN ARTIST
      </div>
    </div>
  </Chrome>
);

/* --------------------------------- chat --------------------------------- */

const Bubble: React.FC<{
  name?: string;
  me?: boolean;
  color?: string;
  children: React.ReactNode;
}> = ({name, me, color = TEAL, children}) => (
  <div style={{display: 'flex', justifyContent: me ? 'flex-end' : 'flex-start', gap: 11, alignItems: 'flex-end'}}>
    {!me && <div style={{width: 40, height: 40, borderRadius: '50%', background: color, flexShrink: 0}} />}
    <div style={{maxWidth: '76%'}}>
      {name && <div style={{fontFamily: MONO, fontSize: 12, color: '#8a806a', marginBottom: 5}}>{name}</div>}
      <div
        style={{
          background: me ? RED : '#26201a',
          color: me ? '#201400' : PAPER,
          border: me ? 'none' : '1px solid rgba(237,230,214,0.1)',
          borderRadius: me ? '20px 20px 4px 20px' : '20px 20px 20px 4px',
          padding: '14px 18px',
          fontFamily: BODY,
          fontWeight: me ? 600 : 400,
          fontSize: 23,
          lineHeight: 1.35,
        }}
      >
        {children}
      </div>
    </div>
  </div>
);

const ChatScreen: React.FC = () => (
  <Chrome
    accent={TEAL}
    active="Home"
    header={<AppHeader back title="Community Chat" right={<span style={{fontFamily: MONO, fontSize: 15, color: '#8a806a'}}>● 48 online</span>} />}
  >
    <div style={{flex: 1, display: 'flex', flexDirection: 'column', padding: '14px 22px 16px', minHeight: 0}}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          background: 'rgba(201,138,30,0.1)',
          border: '1px solid rgba(201,138,30,0.35)',
          borderRadius: 12,
          padding: '11px 14px',
        }}
      >
        <Flame size={19} color={AMBER} />
        <span style={{fontFamily: BODY, fontSize: 18, color: '#e8c07a'}}>
          <strong>Open mic tonight</strong> at The Roxy — 8pm, free entry.
        </span>
      </div>

      <div style={{display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0 4px'}}>
        <div style={{flex: 1, height: 1, background: 'rgba(237,230,214,0.1)'}} />
        <span style={{fontFamily: MONO, fontSize: 12, color: '#8a806a', letterSpacing: 1}}>TODAY</span>
        <div style={{flex: 1, height: 1, background: 'rgba(237,230,214,0.1)'}} />
      </div>

      <div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 15}}>
        <Bubble name="DANA · 2M" color="#c1443c">
          Anyone got a bass amp to lend for Friday's show?
        </Bubble>

        <Bubble me>I've got a Hartke 3500. DM me — I can drop it at soundcheck.</Bubble>

        <div style={{display: 'flex', gap: 11, alignItems: 'flex-end'}}>
          <div style={{width: 40, height: 40, borderRadius: '50%', background: TEAL, flexShrink: 0}} />
          <div>
            <div style={{fontFamily: MONO, fontSize: 12, color: '#8a806a', marginBottom: 5}}>KENJI · 1M</div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                background: '#26201a',
                border: '1px solid rgba(237,230,214,0.1)',
                borderRadius: '20px 20px 20px 4px',
                padding: '11px 14px',
                width: 420,
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  background: TEAL,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: PAPER,
                  flexShrink: 0,
                }}
              >
                <Play size={16} fill={PAPER} />
              </div>
              <div style={{display: 'flex', alignItems: 'center', gap: 2.5, flex: 1}}>
                {[10, 20, 14, 28, 18, 33, 12, 23, 15, 26, 9, 19, 13, 27, 17, 10, 22].map((h, i) => (
                  <div key={i} style={{width: 3, height: h, borderRadius: 2, background: 'rgba(237,230,214,0.55)'}} />
                ))}
              </div>
              <span style={{fontFamily: MONO, fontSize: 13, color: '#8a806a'}}>0:12</span>
            </div>
            <div style={{display: 'flex', gap: 7, marginTop: 7}}>
              {[
                {emoji: '🔥', count: 3},
                {emoji: '🎸', count: 2},
              ].map((r) => (
                <span
                  key={r.emoji}
                  style={{
                    fontFamily: MONO,
                    fontSize: 13,
                    color: PAPER,
                    background: 'rgba(237,230,214,0.08)',
                    border: '1px solid rgba(237,230,214,0.18)',
                    borderRadius: 999,
                    padding: '4px 10px',
                  }}
                >
                  {r.emoji} {r.count}
                </span>
              ))}
            </div>
          </div>
        </div>

        <Bubble name="PRIYA · 1M" color={AMBER}>
          Count me in. I'll bring the setlist and a spare cable.
        </Bubble>

        <Bubble me>Perfect — 4pm load-in. See you there.</Bubble>

        <Bubble name="MARCUS · NOW" color="#8a5a44">
          I'll bring the van if someone helps with the kit.
        </Bubble>

        <Bubble me>Legend. Soundcheck at 3?</Bubble>

        <Bubble name="DANA · NOW" color="#c1443c">
          Works for me — I'll post the setlist here.
        </Bubble>

        <Bubble me>Perfect. Bring earplugs, it gets loud.</Bubble>

        <Bubble name="PRIYA · NOW" color={AMBER}>
          I'll grab the spare cables too.
        </Bubble>

        <div style={{display: 'flex', alignItems: 'center', gap: 9}}>
          <div style={{display: 'flex', gap: 3}}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{width: 6, height: 6, borderRadius: '50%', background: '#8a806a'}} />
            ))}
          </div>
          <span style={{fontFamily: MONO, fontSize: 13, color: '#8a806a'}}>Dana is typing…</span>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          background: '#26201a',
          border: '1px solid rgba(237,230,214,0.14)',
          borderRadius: 999,
          padding: '12px 18px',
          marginTop: 12,
        }}
      >
        <span style={{fontFamily: BODY, fontSize: 21, color: '#8a806a', flex: 1}}>Message the scene…</span>
        <Mic size={23} color={TEAL} />
        <Send size={22} color={RED} />
      </div>
    </div>
  </Chrome>
);

/* -------------------------------- discover ------------------------------- */

const DiscoverScreen: React.FC = () => (
  <Chrome
    accent={AMBER}
    active="Swipe"
    header={<AppHeader brand right={<><SlidersHorizontal size={26} color={PAPER} /><BellButton /></>} />}
  >
    <div style={{flex: 1, display: 'flex', flexDirection: 'column', padding: '18px 24px 20px', minHeight: 0}}>
      <div style={{display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between'}}>
        <div>
          <div style={{fontFamily: MONO, fontSize: 14, letterSpacing: 2.8, color: RED}}>THE NOTICEBOARD</div>
          <div style={{fontFamily: DISPLAY, fontSize: 52, lineHeight: 0.96, color: PAPER, marginTop: 8}}>DISCOVER</div>
        </div>
        <span style={{fontFamily: MONO, fontSize: 15, color: '#8a806a'}}>12 nearby</span>
      </div>

      <div style={{display: 'flex', gap: 9, marginTop: 16}}>
        <Chip active color={AMBER} size={18}>All</Chip>
        <Chip size={18}>Drums</Chip>
        <Chip size={18}>Guitar</Chip>
        <Chip size={18}>Vocals</Chip>
        <Chip size={18}>Keys</Chip>
      </div>

      <div style={{position: 'relative', flex: 1, marginTop: 16, minHeight: 0}}>
        <div
          style={{
            position: 'absolute',
            inset: '14px 22px -14px',
            background: '#d9cfba',
            borderRadius: 22,
            transform: 'rotate(2.2deg)',
          }}
        />
        <div
          style={{
            position: 'relative',
            height: '100%',
            background: PAPER,
            borderRadius: 22,
            overflow: 'hidden',
            boxShadow: '0 26px 60px rgba(0,0,0,0.5)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            style={{
              height: 400,
              flexShrink: 0,
              position: 'relative',
              background: 'linear-gradient(135deg, #2c544a 0%, #1b2f2a 55%, #3a1f1c 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{position: 'absolute', width: 300, height: 300, borderRadius: '50%', background: 'radial-gradient(circle, rgba(255,77,77,0.35), rgba(255,77,77,0) 68%)'}} />
            <div style={{position: 'absolute', left: 40, bottom: 0, width: 200, height: 200, borderRadius: '50%', border: '2px solid rgba(237,230,214,0.14)'}} />
            <div style={{position: 'absolute', right: 30, top: 30, width: 120, height: 120, borderRadius: '50%', border: '2px solid rgba(237,230,214,0.1)'}} />
            <div
              style={{
                width: 190,
                height: 190,
                borderRadius: '50%',
                background: '#c1443c',
                color: '#201400',
                fontFamily: DISPLAY,
                fontSize: 96,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 20px 50px rgba(0,0,0,0.5)',
              }}
            >
              R
            </div>
            <div
              style={{
                position: 'absolute',
                right: 24,
                top: 24,
                transform: 'rotate(-8deg)',
                border: `5px solid ${RED}`,
                borderRadius: 12,
                color: RED,
                fontFamily: MONO,
                fontWeight: 700,
                fontSize: 28,
                padding: '2px 14px',
                background: 'rgba(22,19,15,0.25)',
              }}
            >
              LIKE
            </div>
            <div
              style={{
                position: 'absolute',
                left: 20,
                bottom: 20,
                display: 'flex',
                alignItems: 'center',
                gap: 7,
                background: 'rgba(22,19,15,0.8)',
                border: '1px solid rgba(237,230,214,0.18)',
                borderRadius: 999,
                padding: '7px 13px',
              }}
            >
              <MapPin size={16} color={AMBER} />
              <span style={{fontFamily: MONO, fontSize: 14, color: PAPER}}>1.2 km away</span>
            </div>
          </div>

          <div style={{flex: 1, padding: '20px 26px', display: 'flex', flexDirection: 'column', color: INK, minHeight: 0}}>
            <div style={{display: 'flex', alignItems: 'flex-end', gap: 12}}>
              <div style={{fontFamily: DISPLAY, fontSize: 64, lineHeight: 0.95}}>Rosa</div>
              <div style={{fontFamily: MONO, fontSize: 15, color: INK_SOFT, paddingBottom: 6}}>26 · AUSTIN</div>
            </div>
            <div style={{display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap'}}>
              {['DRUMS', 'ROCK', 'FUNK', '6 YRS', 'AVAILABLE'].map((t) => (
                <span
                  key={t}
                  style={{
                    fontFamily: MONO,
                    fontSize: 13,
                    fontWeight: 700,
                    color: TEAL,
                    background: 'rgba(63,107,99,0.13)',
                    border: '1px solid rgba(63,107,99,0.4)',
                    borderRadius: 999,
                    padding: '5px 11px',
                  }}
                >
                  {t}
                </span>
              ))}
            </div>
            <div style={{fontFamily: BODY, fontSize: 20, lineHeight: 1.45, marginTop: 14}}>
              Pocket-first drummer. Dirty garage tones, long outros, no click track. Free most weeknights.
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                marginTop: 14,
                background: 'rgba(33,27,20,0.06)',
                border: '1px solid rgba(33,27,20,0.12)',
                borderRadius: 12,
                padding: '9px 12px',
              }}
            >
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: '50%',
                  background: RED,
                  color: '#201400',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Play size={15} fill="#201400" />
              </div>
              <div style={{display: 'flex', alignItems: 'center', gap: 3, flex: 1}}>
                {[8, 16, 10, 21, 13, 24, 9, 19, 12, 22, 8, 17, 11, 20, 9, 15].map((h, i) => (
                  <div key={i} style={{width: 4, height: h, borderRadius: 2, background: 'rgba(33,27,20,0.38)'}} />
                ))}
              </div>
              <span style={{fontFamily: MONO, fontSize: 12, color: INK_SOFT}}>DEMO · 0:24</span>
            </div>
            <div style={{display: 'flex', gap: 10, marginTop: 14}}>
              {[
                {label: 'AVAILABILITY', value: 'Weeknights'},
                {label: 'BASED IN', value: 'East Austin'},
              ].map((info) => (
                <div
                  key={info.label}
                  style={{
                    flex: 1,
                    background: 'rgba(33,27,20,0.05)',
                    border: '1px solid rgba(33,27,20,0.12)',
                    borderRadius: 12,
                    padding: '10px 13px',
                  }}
                >
                  <div style={{fontFamily: MONO, fontSize: 11, letterSpacing: 1.4, color: INK_SOFT}}>{info.label}</div>
                  <div style={{fontFamily: BODY, fontWeight: 700, fontSize: 19, marginTop: 2}}>{info.value}</div>
                </div>
              ))}
            </div>

            <div style={{display: 'flex', alignItems: 'center', gap: 7, marginTop: 14}}>
              <span style={{fontFamily: MONO, fontSize: 11, letterSpacing: 1.4, color: INK_SOFT}}>SHARED GENRES</span>
              {['Rock', 'Funk', 'Indie'].map((g) => (
                <span
                  key={g}
                  style={{
                    fontFamily: MONO,
                    fontSize: 12,
                    fontWeight: 700,
                    color: TEAL,
                    background: 'rgba(63,107,99,0.12)',
                    borderRadius: 999,
                    padding: '3px 9px',
                  }}
                >
                  {g}
                </span>
              ))}
            </div>

            <div style={{display: 'flex', alignItems: 'center', gap: 10, marginTop: 14}}>
              <div style={{display: 'flex'}}>
                {['#c1443c', TEAL].map((c, i) => (
                  <div
                    key={c}
                    style={{
                      width: 30,
                      height: 30,
                      borderRadius: '50%',
                      background: c,
                      border: '2px solid #ede6d6',
                      marginLeft: i ? -10 : 0,
                    }}
                  />
                ))}
              </div>
              <span style={{fontFamily: BODY, fontSize: 17, color: INK_SOFT}}>
                You both follow <strong style={{color: INK}}>Dana</strong>
              </span>
            </div>

            <div
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-evenly',
                marginTop: 12,
                minHeight: 0,
              }}
            >
              <div>
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                  <span style={{fontFamily: MONO, fontSize: 11, letterSpacing: 1.6, color: INK_SOFT}}>FREE THIS WEEK</span>
                  <span style={{fontFamily: MONO, fontSize: 11, letterSpacing: 1, color: TEAL, fontWeight: 700}}>4 NIGHTS OPEN</span>
                </div>
                <div style={{display: 'flex', gap: 7, marginTop: 8}}>
                  {[
                    {d: 'M', on: true},
                    {d: 'T', on: true},
                    {d: 'W', on: false},
                    {d: 'T', on: true},
                    {d: 'F', on: false},
                    {d: 'S', on: true},
                    {d: 'S', on: false},
                  ].map((day, i) => (
                    <div
                      key={i}
                      style={{
                        flex: 1,
                        height: 64,
                        borderRadius: 10,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        background: day.on ? 'rgba(63,107,99,0.15)' : 'rgba(33,27,20,0.04)',
                        border: `1.5px solid ${day.on ? 'rgba(63,107,99,0.45)' : 'rgba(33,27,20,0.12)'}`,
                      }}
                    >
                      <span style={{fontFamily: MONO, fontSize: 18, fontWeight: 700, color: day.on ? TEAL : INK_SOFT}}>
                        {day.d}
                      </span>
                      <div
                        style={{
                          width: 6,
                          height: 6,
                          borderRadius: '50%',
                          background: day.on ? TEAL : 'rgba(33,27,20,0.15)',
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: 12,
                  background: 'rgba(201,138,30,0.1)',
                  border: '1px solid rgba(201,138,30,0.35)',
                  borderRadius: 12,
                  padding: '12px 14px',
                }}
              >
                <div style={{width: 5, borderRadius: 3, background: AMBER, flexShrink: 0}} />
                <div>
                  <div style={{fontFamily: BODY, fontSize: 19, fontStyle: 'italic', lineHeight: 1.35, color: INK}}>
                    “Tightest drummer I've played with — she hears the whole room.”
                  </div>
                  <div style={{fontFamily: MONO, fontSize: 11, letterSpacing: 1.2, color: INK_SOFT, marginTop: 6}}>
                    KENJI · 2 GIGS TOGETHER
                  </div>
                </div>
              </div>

              <div style={{display: 'flex', alignItems: 'center', gap: 7}}>
                <span style={{fontFamily: MONO, fontSize: 11, letterSpacing: 1.4, color: INK_SOFT}}>OPEN TO</span>
                {['Jam nights', 'Session work', 'Touring'].map((t) => (
                  <span
                    key={t}
                    style={{
                      fontFamily: MONO,
                      fontSize: 12,
                      fontWeight: 700,
                      color: '#8a5a44',
                      background: 'rgba(138,90,68,0.12)',
                      border: '1px solid rgba(138,90,68,0.3)',
                      borderRadius: 999,
                      padding: '4px 10px',
                    }}
                  >
                    {t}
                  </span>
                ))}
              </div>

              <div style={{display: 'flex', flexDirection: 'column', gap: 7}}>
                <div style={{display: 'flex', alignItems: 'center', gap: 9}}>
                  <Music2 size={17} color={INK_SOFT} />
                  <span style={{fontFamily: BODY, fontSize: 17, color: INK}}>
                    <strong>Ludwig '72</strong> kit · Zildjian A Customs
                  </span>
                </div>
                <div style={{display: 'flex', alignItems: 'center', gap: 9}}>
                  <Guitar size={17} color={INK_SOFT} />
                  <span style={{fontFamily: BODY, fontSize: 17, color: INK}}>
                    Also plays <strong>bass</strong> · has a touring van
                  </span>
                </div>
              </div>

              <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
                <Users size={17} color={INK_SOFT} />
                <span style={{fontFamily: MONO, fontSize: 11, letterSpacing: 1.4, color: INK_SOFT}}>3 MUTUAL</span>
                <div style={{display: 'flex'}}>
                  {['#c1443c', TEAL, AMBER].map((c, i) => (
                    <div
                      key={c}
                      style={{
                        width: 28,
                        height: 28,
                        borderRadius: '50%',
                        background: c,
                        border: '2px solid #ede6d6',
                        marginLeft: i ? -9 : 0,
                      }}
                    />
                  ))}
                </div>
                <span style={{fontFamily: BODY, fontSize: 16, color: INK_SOFT}}>Dana, Kenji, Priya</span>
              </div>
            </div>

            <div
              style={{
                marginTop: 12,
                fontFamily: BODY,
                fontWeight: 600,
                fontSize: 20,
                background: 'rgba(255,77,77,0.2)',
                borderRadius: 10,
                padding: '10px 14px',
              }}
            >
              Looking for: a garage-rock band
            </div>
          </div>
        </div>
      </div>

      <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 26, marginTop: 16}}>
        <div
          style={{
            width: 62,
            height: 62,
            borderRadius: '50%',
            border: '2.5px solid #c1443c',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <X size={28} color="#c1443c" />
        </div>
        <div
          style={{
            width: 78,
            height: 78,
            borderRadius: '50%',
            background: RED,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 0 34px rgba(255,77,77,0.4)',
          }}
        >
          <Heart size={34} color="#201400" fill="#201400" />
        </div>
        <div
          style={{
            width: 62,
            height: 62,
            borderRadius: '50%',
            border: '2.5px solid rgba(237,230,214,0.28)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Share2 size={26} color="#cbc0a3" />
        </div>
      </div>
    </div>
  </Chrome>
);

/* -------------------------------- export -------------------------------- */

const SCREENS: Record<ScreenId, React.ReactNode> = {
  map: <MapScreen />,
  chords: <ChordsScreen />,
  charts: <ChartsScreen />,
  favorites: <FavoritesScreen />,
  chat: <ChatScreen />,
  discover: <DiscoverScreen />,
};

export const PhoneShot: React.FC<{screenId: ScreenId}> = ({screenId = 'map'}) => {
  const [handle] = useState(() => delayRender('Loading screenshot fonts'));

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
      {SCREENS[screenId] ?? SCREENS.map}
    </AbsoluteFill>
  );
};
