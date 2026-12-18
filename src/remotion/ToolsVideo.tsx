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

const ToolIcon: React.FC<{glyph: string; color?: string}> = ({glyph, color}) => (
  <div
    style={{
      width: 120,
      height: 120,
      borderRadius: 32,
      background: 'rgba(242,169,59,0.12)',
      border: '2px solid rgba(242,169,59,0.25)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontSize: 62,
      color: color ?? RED,
    }}
  >
    {glyph}
  </div>
);

/* ---------------- Scene 1: Intro ---------------- */
const Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const tools = [
    {glyph: '⚗', name: 'Jam Lab'},
    {glyph: '🎸', name: 'Chord Guitar'},
    {glyph: '◉', name: 'Tuner'},
    {glyph: '🎤', name: 'Duet'},
  ];
  return (
    <Scene>
      <Eyebrow>Musician toolkit</Eyebrow>
      <Title>
        Your pocket <span style={{color: RED}}>studio.</span>
      </Title>
      <Sub>Four pro tools built into Missing Sound — no extra apps, no gear required.</Sub>
      <div style={{display: 'flex', flexDirection: 'column', gap: 28, marginTop: 80}}>
        {tools.map((t, i) => {
          const s = spring({frame: frame - 25 - i * 10, fps, config: {damping: 200}});
          const x = interpolate(s, [0, 1], [-160, 0]);
          return (
            <div
              key={t.name}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 34,
                background: ELEVATED,
                border: '2px solid rgba(237,230,214,0.18)',
                borderRadius: 26,
                padding: '28px 36px',
                opacity: s,
                transform: `translateX(${x}px)`,
              }}
            >
              <ToolIcon glyph={t.glyph} />
              <div style={{fontFamily: BODY, fontWeight: 800, fontSize: 54, color: PAPER}}>{t.name}</div>
            </div>
          );
        })}
      </div>
    </Scene>
  );
};

/* ---------------- Scene 2: Jam Lab ---------------- */
const JamLab: React.FC = () => {
  const frame = useCurrentFrame();
  const channels = [
    {name: 'DRUMS', color: '#C1443C'},
    {name: 'BASS', color: '#3F6B63'},
    {name: 'KEYS', color: '#F2A93B'},
    {name: 'VOX', color: '#6B5CA5'},
  ];
  return (
    <Scene>
      <div style={{display: 'flex', alignItems: 'center', gap: 34}}>
        <ToolIcon glyph="⚗" />
        <Eyebrow>Jam Lab</Eyebrow>
      </div>
      <Title>
        Layer it <span style={{color: RED}}>up.</span>
      </Title>
      <Sub>Instruments, drums, mixer and FX — multitrack ideas in one studio.</Sub>
      <div
        style={{
          marginTop: 80,
          background: ELEVATED,
          border: '2px solid rgba(237,230,214,0.18)',
          borderRadius: 28,
          padding: '48px 40px',
          display: 'flex',
          gap: 36,
          justifyContent: 'center',
        }}
      >
        {channels.map((c, i) => {
          const level = 0.35 + 0.6 * Math.abs(Math.sin(frame / 12 + i * 1.4));
          return (
            <div key={c.name} style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22}}>
              <div
                style={{
                  width: 56,
                  height: 340,
                  borderRadius: 28,
                  background: 'rgba(237,230,214,0.1)',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: `${level * 100}%`,
                    background: c.color,
                    borderRadius: 28,
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    left: 6,
                    right: 6,
                    height: 22,
                    borderRadius: 11,
                    background: PAPER,
                    bottom: `calc(${(level * 100).toFixed(1)}% - 11px)`,
                    boxShadow: '0 4px 14px rgba(0,0,0,0.5)',
                  }}
                />
              </div>
              <div style={{fontFamily: MONO, fontSize: 26, color: PAPER}}>{c.name}</div>
            </div>
          );
        })}
      </div>
    </Scene>
  );
};

