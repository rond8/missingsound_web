import {AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';

const BG = '#16130f';
const ELEVATED = '#201b15';
const PAPER = '#ede6d6';
const RED = '#ff4d4d';
const TEAL = '#3f6b63';

const DISPLAY = "'Anton', 'Arial Narrow', sans-serif";
const BODY = "'Work Sans', system-ui, sans-serif";
const MONO = "'Space Mono', 'Courier New', monospace";

const SCENE_LEN = 150;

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
  <div style={{fontFamily: DISPLAY, fontSize: 140, lineHeight: 1.02, color: PAPER, marginTop: 40}}>
    {children}
  </div>
);

const Sub: React.FC<{children: React.ReactNode}> = ({children}) => (
  <div style={{fontFamily: BODY, fontSize: 44, lineHeight: 1.45, color: '#cbc0a3', marginTop: 36, maxWidth: 860}}>
    {children}
  </div>
);

/* ---------------- Scene 1: Hook ---------------- */
const Hook: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame: frame - 15, fps, config: {damping: 11}});
  const ring = spring({frame: frame - 40, fps, config: {damping: 14}});
  return (
    <Scene>
      <Eyebrow>Solo artist?</Eyebrow>
      <Title>
        Not for <span style={{color: RED}}>long.</span>
      </Title>
      <Sub>You, your songs, and nobody to play them with — Missing Sound fixes that.</Sub>
      <div style={{display: 'flex', justifyContent: 'center', marginTop: 90, transform: `scale(${Math.max(pop, 0.001)})`}}>
        <div style={{borderRadius: '50%', padding: 8, background: 'conic-gradient(from 120deg, #ff4d4d, #c1443c, #3f6b63, #ff4d4d)'}}>
          <div
            style={{
              width: 300,
              height: 300,
              borderRadius: '50%',
              background: '#C1443C',
              border: '8px solid #000',
              display: 'grid',
              placeItems: 'center',
              fontFamily: DISPLAY,
              fontSize: 130,
              color: '#201400',
            }}
          >
            Y
          </div>
        </div>
      </div>
      <div style={{textAlign: 'center', fontFamily: MONO, fontSize: 32, color: PAPER, marginTop: 40, opacity: ring}}>
        @you · VOCALS + GUITAR
      </div>
    </Scene>
  );
};

/* ---------------- Scene 2: Post ---------------- */
const Post: React.FC = () => {
  const frame = useCurrentFrame();
  const bars = 26;
  return (
    <Scene>
      <Eyebrow>Step 1 — Post</Eyebrow>
      <Title>
        Get <span style={{color: RED}}>heard.</span>
      </Title>
      <Sub>Upload your first track to the feed. No studio, no label, no gatekeepers.</Sub>
      <div
        style={{
          marginTop: 80,
          background: ELEVATED,
          border: '2px solid rgba(237,230,214,0.18)',
          borderRadius: 28,
          padding: 56,
        }}
      >
        <div style={{display: 'flex', alignItems: 'flex-end', gap: 10, height: 200}}>
          {Array.from({length: bars}).map((_, i) => {
            const h = 40 + rand(i * 5.1) * 160;
            const wobble = Math.sin(frame / 6 + i * 0.7) * 0.5 + 0.5;
            return (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: h * (0.35 + 0.65 * wobble),
                  borderRadius: 8,
                  background: i % 5 === 0 ? RED : 'rgba(237,230,214,0.25)',
                }}
              />
            );
          })}
        </div>
        <div style={{display: 'flex', alignItems: 'center', gap: 28, marginTop: 40}}>
          <div
            style={{
              width: 100,
              height: 100,
              borderRadius: '50%',
              background: RED,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 44,
              color: '#201400',
            }}
          >
            ▶
          </div>
          <div>
            <div style={{fontFamily: BODY, fontWeight: 800, fontSize: 50, color: PAPER}}>My first demo</div>
            <div style={{fontFamily: MONO, fontSize: 28, color: RED, marginTop: 6}}>ORIGINAL SONG</div>
          </div>
        </div>
      </div>
    </Scene>
  );
};

/* ---------------- Scene 3: Discovered ---------------- */
const Discovered: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const likes = [55, 85, 115];
  return (
    <Scene>
      <Eyebrow>Step 2 — Get found</Eyebrow>
      <Title>
        Bands find <span style={{color: RED}}>you.</span>
      </Title>
      <Sub>Your track lands on swipe decks everywhere. Likes roll in while you sleep.</Sub>
      <div style={{display: 'flex', flexDirection: 'column', gap: 28, marginTop: 80}}>
        {[
          {name: 'Rosa · Drums', note: 'liked your demo'},
          {name: 'The Midnight Howlers', note: 'need a vocalist like you'},
          {name: 'Kenji · Bass', note: 'sent a collab request'},
        ].map((n, i) => {
          const s = spring({frame: frame - 20 - i * 18, fps, config: {damping: 200}});
          const y = interpolate(s, [0, 1], [120, 0]);
          const heart = likes.includes(frame - i * 18) ? 1.4 : 1;
          return (
            <div
              key={n.name}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 30,
                background: ELEVATED,
                border: '2px solid rgba(237,230,214,0.18)',
                borderRadius: 26,
                padding: '30px 40px',
                opacity: s,
                transform: `translateY(${y}px)`,
              }}
            >
              <div
                style={{
                  width: 96,
                  height: 96,
                  borderRadius: '50%',
                  background: ['#C1443C', '#3F6B63', '#F2A93B'][i],
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontFamily: DISPLAY,
                  fontSize: 44,
                  color: '#201400',
                  flexShrink: 0,
                }}
              >
                {n.name[0]}
              </div>
              <div style={{flex: 1}}>
                <div style={{fontFamily: BODY, fontWeight: 800, fontSize: 46, color: PAPER}}>{n.name}</div>
                <div style={{fontFamily: MONO, fontSize: 28, color: RED, marginTop: 4}}>{n.note}</div>
              </div>
              <div style={{fontSize: 64, color: RED, transform: `scale(${heart})`}}>♥</div>
            </div>
          );
        })}
      </div>
    </Scene>
  );
};

