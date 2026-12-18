import React, {useEffect, useState} from 'react';
import {
  AbsoluteFill,
  Audio,
  continueRender,
  delayRender,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

const BG = '#0a0806';
const AMBER = '#F2A93B';
const GOLD = '#FFD27A';
const PAPER = '#ede6d6';
const INK = '#211b14';
const DIM = '#cbc0a3';
const RED = '#ff4d4d';
const TEAL = '#3f6b63';

const DISPLAY = "'Anton', 'Arial Narrow', sans-serif";
const BODY = "'Work Sans', system-ui, sans-serif";
const MONO = "'Space Mono', 'Courier New', monospace";

const fontCss = `
@font-face{font-family:'Anton';src:url('${staticFile('fonts/Anton-Regular.woff2')}') format('woff2');font-weight:400;font-style:normal;}
@font-face{font-family:'Space Mono';src:url('${staticFile('fonts/SpaceMono-Regular.woff2')}') format('woff2');font-weight:400;font-style:normal;}
@font-face{font-family:'Space Mono';src:url('${staticFile('fonts/SpaceMono-Bold.woff2')}') format('woff2');font-weight:700;font-style:normal;}
@font-face{font-family:'Work Sans';src:url('${staticFile('fonts/WorkSans-Variable.woff2')}') format('woff2');font-weight:100 900;font-style:normal;}
`;

/* deterministic pseudo-random */
function rand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/* ---------------------------------------------------------------- */
/* background                                                        */
/* ---------------------------------------------------------------- */

const Sparkles: React.FC = () => {
  const frame = useCurrentFrame();
  const items = Array.from({length: 26}, (_, i) => i);
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      {items.map((i) => {
        const x = rand(i + 1) * 100;
        const y = rand(i + 40) * 100;
        const size = 2 + rand(i + 90) * 5;
        const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(frame / 13 + i * 1.7));
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${y}%`,
              width: size,
              height: size,
              borderRadius: '50%',
              background: i % 4 === 0 ? GOLD : PAPER,
              opacity: twinkle * 0.55,
              boxShadow: `0 0 ${size * 3}px rgba(242,169,59,0.65)`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};

const Backdrop: React.FC = () => {
  const frame = useCurrentFrame();
  const drift = Math.sin(frame / 90) * 40;
  const drift2 = Math.cos(frame / 70) * 50;
  return (
    <AbsoluteFill
      style={{
        background: `
          radial-gradient(ellipse 900px 700px at ${50 + drift / 8}% -8%, rgba(242,169,59,0.24), rgba(242,169,59,0) 66%),
          radial-gradient(ellipse 700px 600px at -10% ${72 + drift2 / 40}%, rgba(255,77,77,0.16), rgba(255,77,77,0) 70%),
          radial-gradient(ellipse 640px 600px at 110% ${82 + drift / 50}%, rgba(63,107,99,0.20), rgba(63,107,99,0) 70%),
          ${BG}
        `,
      }}
    >
      <Sparkles />
      {/* faint spotlight beams */}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(115deg, rgba(255,210,122,0.07) 0%, rgba(255,210,122,0) 26%, rgba(255,210,122,0) 74%, rgba(255,210,122,0.05) 100%)',
          opacity: 0.9,
        }}
      />
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.45) 100%)',
        }}
      />
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- */
/* shared bits                                                       */
/* ---------------------------------------------------------------- */

const Scene: React.FC<{duration: number; children: React.ReactNode; pad?: number}> = ({
  duration,
  children,
  pad = 84,
}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const enter = spring({frame, fps, config: {damping: 200}});
  const enterY = interpolate(enter, [0, 1], [70, 0]);
  const exitOpacity = interpolate(frame, [duration - 12, duration], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exitY = interpolate(frame, [duration - 12, duration], [0, -34], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill
      style={{
        padding: pad,
        justifyContent: 'center',
        opacity: exitOpacity,
        transform: `translateY(${enterY + exitY}px)`,
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

const Eyebrow: React.FC<{children: React.ReactNode; color?: string}> = ({children, color = AMBER}) => (
  <div
    style={{
      fontFamily: MONO,
      fontSize: 25,
      fontWeight: 700,
      letterSpacing: 7,
      textTransform: 'uppercase',
      color,
      border: `3px dashed ${color}66`,
      display: 'inline-block',
      padding: '12px 22px',
      borderRadius: 12,
      alignSelf: 'flex-start',
      marginBottom: 32,
    }}
  >
    {children}
  </div>
);

const Trophy: React.FC<{size?: number}> = ({size = 150}) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <defs>
      <linearGradient id="awards-gold" x1="10" y1="6" x2="54" y2="58" gradientUnits="userSpaceOnUse">
        <stop stopColor="#FFE9B8" />
        <stop offset="0.45" stopColor={GOLD} />
        <stop offset="1" stopColor="#C98A1E" />
      </linearGradient>
    </defs>
    <path
      d="M17 9h30v13.5C47 34.4 39 43 32 43S17 34.4 17 22.5V9Z"
      fill="url(#awards-gold)"
      stroke="#FFE9B8"
      strokeWidth="1.4"
    />
    <path
      d="M17 13H8.5v5.2c0 6.8 4.6 12 10.4 13.1M47 13h8.5v5.2c0 6.8-4.6 12-10.4 13.1"
      stroke="#C98A1E"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path d="M28.5 43h7v8h-7z" fill="#C98A1E" />
    <path d="M22 51h20v5H22z" fill="url(#awards-gold)" stroke="#FFE9B8" strokeWidth="1" />
    <path
      d="m32 16.5 1.9 4.2 4.6.6-3.4 3.2.9 4.5-4-2.2-4 2.2.9-4.5-3.4-3.2 4.6-.6 1.9-4.2Z"
      fill={INK}
      opacity="0.72"
    />
  </svg>
);

const GradientText: React.FC<{children: React.ReactNode; size: number; mt?: number}> = ({
  children,
  size,
  mt = 0,
}) => (
  <div style={{marginTop: mt, filter: 'drop-shadow(0 10px 34px rgba(242,169,59,0.28))'}}>
    <div
      style={{
        fontFamily: DISPLAY,
        fontSize: size,
        lineHeight: 0.98,
        letterSpacing: -3,
        background: `linear-gradient(180deg, #FFF2D2 0%, ${GOLD} 38%, ${AMBER} 74%, #C98A1E 100%)`,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        WebkitTextFillColor: 'transparent',
        color: 'transparent',
      }}
    >
      {children}
    </div>
  </div>
);

const SolidTitle: React.FC<{children: React.ReactNode; size?: number; color?: string; mt?: number}> = ({
  children,
  size = 132,
  color = PAPER,
  mt = 0,
}) => (
  <div
    style={{
      fontFamily: DISPLAY,
      fontSize: size,
      lineHeight: 0.98,
      letterSpacing: -3,
      color,
      marginTop: mt,
      textShadow: '0 12px 40px rgba(0,0,0,0.55)',
    }}
  >
    {children}
  </div>
);

const Sub: React.FC<{children: React.ReactNode; size?: number; mt?: number; color?: string}> = ({
  children,
  size = 38,
  mt = 34,
  color = DIM,
}) => (
  <div
    style={{
      fontFamily: BODY,
      fontSize: size,
      lineHeight: 1.42,
      color,
      marginTop: mt,
      maxWidth: 860,
    }}
  >
    {children}
  </div>
);

/* ---------------------------------------------------------------- */
/* scene 1 — intro                                                   */
/* ---------------------------------------------------------------- */

const S1 = 96;

const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const badge = spring({frame: frame - 4, fps, config: {damping: 150}});
  const badgeY = interpolate(badge, [0, 1], [-60, 0]);
  const title = spring({frame: frame - 16, fps, config: {damping: 180}});
  const titleScale = interpolate(title, [0, 1], [0.86, 1]);

  return (
    <Scene duration={S1}>
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center'}}>
        <div
          style={{
            transform: `translateY(${badgeY}px) scale(${badge})`,
            width: 196,
            height: 196,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'radial-gradient(circle at 34% 26%, rgba(255,233,184,0.4), rgba(242,169,59,0.16) 52%, rgba(242,169,59,0.04) 100%)',
            border: '3px solid rgba(255,210,122,0.55)',
            boxShadow: '0 0 90px rgba(242,169,59,0.35)',
            marginBottom: 44,
          }}
        >
          <Trophy size={122} />
        </div>

        <div style={{fontFamily: MONO, fontSize: 24, fontWeight: 700, letterSpacing: 9, color: AMBER, marginBottom: 22}}>
          MISSING SOUND PRESENTS
        </div>

        <div style={{transform: `scale(${titleScale})`, opacity: title}}>
          <SolidTitle size={128}>NOMINATION</SolidTitle>
          <GradientText size={178}>AWARDS</GradientText>
        </div>

        <Sub size={36} mt={30}>
          The scene nominates. The best rise.
        </Sub>

        <div
          style={{
            marginTop: 40,
            fontFamily: MONO,
            fontSize: 21,
            fontWeight: 700,
            letterSpacing: 4,
            color: INK,
            background: AMBER,
            padding: '12px 26px',
            borderRadius: 999,
            boxShadow: '0 12px 40px rgba(242,169,59,0.35)',
          }}
        >
          NOMINATIONS NOW OPEN
        </div>
      </div>
    </Scene>
  );
};

/* ---------------------------------------------------------------- */
/* scene 2 — how it works                                            */
/* ---------------------------------------------------------------- */

const S2 = 120;

const STEPS = [
  {
    n: '01',
    title: 'Browse the categories',
    copy: 'Every award, its requirements, and the deadline — all in one place.',
  },
  {
    n: '02',
    title: 'Nominate your pick',
    copy: 'One name per category. Submit it straight from the Events page.',
  },
  {
    n: '03',
    title: 'Beat the deadline',
    copy: 'Nominations lock automatically when the countdown hits zero.',
  },
];

const HowItWorks: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  return (
    <Scene duration={S2}>
      <Eyebrow>How it works</Eyebrow>
      <SolidTitle size={104}>Three steps.</SolidTitle>
      <GradientText size={104} mt={-6}>
        One spotlight.
      </GradientText>

      <div style={{display: 'flex', flexDirection: 'column', gap: 26, marginTop: 58}}>
        {STEPS.map((step, i) => {
          const s = spring({frame: frame - 14 - i * 12, fps, config: {damping: 190}});
          const y = interpolate(s, [0, 1], [90, 0]);
          return (
            <div
              key={step.n}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 30,
                padding: '30px 34px',
                borderRadius: 26,
                background: 'rgba(237,230,214,0.045)',
                border: '2px solid rgba(242,169,59,0.22)',
                boxShadow: '0 24px 60px rgba(0,0,0,0.35)',
                opacity: s,
                transform: `translateY(${y}px)`,
              }}
            >
              <div
                style={{
                  width: 84,
                  height: 84,
                  flexShrink: 0,
                  borderRadius: 24,
                  background: i === 0 ? AMBER : 'rgba(242,169,59,0.14)',
                  border: '2px solid rgba(255,210,122,0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: DISPLAY,
                  fontSize: 44,
                  color: i === 0 ? INK : AMBER,
                }}
              >
                {step.n}
              </div>
              <div>
                <div style={{fontFamily: DISPLAY, fontSize: 46, color: PAPER, lineHeight: 1.05}}>
                  {step.title}
                </div>
                <div style={{fontFamily: BODY, fontSize: 26, color: DIM, marginTop: 8, lineHeight: 1.35}}>
                  {step.copy}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Scene>
  );
};

/* ---------------------------------------------------------------- */
/* scene 3 — app preview                                             */
/* ---------------------------------------------------------------- */

const S3 = 126;

const CATEGORIES = [
  {emoji: '🎸', name: 'Best Guitarist', sub: 'Lead · Rhythm · Acoustic', color: '#c1443c'},
  {emoji: '🎤', name: 'Best Vocalist', sub: 'Frontperson of the year', color: AMBER},
  {emoji: '🎶', name: 'Best Original Song', sub: 'Written by a local artist', color: TEAL},
  {emoji: '🥁', name: 'Best New Artist', sub: 'First 12 months on the scene', color: '#6b5ca5'},
];

const AppPreview: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const enter = spring({frame: frame - 4, fps, config: {damping: 170}});
  const y = interpolate(enter, [0, 1], [140, 0]);
  const highlight = spring({frame: frame - 62, fps, config: {damping: 200}});
  const pulse = 0.5 + 0.5 * Math.sin(frame / 9);

  return (
    <Scene duration={S3} pad={60}>
      <div
        style={{
          transform: `translateY(${y}px)`,
          borderRadius: 38,
          border: '2px solid rgba(242,169,59,0.3)',
          background: '#16130f',
          boxShadow: '0 40px 100px rgba(0,0,0,0.6)',
          overflow: 'hidden',
        }}
      >
        {/* phone header */}
        <div
          style={{
            padding: '34px 40px 30px',
            borderBottom: '1px solid rgba(242,169,59,0.14)',
            background: 'linear-gradient(180deg, rgba(242,169,59,0.09), rgba(242,169,59,0))',
          }}
        >
          <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
            <div style={{fontFamily: MONO, fontSize: 20, fontWeight: 700, letterSpacing: 4, color: AMBER}}>
              EVENTS
            </div>
            <div
              style={{
                fontFamily: MONO,
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: 2,
                color: GOLD,
                border: '1.5px solid rgba(255,210,122,0.45)',
                padding: '8px 14px',
                borderRadius: 999,
                background: 'rgba(242,169,59,0.1)',
              }}
            >
              CLOSES IN 12 DAYS
            </div>
          </div>
          <div style={{fontFamily: DISPLAY, fontSize: 62, color: PAPER, marginTop: 18, lineHeight: 1}}>
            Nomination Awards
          </div>
          <div style={{fontFamily: BODY, fontSize: 25, color: DIM, marginTop: 12}}>
            Pick one name per category. Requirements are shown before you submit.
          </div>
        </div>

        {/* category rows */}
        <div style={{padding: '28px 30px 18px', display: 'flex', flexDirection: 'column', gap: 18}}>
          {CATEGORIES.map((cat, i) => {
            const s = spring({frame: frame - 18 - i * 9, fps, config: {damping: 200}});
            const first = i === 0;
            const nominated = first ? highlight : 0;
            return (
              <div
                key={cat.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 24,
                  padding: '24px 26px',
                  borderRadius: 22,
                  background: first
                    ? `rgba(242,169,59,${0.08 + 0.06 * nominated})`
                    : '#201b15',
                  border: `2px solid ${
                    first ? `rgba(242,169,59,${0.35 + 0.35 * nominated})` : 'rgba(237,230,214,0.08)'
                  }`,
                  opacity: s,
                  transform: `translateY(${interpolate(s, [0, 1], [60, 0])}px)`,
                  boxShadow: first && nominated > 0.2 ? `0 0 ${30 * pulse}px rgba(242,169,59,0.22)` : 'none',
                }}
              >
                <div
                  style={{
                    width: 76,
                    height: 76,
                    flexShrink: 0,
                    borderRadius: 20,
                    background: `${cat.color}22`,
                    border: `2px solid ${cat.color}66`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 38,
                  }}
                >
                  {cat.emoji}
                </div>
                <div style={{flex: 1, minWidth: 0}}>
                  <div style={{fontFamily: DISPLAY, fontSize: 38, color: PAPER, lineHeight: 1.05}}>
                    {cat.name}
                  </div>
                  <div style={{fontFamily: MONO, fontSize: 18, color: '#9a907c', marginTop: 6, letterSpacing: 0.5}}>
                    {cat.sub}
                  </div>
                </div>
                <div
                  style={{
                    flexShrink: 0,
                    fontFamily: MONO,
                    fontSize: 17,
                    fontWeight: 700,
                    letterSpacing: 1.5,
                    padding: '13px 20px',
                    borderRadius: 999,
                    background: first && nominated > 0.5 ? AMBER : 'transparent',
                    border: '2px solid rgba(242,169,59,0.55)',
                    color: first && nominated > 0.5 ? INK : AMBER,
                    transform: `scale(${first ? interpolate(nominated, [0, 1], [1, 1.06]) : 1})`,
                  }}
                >
                  {first && nominated > 0.5 ? 'NOMINATED ✓' : 'NOMINATE'}
                </div>
              </div>
            );
          })}
        </div>

        <div
          style={{
            padding: '8px 40px 34px',
            fontFamily: MONO,
            fontSize: 18,
            letterSpacing: 1,
            color: '#7d7361',
          }}
        >
          ADMIN-SET CATEGORIES · LIVE DEADLINE COUNTDOWN · REQUIREMENTS LISTED
        </div>
      </div>
    </Scene>
  );
};