/* ---------------- Scene 3: Chord Guitar ---------------- */
const Guitar: React.FC = () => {
  const frame = useCurrentFrame();
  const chords = ['G', 'C', 'Em', 'D'];
  const active = Math.floor(frame / 30) % chords.length;
  const strings = 6;
  return (
    <Scene>
      <div style={{display: 'flex', alignItems: 'center', gap: 34}}>
        <ToolIcon glyph="🎸" />
        <Eyebrow>Chord Guitar</Eyebrow>
      </div>
      <Title>
        Strum <span style={{color: RED}}>anything.</span>
      </Title>
      <Sub>Tap chords and pick strings on four guitar types — from nylon to electric.</Sub>
      <div style={{display: 'flex', gap: 24, marginTop: 80}}>
        {chords.map((ch, i) => {
          const isActive = i === active;
          const pulse = isActive ? 1 + 0.06 * Math.sin(frame / 4) : 1;
          return (
            <div
              key={ch}
              style={{
                flex: 1,
                borderRadius: 24,
                padding: '36px 0',
                textAlign: 'center',
                background: isActive ? RED : ELEVATED,
                border: `3px solid ${isActive ? RED : 'rgba(237,230,214,0.18)'}`,
                transform: `scale(${pulse})`,
              }}
            >
              <div
                style={{
                  fontFamily: DISPLAY,
                  fontSize: 84,
                  color: isActive ? '#201400' : PAPER,
                }}
              >
                {ch}
              </div>
            </div>
          );
        })}
      </div>
      <div
        style={{
          marginTop: 48,
          background: ELEVATED,
          border: '2px solid rgba(237,230,214,0.18)',
          borderRadius: 28,
          padding: 48,
          display: 'flex',
          flexDirection: 'column',
          gap: 26,
        }}
      >
        {Array.from({length: strings}).map((_, i) => {
          const wave = Math.sin(frame / 5 - i * 0.9) * (active >= 0 ? 14 : 0);
          const lit = i <= 2;
          return (
            <div key={i} style={{height: 10, borderRadius: 5, background: lit ? RED : 'rgba(237,230,214,0.22)', transform: `translateX(${wave}px)`, width: `${100 - Math.abs(wave) / 8}%`}} />
          );
        })}
      </div>
    </Scene>
  );
};

/* ---------------- Scene 4: Tuner ---------------- */
const Tuner: React.FC = () => {
  const frame = useCurrentFrame();
  // Needle sweeps then locks dead-center
  const lockAt = 85;
  const sweep = Math.sin(frame / 9) * 46 * Math.max(0, 1 - frame / lockAt);
  const locked = frame >= lockAt;
  const angle = locked ? 0 : sweep;
  return (
    <Scene>
      <div style={{display: 'flex', alignItems: 'center', gap: 34}}>
        <ToolIcon glyph="◉" />
        <Eyebrow>Tuner</Eyebrow>
      </div>
      <Title>
        Dead <span style={{color: RED}}>center.</span>
      </Title>
      <Sub>Tune guitar, bass or ukulele with live pitch detection.</Sub>
      <div
        style={{
          marginTop: 80,
          background: ELEVATED,
          border: '2px solid rgba(237,230,214,0.18)',
          borderRadius: 28,
          padding: '56px 48px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <div style={{fontFamily: DISPLAY, fontSize: 120, color: locked ? '#7ee2a8' : PAPER}}>E</div>
        <div style={{fontFamily: MONO, fontSize: 28, color: '#8a806a', marginBottom: 30}}>329.6 HZ · HIGH E</div>
        <div style={{position: 'relative', width: 640, height: 300}}>
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: '50%',
              width: 640,
              height: 640,
              transform: 'translateX(-50%)',
              borderRadius: '50%',
              border: '10px solid rgba(237,230,214,0.15)',
              borderBottomColor: 'transparent',
              borderLeftColor: 'transparent',
              transformOrigin: 'center',
              rotate: '-45deg',
            }}
          />
          {[-40, -20, 0, 20, 40].map((t) => (
            <div
              key={t}
              style={{
                position: 'absolute',
                bottom: 190,
                left: '50%',
                width: t === 0 ? 12 : 7,
                height: t === 0 ? 60 : 36,
                background: t === 0 ? '#7ee2a8' : 'rgba(237,230,214,0.35)',
                borderRadius: 4,
                transformOrigin: '50% 190px',
                transform: `translateX(-50%) rotate(${t}deg)`,
              }}
            />
          ))}
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: '50%',
              width: 10,
              height: 200,
              background: locked ? '#7ee2a8' : RED,
              borderRadius: 5,
              transformOrigin: '50% 100%',
              transform: `translateX(-50%) rotate(${angle}deg)`,
              boxShadow: locked ? '0 0 40px rgba(126,226,168,0.8)' : '0 0 30px rgba(255,77,77,0.6)',
            }}
          />
          <div
            style={{
              position: 'absolute',
              bottom: -24,
              left: '50%',
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: locked ? '#7ee2a8' : RED,
              transform: 'translateX(-50%)',
            }}
          />
        </div>
        <div
          style={{
            marginTop: 60,
            fontFamily: MONO,
            fontSize: 32,
            letterSpacing: 3,
            color: locked ? '#7ee2a8' : RED,
            border: `3px solid ${locked ? '#7ee2a8' : RED}`,
            padding: '14px 44px',
            borderRadius: 16,
          }}
        >
          {locked ? '✓ IN TUNE' : 'TUNE UP…'}
        </div>
      </div>
    </Scene>
  );
};