/* ---------------- Scene 4: Collab ---------------- */
const Collab: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const msgs = [
    {me: false, text: 'Your demo is exactly our sound 🎸'},
    {me: true, text: 'Thank you! When do we jam?'},
    {me: false, text: 'Saturday. Bringing the full band 🔥'},
  ];
  return (
    <Scene>
      <Eyebrow>Step 3 — Connect</Eyebrow>
      <Title>
        Match. Chat. <span style={{color: RED}}>Jam.</span>
      </Title>
      <div style={{display: 'flex', flexDirection: 'column', gap: 34, marginTop: 80}}>
        {msgs.map((m, i) => {
          const s = spring({frame: frame - 15 - i * 25, fps, config: {damping: 200}});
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

/* ---------------- Scene 5: Gigs ---------------- */
const GigsScene: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const gigs = [
    {title: 'Friday night — The Roxy', meta: 'VOCALS · PAID', mine: true},
    {title: 'Wedding set — Tagaytay', meta: 'GUITAR · PAID', mine: false},
  ];
  return (
    <Scene>
      <Eyebrow>Step 4 — Get booked</Eyebrow>
      <Title>
        Play real <span style={{color: RED}}>gigs.</span>
      </Title>
      <Sub>Apply straight from the gig board. Show up, play, get paid.</Sub>
      <div style={{display: 'flex', flexDirection: 'column', gap: 30, marginTop: 70}}>
        {gigs.map((g, i) => {
          const s = spring({frame: frame - 20 - i * 15, fps, config: {damping: 200}});
          const y = interpolate(s, [0, 1], [140, 0]);
          return (
            <div
              key={g.title}
              style={{
                background: '#26201a',
                border: g.mine ? '3px solid #FFD700' : '2px solid rgba(237,230,214,0.12)',
                borderRadius: 22,
                padding: '38px 44px',
                opacity: s,
                transform: `translateY(${y}px)`,
              }}
            >
              <div style={{fontFamily: DISPLAY, fontSize: 52, color: PAPER}}>{g.title}</div>
              <div style={{display: 'flex', alignItems: 'center', gap: 24, marginTop: 16}}>
                <span style={{fontFamily: MONO, fontSize: 28, color: RED}}>{g.meta}</span>
                {g.mine && (
                  <span
                    style={{
                      fontFamily: MONO,
                      fontSize: 26,
                      color: TEAL,
                      border: `2px solid ${TEAL}`,
                      padding: '8px 22px',
                      borderRadius: 12,
                    }}
                  >
                    ✓ YOU'RE BOOKED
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

/* ---------------- Scene 6: CTA ---------------- */
const Cta: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const pop = spring({frame: frame - 15, fps, config: {damping: 11}});
  const glow = 0.5 + 0.5 * Math.sin(frame / 10);
  return (
    <Scene>
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center'}}>
        <Eyebrow>Missing Sound</Eyebrow>
        <div style={{fontFamily: DISPLAY, fontSize: 150, color: PAPER, marginTop: 50, lineHeight: 1.05}}>
          YOUR SOLO
          <br />
          ERA ENDS <span style={{color: RED}}>HERE.</span>
        </div>
        <div style={{fontFamily: MONO, fontSize: 30, letterSpacing: 4, color: '#cbc0a3', marginTop: 36}}>
          POST · MATCH · GIG · REPEAT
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
          Free. Your band is waiting.
        </div>
      </div>
    </Scene>
  );
};

export const SoloVideo: React.FC = () => {
  return (
    <AbsoluteFill style={{background: BG}}>
      <Audio src={staticFile('audio/solo-track.wav')} volume={0.55} />
      <link
        href="https://fonts.googleapis.com/css2?family=Anton&family=Work+Sans:wght@400;600;700;800&family=Space+Mono:wght@400;700&display=swap"
        rel="stylesheet"
      />
      <Sequence from={0} durationInFrames={SCENE_LEN} name="Hook">
        <Hook />
      </Sequence>
      <Sequence from={SCENE_LEN} durationInFrames={SCENE_LEN} name="Post">
        <Post />
      </Sequence>
      <Sequence from={SCENE_LEN * 2} durationInFrames={SCENE_LEN} name="Discovered">
        <Discovered />
      </Sequence>
      <Sequence from={SCENE_LEN * 3} durationInFrames={SCENE_LEN} name="Collab">
        <Collab />
      </Sequence>
      <Sequence from={SCENE_LEN * 4} durationInFrames={SCENE_LEN} name="Gigs">
        <GigsScene />
      </Sequence>
      <Sequence from={SCENE_LEN * 5} durationInFrames={SCENE_LEN} name="CTA">
        <Cta />
      </Sequence>
    </AbsoluteFill>
  );
};
