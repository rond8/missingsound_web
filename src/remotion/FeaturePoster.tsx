import React, {useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, staticFile} from 'remotion';
import {Guitar, Heart, MapPin, MessagesSquare, Music2, Users} from 'lucide-react';

const BG = '#16130f';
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

type Feature = {
  n: string;
  title: string;
  copy: string;
  tag: string;
  accent: string;
  icon: React.ReactNode;
};

const FEATURES: Feature[] = [
  {
    n: '01',
    title: 'Musician Map',
    copy: 'See who is jamming near you, then sort players by distance.',
    tag: 'NEW',
    accent: TEAL,
    icon: <MapPin size={34} strokeWidth={2.2} />,
  },
  {
    n: '02',
    title: 'Chords Library',
    copy: 'Every chord, every voicing — guitar shapes and piano keys.',
    tag: 'NEW',
    accent: AMBER,
    icon: <Guitar size={34} strokeWidth={2.2} />,
  },
  {
    n: '03',
    title: 'Song Charts',
    copy: 'Save charts, transpose to any key, and favourite your go-to songs.',
    tag: 'NEW',
    accent: PURPLE,
    icon: <Music2 size={34} strokeWidth={2.2} />,
  },
  {
    n: '04',
    title: 'Favorite Artists',
    copy: 'Vote daily for the artists you love. Spend coins for extra votes.',
    tag: 'NEW',
    accent: '#c1443c',
    icon: <Heart size={34} strokeWidth={2.2} />,
  },
  {
    n: '05',
    title: 'Community Chat',
    copy: 'Talk shop live with the whole scene — reactions and voice notes.',
    tag: 'UPDATED',
    accent: TEAL,
    icon: <MessagesSquare size={34} strokeWidth={2.2} />,
  },
  {
    n: '06',
    title: 'Discover',
    copy: 'Filter by instrument, genre, or distance — then swipe your next bandmate.',
    tag: 'UPDATED',
    accent: AMBER,
    icon: <Users size={34} strokeWidth={2.2} />,
  },
];

const FeatureCard: React.FC<{feature: Feature}> = ({feature}) => {
  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        background: PAPER,
        borderRadius: 16,
        overflow: 'hidden',
        boxShadow: '0 14px 34px rgba(0,0,0,0.42)',
        border: '1px solid rgba(33,27,20,0.18)',
      }}
    >
      {/* ticket stub */}
      <div
        style={{
          width: 84,
          flexShrink: 0,
          background: `${feature.accent}1f`,
          borderRight: '2px dashed rgba(33,27,20,0.22)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '24px 0 18px',
          color: feature.accent,
        }}
      >
        {feature.icon}
        <span style={{fontFamily: MONO, fontSize: 13, fontWeight: 700, letterSpacing: 1}}>{feature.n}</span>
      </div>

      {/* perforation notches */}
      <div
        style={{
          position: 'absolute',
          left: 76,
          top: -9,
          width: 18,
          height: 18,
          borderRadius: '50%',
          background: BG,
        }}
      />
      <div
        style={{
          position: 'absolute',
          left: 76,
          bottom: -9,
          width: 18,
          height: 18,
          borderRadius: '50%',
          background: BG,
        }}
      />

      {/* body */}
      <div
        style={{
          flex: 1,
          padding: '16px 20px',
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
          <div style={{fontFamily: DISPLAY, fontSize: 30, lineHeight: 1, color: INK, letterSpacing: 0.3, whiteSpace: 'nowrap'}}>
            {feature.title}
          </div>
          <span
            style={{
              fontFamily: MONO,
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: 1,
              color: feature.tag === 'NEW' ? RED : INK_SOFT,
              border: `1.5px solid ${feature.tag === 'NEW' ? RED : 'rgba(33,27,20,0.3)'}`,
              borderRadius: 999,
              padding: '3px 7px',
              flexShrink: 0,
            }}
          >
            {feature.tag}
          </span>
        </div>
        <div style={{fontFamily: BODY, fontSize: 17, lineHeight: 1.38, color: INK_SOFT, marginTop: 10}}>
          {feature.copy}
        </div>
      </div>
    </div>
  );
};

