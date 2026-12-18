import {AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

const BG = '#16130f';
const ELEVATED = '#201b15';
const PAPER = '#ede6d6';
const INK = '#211b14';
const RED = '#ff4d4d';
const VENUE_RED = '#c1443c';
const TEAL = '#3f6b63';

const DISPLAY = "'Anton', 'Arial Narrow', sans-serif";
const BODY = "'Work Sans', system-ui, sans-serif";
const MONO = "'Space Mono', 'Courier New', monospace";

const SCENE_LEN = 150;

/* Deterministic pseudo-random (stable across renders) */
function rand(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const Scene: React.FC<{children: React.ReactNode}> = ({children}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const enter = spring({frame, fps, config: {damping: 200}});
  const enterY = interpolate(enter, [0, 1], [60, 0]);
  const exitStart = SCENE_LEN - 18;
  const exitOpacity = interpolate(frame, [exitStart, SCENE_LEN], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exitY = interpolate(frame, [exitStart, SCENE_LEN], [0, -40], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill
      style={{
        opacity: exitOpacity,
        transform: `translateY(${enterY + exitY}px)`,
        background: BG,
        padding: 80,
        justifyContent: 'center',
      }}
    >
      {children}
    </AbsoluteFill>
  );
};

const Eyebrow: React.FC<{children: React.ReactNode}> = ({children}) => (
  <div
    style={{
      fontFamily: MONO,
      fontSize: 30,
      letterSpacing: 6,
      textTransform: 'uppercase',
      color: RED,
      border: '3px dashed rgba(237,230,214,0.28)',
      display: 'inline-block',
      padding: '14px 24px',
      borderRadius: 14,
      alignSelf: 'flex-start',
    }}
  >
    {children}
  </div>
);

const Title: React.FC<{children: React.ReactNode}> = ({children}) => (
  <div style={{fontFamily: DISPLAY, fontSize: 150, lineHeight: 1.02, color: PAPER, marginTop: 40}}>
    {children}
  </div>
);

const Sub: React.FC<{children: React.ReactNode}> = ({children}) => (
  <div style={{fontFamily: BODY, fontSize: 44, lineHeight: 1.45, color: '#cbc0a3', marginTop: 36, maxWidth: 860}}>
    {children}
  </div>
);

/* ---------------- Scene 1: Hero ---------------- */
const Hero: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const minis = [
    {name: 'Rosa', role: 'Drums', swatch: '#C1443C', rot: -6},
    {name: 'Kenji', role: 'Bass', swatch: '#3F6B63', rot: 4},
    {name: 'Ada', role: 'Vocals', swatch: '#F2A93B', rot: -3},
    {name: 'Marcus', role: 'Guitar', swatch: '#8A5A44', rot: 7},
    {name: 'Priya', role: 'Synth', swatch: '#6B5CA5', rot: -8},
  ];
  return (
    <Scene>
      <Eyebrow>No. 001 — Now forming</Eyebrow>
      <Title>
        Find your <span style={{color: RED}}>lineup</span>.
      </Title>
      <Sub>Missing Sound connects musicians who want to jam, gig, or start something from scratch.</Sub>
      <div style={{display: 'flex', gap: 26, marginTop: 90}}>
        {minis.map((m, i) => {
          const s = spring({frame: frame - 25 - i * 7, fps, config: {damping: 200}});
          const y = interpolate(s, [0, 1], [120, 0]);
          const floatY = Math.sin((frame - i * 9) / 14) * 10;
          return (
            <div
              key={m.name}
              style={{
                width: 160,
                height: 210,
                borderRadius: 18,
                background: PAPER,
                padding: 20,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                transform: `translateY(${y + floatY}px) rotate(${m.rot}deg)`,
                opacity: s,
                boxShadow: '0 18px 50px rgba(0,0,0,0.5)',
              }}
            >
              <div style={{width: 40, height: 40, borderRadius: '50%', background: m.swatch}} />
              <div>
                <div style={{fontFamily: DISPLAY, fontSize: 30, color: INK}}>{m.name}</div>
                <div style={{fontFamily: MONO, fontSize: 20, color: '#6b6250', textTransform: 'uppercase'}}>{m.role}</div>
              </div>
            </div>
          );
        })}
      </div>
    </Scene>
  );
};

/* ---------------- Scene 2: Discover ---------------- */
const Discover: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const cardX = interpolate(frame, [10, 55], [-700, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const cardRot = interpolate(frame, [10, 55], [-10, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const stampScale = spring({frame: frame - 62, fps, config: {damping: 12}});
  const btnPop = spring({frame: frame - 80, fps, config: {damping: 12}});
  return (
    <Scene>
      <Eyebrow>The noticeboard</Eyebrow>
      <Title>
        Swipe. <span style={{color: RED}}>Match.</span>
      </Title>
      <div style={{display: 'flex', justifyContent: 'center', marginTop: 70, position: 'relative'}}>
        <div
          style={{
            width: 640,
            borderRadius: 24,
            background: PAPER,
            color: INK,
            padding: 48,
            transform: `translateX(${cardX}px) rotate(${cardRot}deg)`,
            boxShadow: '0 24px 70px rgba(0,0,0,0.55)',
          }}
        >
          <div style={{display: 'flex', alignItems: 'center', gap: 28}}>
            <div
              style={{
                width: 130,
                height: 130,
                borderRadius: '50%',
                background: '#C1443C',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: DISPLAY,
                fontSize: 60,
                color: '#201400',
              }}
            >
              R
            </div>
            <div>
              <div style={{fontFamily: DISPLAY, fontSize: 72}}>Rosa</div>
              <div style={{fontFamily: MONO, fontSize: 26, color: '#6b6250'}}>AUSTIN · 6 YRS</div>
            </div>
          </div>
          <div style={{display: 'flex', gap: 14, marginTop: 30}}>
            {['DRUMS', 'ROCK', 'FUNK'].map((t) => (
              <span
                key={t}
                style={{
                  fontFamily: MONO,
                  fontSize: 24,
                  fontWeight: 700,
                  padding: '10px 22px',
                  borderRadius: 999,
                  background: 'rgba(63,107,99,0.16)',
                  color: TEAL,
                  border: '2px solid rgba(63,107,99,0.4)',
                }}
              >
                {t}
              </span>
            ))}
          </div>
          <div
            style={{
              marginTop: 28,
              fontSize: 32,
              fontWeight: 600,
              background: 'rgba(255,77,77,0.25)',
              display: 'inline-block',
              padding: '12px 24px',
              borderRadius: 14,
            }}
          >
            Looking for: a garage-rock band
          </div>
          {stampScale > 0 && (
            <div
              style={{
                position: 'absolute',
                top: 30,
                left: 30,
                padding: '12px 34px',
                border: `7px solid ${RED}`,
                borderRadius: 16,
                fontFamily: MONO,
                fontWeight: 700,
                fontSize: 52,
                color: RED,
                transform: `rotate(-16deg) scale(${stampScale})`,
                background: 'rgba(22,19,15,0.35)',
              }}
            >
              LIKE
            </div>
          )}
        </div>
      </div>
      <div style={{display: 'flex', justifyContent: 'center', gap: 60, marginTop: 60, transform: `scale(${Math.max(btnPop, 0.001)})`}}>
        <div
          style={{
            width: 130,
            height: 130,
            borderRadius: '50%',
            border: `5px solid ${VENUE_RED}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 60,
            color: VENUE_RED,
          }}
        >
          ✕
        </div>
        <div
          style={{
            width: 130,
            height: 130,
            borderRadius: '50%',
            background: RED,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 60,
            color: '#201400',
          }}
        >
          ♥
        </div>
      </div>
    </Scene>
  );
};

/* ---------------- Scene 3: Feed ---------------- */
const FeedScene: React.FC = () => {
  const frame = useCurrentFrame();
  const bars = 28;
  return (
    <Scene>
      <Eyebrow>Audio feed</Eyebrow>
      <Title>
        Share your <span style={{color: RED}}>sound.</span>
      </Title>
      <div
        style={{
          marginTop: 80,
          background: ELEVATED,
          borderRadius: 28,
          padding: 56,
          border: '2px solid rgba(237,230,214,0.18)',
        }}
      >
        <div style={{display: 'flex', alignItems: 'flex-end', gap: 10, height: 220}}>
          {Array.from({length: bars}).map((_, i) => {
            const h = 40 + rand(i * 3.7) * 180;
            const wobble = Math.sin(frame / 6 + i * 0.7) * 0.5 + 0.5;
            const hot = i / bars < (frame % 120) / 120;
            return (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: h * (0.35 + 0.65 * wobble),
                  borderRadius: 8,
                  background: hot ? RED : 'rgba(237,230,214,0.25)',
                }}
              />
            );
          })}
        </div>
        <div style={{display: 'flex', alignItems: 'center', gap: 30, marginTop: 44}}>
          <div
            style={{
              width: 110,
              height: 110,
              borderRadius: '50%',
              background: RED,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 52,
              color: '#201400',
            }}
          >
            ▶
          </div>
          <div>
            <div style={{fontFamily: BODY, fontWeight: 800, fontSize: 52, color: PAPER}}>@nekrokevz</div>
            <div style={{fontFamily: MONO, fontSize: 28, color: RED, marginTop: 6}}>ORAS · HIP-HOP</div>
          </div>
        </div>
      </div>
    </Scene>
  );
};

/* ---------------- Scene 4: Gigs ---------------- */
const Gigs: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const gigs = [
    {title: 'Drummer wanted — Friday at The Roxy', meta: 'ROCK · AUSTIN · PAID', hot: true},
    {title: 'Bassist for wedding band', meta: 'FUNK · WEEKENDS', hot: false},
    {title: 'Synth player for synthwave duo', meta: 'SYNTHWAVE · REMOTE', hot: false},
  ];
  return (
    <Scene>
      <Eyebrow>Gig board</Eyebrow>
      <Title>
        Land the <span style={{color: RED}}>gig.</span>
      </Title>
      <div style={{display: 'flex', flexDirection: 'column', gap: 30, marginTop: 70}}>
        {gigs.map((g, i) => {
          const s = spring({frame: frame - 20 - i * 12, fps, config: {damping: 200}});
          const y = interpolate(s, [0, 1], [140, 0]);
          return (
            <div
              key={g.title}
              style={{
                background: '#26201a',
                border: '2px solid rgba(237,230,214,0.12)',
                borderRadius: 22,
                padding: '38px 44px',
                opacity: s,
                transform: `translateY(${y}px)`,
              }}
            >
              <div style={{fontFamily: DISPLAY, fontSize: 50, color: PAPER}}>{g.title}</div>
              <div style={{display: 'flex', alignItems: 'center', gap: 24, marginTop: 16}}>
                <span style={{fontFamily: MONO, fontSize: 26, color: RED}}>{g.meta}</span>
                {g.hot && i === 0 && (
                  <span
                    style={{
                      fontFamily: MONO,
                      fontSize: 24,
                      color: TEAL,
                      border: `2px solid ${TEAL}`,
                      padding: '8px 20px',
                      borderRadius: 12,
                    }}
                  >
                    ✓ APPLIED
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Scene>
  );
};

/* ---------------- Scene 5: Community ---------------- */
const Community: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const msgs = [
    {me: false, text: 'That fill at 1:23 was nasty 🥁'},
    {me: true, text: 'Thanks! Want to jam Saturday?'},
    {me: false, text: 'Bringing the bass. See you at 4!'},
  ];
  return (
    <Scene>
      <Eyebrow>Matches & chat</Eyebrow>
      <Title>
        Match. Chat. <span style={{color: RED}}>Jam.</span>
      </Title>
      <div style={{display: 'flex', flexDirection: 'column', gap: 34, marginTop: 80}}>
        {msgs.map((m, i) => {
          const s = spring({frame: frame - 20 - i * 22, fps, config: {damping: 200}});
          const y = interpolate(s, [0, 1], [100, 0]);
          return (
            <div key={i} style={{display: 'flex', justifyContent: m.me ? 'flex-end' : 'flex-start'}}>
              <div
                style={{
                  maxWidth: '78%',
                  padding: '30px 40px',
                  borderRadius: 30,
                  fontSize: 42,
                  fontFamily: BODY,
                  lineHeight: 1.35,
                  opacity: s,
                  transform: `translateY(${y}px)`,
                  background: m.me ? RED : '#26201a',
                  color: m.me ? '#201400' : PAPER,
                  border: m.me ? 'none' : '2px solid rgba(237,230,214,0.12)',
                }}
              >
                {m.text}
              </div>
            </div>
          );
        })}
      </div>
    </Scene>
  );
};

/* ---------------- Scene 6: CTA ---------------- */
const Cta: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame: frame - 15, fps, config: {damping: 11}});
  const glow = 0.5 + 0.5 * Math.sin(frame / 10);
  return (
    <Scene>
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center'}}>
        <Eyebrow>No. 001 — Now forming</Eyebrow>
        <div style={{fontFamily: DISPLAY, fontSize: 170, color: PAPER, marginTop: 50, lineHeight: 1}}>
          MISSING
          <br />
          <span style={{color: RED}}>SOUND</span>
        </div>
        <div style={{fontFamily: MONO, fontSize: 32, letterSpacing: 4, color: '#cbc0a3', marginTop: 36}}>
          REAL ACCOUNTS · REAL MUSICIANS
        </div>
        <div
          style={{
            marginTop: 90,
            width: 720,
            padding: '44px 0',
            borderRadius: 24,
            background: RED,
            color: '#201400',
            fontFamily: BODY,
            fontWeight: 700,
            fontSize: 54,
            transform: `scale(${Math.max(pop, 0.001)})`,
            boxShadow: `0 0 ${60 + glow * 60}px rgba(255,77,77,${0.35 + glow * 0.25})`,
          }}
        >
          Create your account
        </div>
        <div style={{fontFamily: MONO, fontSize: 30, color: '#8a806a', marginTop: 40}}>
          Post who you are. Swipe who you need.
        </div>
      </div>
    </Scene>
  );
};

export const PromoVideo: React.FC = () => {
  return (
    <AbsoluteFill style={{background: BG}}>
      <Audio src={staticFile('audio/promo-track.wav')} volume={0.55} />
      <link
        href="https://fonts.googleapis.com/css2?family=Anton&family=Work+Sans:wght@400;600;700;800&family=Space+Mono:wght@400;700&display=swap"
        rel="stylesheet"
      />
      <Sequence from={0} durationInFrames={SCENE_LEN} name="Hero">
        <Hero />
      </Sequence>
      <Sequence from={SCENE_LEN} durationInFrames={SCENE_LEN} name="Discover">
        <Discover />
      </Sequence>
      <Sequence from={SCENE_LEN * 2} durationInFrames={SCENE_LEN} name="Feed">
        <FeedScene />
      </Sequence>
      <Sequence from={SCENE_LEN * 3} durationInFrames={SCENE_LEN} name="Gigs">
        <Gigs />
      </Sequence>
      <Sequence from={SCENE_LEN * 4} durationInFrames={SCENE_LEN} name="Community">
        <Community />
      </Sequence>
      <Sequence from={SCENE_LEN * 5} durationInFrames={SCENE_LEN} name="CTA">
        <Cta />
      </Sequence>
    </AbsoluteFill>
  );
};