/* ---------------- Scene 5: Duet ---------------- */
const Duet: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const join = spring({frame: frame - 40, fps, config: {damping: 100}});
  const shift = interpolate(join, [0, 1], [120, 0]);
  return (
    <Scene>
      <div style={{display: 'flex', alignItems: 'center', gap: 34}}>
        <ToolIcon glyph="🎤" />
        <Eyebrow>Duet</Eyebrow>
      </div>
      <Title>
        Sing <span style={{color: RED}}>together.</span>
      </Title>
      <Sub>Play or sing along with any track, mix it, and post it to the feed.</Sub>
      <div
        style={{
          marginTop: 80,
          background: ELEVATED,
          border: '2px solid rgba(237,230,214,0.18)',
          borderRadius: 28,
          padding: 56,
          display: 'flex',
          flexDirection: 'column',
          gap: 36,
        }}
      >
        {[
          {label: 'ORIGINAL · @nekrokevz', color: PAPER, bars: 22, seed: 5},
          {label: 'YOUR TAKE · @you', color: RED, bars: 22, seed: 41},
        ].map((t, r) => (
          <div key={t.label}>
            <div style={{fontFamily: MONO, fontSize: 26, color: t.color, marginBottom: 16}}>{t.label}</div>
            <div style={{display: 'flex', alignItems: 'center', gap: 7, height: 110, transform: `translateX(${r === 1 ? shift : -shift}px)`, opacity: r === 1 ? join : 1}}>
              {Array.from({length: t.bars}).map((_, i) => {
                const h = 20 + rand(t.seed + i * 1.3) * 90;
                const wob = Math.sin(frame / 7 + i * 0.6 + t.seed) * 0.5 + 0.5;
                return (
                  <div
                    key={i}
                    style={{
                      flex: 1,
                      height: h * (0.4 + 0.6 * wob),
                      borderRadius: 6,
                      background: r === 1 ? RED : 'rgba(237,230,214,0.3)',
                    }}
                  />
                );
              })}
            </div>
          </div>
        ))}
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24, marginTop: 12}}>
          <div style={{width: 96, height: 96, borderRadius: '50%', background: RED, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40, color: '#201400'}}>
            ⏺
          </div>
          <div style={{fontFamily: MONO, fontSize: 30, color: PAPER}}>REC · 00:{String(Math.floor(frame / 30) % 60).padStart(2, '0')}</div>
        </div>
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
        <Eyebrow>Musician toolkit</Eyebrow>
        <div style={{fontFamily: DISPLAY, fontSize: 190, color: PAPER, marginTop: 50, lineHeight: 1}}>
          OPEN
          <br />
          <span style={{color: RED}}>TOOLS</span>
        </div>
        <div style={{fontFamily: MONO, fontSize: 32, letterSpacing: 4, color: '#cbc0a3', marginTop: 36}}>
          JAM · STRUM · TUNE · DUET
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
          Start creating
        </div>
        <div style={{fontFamily: MONO, fontSize: 30, color: '#8a806a', marginTop: 40}}>
          Free inside Missing Sound.
        </div>
      </div>
    </Scene>
  );
};

export const ToolsVideo: React.FC = () => {
  return (
    <AbsoluteFill style={{background: BG}}>
      <Audio src={staticFile('audio/tools-track.wav')} volume={0.55} />
      <link
        href="https://fonts.googleapis.com/css2?family=Anton&family=Work+Sans:wght@400;600;700;800&family=Space+Mono:wght@400;700&display=swap"
        rel="stylesheet"
      />
      <Sequence from={0} durationInFrames={SCENE_LEN} name="Intro">
        <Intro />
      </Sequence>
      <Sequence from={SCENE_LEN} durationInFrames={SCENE_LEN} name="JamLab">
        <JamLab />
      </Sequence>
      <Sequence from={SCENE_LEN * 2} durationInFrames={SCENE_LEN} name="Guitar">
        <Guitar />
      </Sequence>
      <Sequence from={SCENE_LEN * 3} durationInFrames={SCENE_LEN} name="Tuner">
        <Tuner />
      </Sequence>
      <Sequence from={SCENE_LEN * 4} durationInFrames={SCENE_LEN} name="Duet">
        <Duet />
      </Sequence>
      <Sequence from={SCENE_LEN * 5} durationInFrames={SCENE_LEN} name="CTA">
        <Cta />
      </Sequence>
    </AbsoluteFill>
  );
};