export const FeaturePoster: React.FC = () => {
  const [handle] = useState(() => delayRender('Loading poster fonts'));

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

      {/* stage lighting */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 780px 560px at 50% -12%, rgba(255,77,77,0.26), rgba(255,77,77,0) 68%), radial-gradient(ellipse 520px 420px at -8% 108%, rgba(201,138,30,0.18), rgba(201,138,30,0) 70%), radial-gradient(ellipse 520px 420px at 108% 104%, rgba(63,107,99,0.22), rgba(63,107,99,0) 70%)',
        }}
      />
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse 70% 60% at 50% 50%, rgba(0,0,0,0) 55%, rgba(0,0,0,0.5) 100%)',
        }}
      />

      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          padding: '46px 52px 40px',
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
              fontSize: 12.5,
              letterSpacing: 2,
              color: '#cbc0a3',
              border: '1.5px dashed rgba(237,230,214,0.32)',
              borderRadius: 999,
              padding: '7px 15px',
            }}
          >
            NEW FEATURES — VOL. 02
          </div>
        </div>

        {/* headline */}
        <div style={{marginTop: 26}}>
          <div style={{fontFamily: MONO, fontSize: 13, letterSpacing: 4.5, color: RED, textTransform: 'uppercase'}}>
            No. 002 — Fresh on the board
          </div>
          <div style={{fontFamily: DISPLAY, fontSize: 78, lineHeight: 0.98, color: PAPER, marginTop: 10}}>
            NEW ON THE
            <br />
            <span style={{color: RED}}>NOTICEBOARD.</span>
          </div>
          <div style={{fontFamily: BODY, fontSize: 21, lineHeight: 1.4, color: '#cbc0a3', marginTop: 14, maxWidth: 760}}>
            Six fresh ways to find your people, learn the songs, and get on stage.
          </div>
        </div>

        {/* sticker */}
        <div
          style={{
            position: 'absolute',
            top: 148,
            right: 62,
            width: 150,
            height: 150,
            borderRadius: '50%',
            border: `3px solid ${RED}`,
            background: 'rgba(255,77,77,0.09)',
            transform: 'rotate(-9deg)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            boxShadow: '0 0 0 7px rgba(255,77,77,0.07), 0 0 42px rgba(255,77,77,0.22)',
          }}
        >
          <div style={{fontFamily: MONO, fontSize: 9, letterSpacing: 3, color: '#ffb3b3'}}>JUST</div>
          <div style={{fontFamily: DISPLAY, fontSize: 36, lineHeight: 1, color: RED}}>LANDED</div>
          <div style={{fontFamily: MONO, fontSize: 8, letterSpacing: 1.2, color: '#ffb3b3'}}>6 NEW FEATURES</div>
        </div>

        {/* features */}
        <div
          style={{
            marginTop: 24,
            flex: 1,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gridTemplateRows: 'repeat(3, 1fr)',
            gap: 16,
          }}
        >
          {FEATURES.map((f) => (
            <FeatureCard key={f.n} feature={f} />
          ))}
        </div>

        {/* footer */}
        <div
          style={{
            marginTop: 18,
            paddingTop: 14,
            borderTop: '1.5px dashed rgba(237,230,214,0.22)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 20,
          }}
        >
          <div style={{minWidth: 0}}>
            <div style={{fontFamily: MONO, fontSize: 10.5, letterSpacing: 2.2, color: RED, fontWeight: 700}}>ALSO INSIDE</div>
            <div style={{fontFamily: MONO, fontSize: 10.5, letterSpacing: 0.8, color: '#8a806a', marginTop: 5, lineHeight: 1.5}}>
              AUDIO FEED · GIGS · GEAR · BANDS · AUDITIONS · TUNER
              <br />
              METRONOME · KARAOKE · JAM LAB · TV · LEADERBOARD
            </div>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              background: RED,
              color: '#201400',
              borderRadius: 999,
              padding: '12px 20px',
              fontFamily: MONO,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: 1,
              whiteSpace: 'nowrap',
              boxShadow: `0 0 34px rgba(255,77,77,0.35)`,
            }}
          >
            FREE ON ANDROID
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