/* ---------------------------------------------------------------- */
/* scene 4 — statement                                               */
/* ---------------------------------------------------------------- */

const S4 = 96;

const CHIPS = ['Admin-set categories', 'Deadline countdown', 'Requirements listed'];

const Statement: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const first = spring({frame: frame - 6, fps, config: {damping: 180}});
  const second = spring({frame: frame - 16, fps, config: {damping: 180}});
  const glow = 0.55 + 0.45 * Math.sin(frame / 12);

  return (
    <Scene duration={S4}>
      <div style={{textAlign: 'center'}}>
        <div
          style={{
            margin: '0 auto 44px',
            width: 150,
            height: 150,
            borderRadius: '50%',
            border: '2px solid rgba(255,210,122,0.5)',
            background: 'radial-gradient(circle at 36% 30%, rgba(255,233,184,0.32), rgba(242,169,59,0.08) 70%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: `0 0 ${70 + 30 * glow}px rgba(242,169,59,0.26)`,
            transform: `scale(${first})`,
          }}
        >
          <Trophy size={94} />
        </div>

        <SolidTitle size={124}>YOUR SCENE.</SolidTitle>
        <div style={{opacity: second, transform: `scale(${interpolate(second, [0, 1], [0.9, 1])})`}}>
          <GradientText size={124} mt={4}>
            YOUR VOTE.
          </GradientText>
        </div>

        <div style={{display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center', marginTop: 52}}>
          {CHIPS.map((chip, i) => {
            const s = spring({frame: frame - 30 - i * 8, fps, config: {damping: 200}});
            return (
              <div
                key={chip}
                style={{
                  fontFamily: MONO,
                  fontSize: 18,
                  fontWeight: 700,
                  letterSpacing: 0.5,
                  color: PAPER,
                  background: 'rgba(237,230,214,0.05)',
                  border: '2px solid rgba(242,169,59,0.35)',
                  borderRadius: 999,
                  padding: '13px 18px',
                  whiteSpace: 'nowrap',
                  opacity: s,
                  transform: `translateY(${interpolate(s, [0, 1], [40, 0])}px)`,
                }}
              >
                {chip}
              </div>
            );
          })}
        </div>
      </div>
    </Scene>
  );
};

/* ---------------------------------------------------------------- */
/* scene 5 — CTA                                                     */
/* ---------------------------------------------------------------- */

const S5 = 72;

const Cta: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame: frame - 6, fps, config: {damping: 110}});
  const glow = 0.6 + 0.4 * Math.sin(frame / 10);

  return (
    <Scene duration={S5}>
      <div style={{textAlign: 'center'}}>
        <div style={{fontFamily: MONO, fontSize: 23, fontWeight: 700, letterSpacing: 7, color: AMBER}}>
          NOMINATIONS ARE OPEN
        </div>

        <SolidTitle size={96} mt={18}>
          Give credit.
        </SolidTitle>
        <GradientText size={96} mt={-2}>
          Get noticed.
        </GradientText>

        <div
          style={{
            margin: '52px auto 0',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 16,
            fontFamily: BODY,
            fontWeight: 800,
            fontSize: 34,
            color: INK,
            background: `linear-gradient(180deg, #FFE2A8, ${AMBER})`,
            borderRadius: 24,
            padding: '26px 40px',
            transform: `scale(${Math.max(pop, 0.001)})`,
            boxShadow: `0 20px 70px rgba(242,169,59,${0.35 + 0.2 * glow})`,
          }}
        >
          <span>Open Events</span>
          <span style={{fontFamily: MONO}}>→</span>
          <span>Nomination Awards</span>
        </div>

        <div
          style={{
            marginTop: 46,
            fontFamily: MONO,
            fontSize: 22,
            letterSpacing: 3,
            color: '#8f8571',
          }}
        >
          #MISSINGSOUND · #NOMINATIONAWARDS
        </div>

        <div style={{marginTop: 20, fontFamily: MONO, fontSize: 18, letterSpacing: 2, color: '#5f5748'}}>
          TAP THE FLOATING EVENTS BUTTON
        </div>
      </div>
    </Scene>
  );
};

/* ---------------------------------------------------------------- */
/* main composition                                                  */
/* ---------------------------------------------------------------- */

export const AwardsPromo: React.FC = () => {
  const [handle] = useState(() => delayRender('Loading awards promo fonts'));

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
      <Backdrop />
      <Audio src={staticFile('audio/awards-track.wav')} volume={0.5} />

      <Sequence from={0} durationInFrames={S1} name="Intro">
        <Intro />
      </Sequence>
      <Sequence from={S1} durationInFrames={S2} name="How it works">
        <HowItWorks />
      </Sequence>
      <Sequence from={S1 + S2} durationInFrames={S3} name="App preview">
        <AppPreview />
      </Sequence>
      <Sequence from={S1 + S2 + S3} durationInFrames={S4} name="Statement">
        <Statement />
      </Sequence>
      <Sequence from={S1 + S2 + S3 + S4} durationInFrames={S5} name="CTA">
        <Cta />
      </Sequence>
    </AbsoluteFill>
  );
};

export const AWARDS_PROMO_DURATION = S1 + S2 + S3 + S4 + S5;
