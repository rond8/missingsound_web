import {
  AbsoluteFill,
  Audio,
  interpolate,
  Img,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion'
import React from 'react'

const BG = '#0a0806'
const AMBER = '#F2A93B'
const SALMANGKA_BLUE = '#2563eb'
const PAPER = '#ede6d6'
const INK = '#211b14'
const RED = '#ff4d4d'

const DISPLAY = "'Anton', 'Arial Narrow', sans-serif"
const BODY = "'Work Sans', system-ui, sans-serif"
const MONO = "'Space Mono', 'Courier New', monospace"

const FPS = 30
const SCENE = 90 // 3 seconds per scene at 30fps

// Assets - place these in src/remotion/assets/
const POSTER = staticFile('assets/salmangka-poster.jpg')
const LOGO_DARK = staticFile('assets/salmangka-logo.png')
const MS_LOGO = staticFile('assets/missing-sound-logo.png')
const BG_MUSIC = staticFile('assets/promo-bgm.mp3')

/* ---------- shared helpers ---------- */

const SceneContainer: React.FC<{children: React.ReactNode}> = ({children}) => {
  const frame = useCurrentFrame()
  const {fps} = useVideoConfig()
  const enter = spring({frame, fps, config: {damping: 150}})
  const enterY = interpolate(enter, [0, 1], [80, 0])
  return (
    <AbsoluteFill
      style={{
        background: BG,
        opacity: 1,
        transform: `translateY(${enterY}px)`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 60,
      }}
    >
      {children}
    </AbsoluteFill>
  )
}

const Eyebrow: React.FC<{children: React.ReactNode; color?: string}> = ({children, color = AMBER}) => (
  <div
    style={{
      fontFamily: MONO,
      fontSize: 28,
      letterSpacing: 8,
      textTransform: 'uppercase',
      color,
      border: `3px dashed ${color}`,
      display: 'inline-block',
      padding: '12px 22px',
      borderRadius: 12,
      alignSelf: 'flex-start',
      marginBottom: 24,
    }}
  >
    {children}
  </div>
)

const BigText: React.FC<{children: React.ReactNode; size?: number; color?: string; weight?: number; mt?: number}> = ({
  children,
  size = 140,
  color = PAPER,
  weight = 900,
  mt = 0,
}) => (
  <div
    style={{
      fontFamily: DISPLAY,
      fontSize: size,
      lineHeight: 1,
      color,
      fontWeight: weight,
      textAlign: 'center',
      letterSpacing: -2,
      marginTop: mt,
    }}
  >
    {children}
  </div>
)

const SubText: React.FC<{children: React.ReactNode; size?: number; color?: string; mt?: number; ff?: string; fw?: number}> = ({
  children,
  size = 42,
  color = '#cbc0a3',
  mt = 36,
  ff = BODY,
  fw = 400,
}) => (
  <div
    style={{
      fontFamily: ff,
      fontSize: size,
      lineHeight: 1.4,
      color,
      fontWeight: fw,
      textAlign: 'center',
      marginTop: mt,
      maxWidth: 900,
    }}
  >
    {children}
  </div>
)

/* ---------- Scene 1: Missing Sound + Salmangka ---------- */

const Intro: React.FC = () => {
  const frame = useCurrentFrame()
  const {fps} = useVideoConfig()
  const logoScale = spring({frame, fps, config: {damping: 120}})
  const msFade = interpolate(frame, [0, 30, 60, 90], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})
  const salFade = interpolate(frame, [30, 60, 120, 150], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  return (
    <SceneContainer>
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40}}>
        <Img
          src={MS_LOGO}
          style={{
            width: 260,
            height: 260,
            opacity: msFade,
            filter: `drop-shadow(0 0 30px rgba(242,169,59,${msFade}))`,
            transform: `scale(${logoScale})`,
          }}
        />
        <BigText color="#F2A93B">MISSING SOUND</BigText>
        <SubText size={36} color="#cbc0a3" mt={10}>
          The musician noticeboard
        </SubText>

        <div style={{marginTop: 60, opacity: salFade, transform: `translateY(${interpolate(frame, [30, 90], [60, 0])}px)`}}>
          <Img
            src={LOGO_DARK}
            style={{width: 340, height: 340, filter: 'drop-shadow(0 0 40px rgba(37,99,235,0.4))'}}
          />
          <BigText size={110} color="#2563eb" mt={20}>
            SALMANGKA
          </BigText>
          <SubText size={34} color="#cbc0a3" mt={8}>
            RECORDS
          </SubText>
          <SubText size={26} color="#9ca3af" mt={16}>
            Spellbound Sounds · Est. 2024
          </SubText>
        </div>
      </div>
    </SceneContainer>
  )
}

/* ---------- Scene 2: Poster zoom ---------- */

const PosterScene: React.FC = () => {
  const frame = useCurrentFrame()
  const {fps} = useVideoConfig()
  const scale = interpolate(frame, [0, 60, 150, 210], [0.85, 1, 1.08, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  const opacity = interpolate(frame, [0, 30, 180, 210], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  return (
    <AbsoluteFill style={{background: BG, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity}}>
      <Img
        src={POSTER}
        style={{
          width: 860,
          height: 1530,
          transform: `scale(${scale})`,
          filter: 'drop-shadow(0 25px 60px rgba(0,0,0,0.7))',
        }}
      />
      <div style={{position: 'absolute', top: 60, left: 60, right: 60}}>
        <Eyebrow color="#2563eb">PARTNERSHIP OPEN</Eyebrow>
      </div>
    </AbsoluteFill>
  )
}

/* ---------- Scene 3: App preview ---------- */

const AppPreview: React.FC = () => {
  const frame = useCurrentFrame()
  const {fps} = useVideoConfig()
  const slide = interpolate(frame, [0, 40, 120, 180], [600, 0, 0, -600], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })
  const opacity = interpolate(frame, [0, 40, 140, 180], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  return (
    <AbsoluteFill style={{background: BG, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity}}>
      <div
        style={{
          width: 360,
          height: 640,
          background: '#16130f',
          borderRadius: 40,
          border: '2px solid rgba(242,169,59,0.25)',
          overflow: 'hidden',
          transform: `translateX(${slide}px)`,
          filter: 'drop-shadow(0 20px 50px rgba(0,0,0,0.6))',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Phone header */}
        <div style={{padding: 24, borderBottom: '1px solid rgba(242,169,59,0.15)', display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
          <div style={{fontFamily: DISPLAY, fontSize: 24, color: PAPER, fontWeight: 900}}>MISSING SOUND</div>
          <div style={{width: 12, height: 12, borderRadius: '50%', background: '#4CAF50'}} />
        </div>

        {/* App content mock */}
        <div style={{flex: 1, padding: 24, overflowY: 'auto', color: '#cbc0a3'}}>
          <div style={{fontFamily: BODY, fontSize: 26, fontWeight: 800, marginBottom: 20, color: PAPER}}>
            Events & Awards
          </div>
          <div style={{background: 'rgba(242,169,59,0.1)', border: '1px solid rgba(242,169,59,0.3)', borderRadius: 16, padding: 20, marginBottom: 24}}>
            <div style={{fontSize: 16, color: AMBER, fontWeight: 800, marginBottom: 8}}>Nomination Awards</div>
            <div style={{fontSize: 14, opacity: 0.8}}>Submit your pick before the deadline</div>
          </div>
          <div style={{background: '#201b15', borderRadius: 14, padding: 16, marginBottom: 16}}>
            <div style={{fontSize: 16, fontWeight: 800, color: PAPER, marginBottom: 6}}>Gear Exchange</div>
            <div style={{fontSize: 14, opacity: 0.7}}>Buy · sell · trade instruments</div>
          </div>
          <div style={{background: '#201b15', borderRadius: 14, padding: 16}}>
            <div style={{fontSize: 16, fontWeight: 800, color: PAPER, marginBottom: 6}}>Karaoke</div>
            <div style={{fontSize: 14, opacity: 0.7}}>Sing YouTube tracks · Score your take</div>
          </div>
        </div>

        {/* Fake home indicator */}
        <div style={{padding: 16, display: 'flex', justifyContent: 'center'}}>
          <div style={{width: 60, height: 6, borderRadius: 10, background: 'rgba(255,255,255,0.2)'}} />
        </div>
      </div>
    </AbsoluteFill>
  )
}

/* ---------- Scene 4: CTA + deadline ---------- */

const Cta: React.FC = () => {
  const frame = useCurrentFrame()
  const {fps} = useVideoConfig()
  const pop = spring({frame: frame - 10, fps, config: {damping: 100}})
  const deadlineOpacity = interpolate(frame, [0, 30, 90, 120], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  return (
    <SceneContainer>
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24}}>
        <BigText size={120} color="#FFF" mt={-40}>
          DEADLINE:<br />
          <span style={{color: AMBER}}>DEC 15, 2026</span>
        </BigText>

        <SubText size={36} color="#cbc0a3" mt={10}>
          Solo artists + bands · All genres welcome
        </SubText>

        <div
          style={{
            marginTop: 40,
            width: 700,
            padding: '36px 0',
            borderRadius: 24,
            background: AMBER,
            color: '#201400',
            fontFamily: BODY,
            fontWeight: 900,
            fontSize: 52,
            transform: `scale(${Math.max(pop, 0.001)})`,
            boxShadow: `0 0 ${60 + 40 * Math.sin(frame / 10)}px rgba(242,169,59,0.5)`,
            textAlign: 'center',
          }}
        >
          Download Missing Sound
        </div>

        <SubText size={28} color="#9ca3af" mt={30}>
          Scan QR · Link in bio
        </SubText>
      </div>
    </SceneContainer>
  )
}

/* ---------- Scene 5: Hashtags ---------- */

const Outro: React.FC = () => {
  const frame = useCurrentFrame()
  const {fps} = useVideoConfig()
  const opacity = interpolate(frame, [0, 30, 120, 150], [0, 1, 1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  })

  return (
    <AbsoluteFill style={{background: BG, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity}}>
      <div style={{textAlign: 'center'}}>
        <SubText size={40} color="#F2A93B" mt={0} ff={DISPLAY} fw={900}>
          #SALAMANGKA
        </SubText>
        <SubText size={34} color="#cbc0a3" mt={12}>
          #OPMPH #MUSIKAMISTIKO #MISSINGSOUND
        </SubText>
        <SubText size={24} color="#6b6250" mt={40}>
          Missing Sound × Salmangka Records
        </SubText>
      </div>
    </AbsoluteFill>
  )
}

/* ---------- main composition ---------- */

export const SalmangkaPromo: React.FC = () => {
  const totalFrames = SCENE * 5
  return (
    <AbsoluteFill style={{background: BG}}>
      <link
        href="https://fonts.googleapis.com/css2?family=Anton&family=Work+Sans:wght@400;600;700;800&family=Space+Mono:wght@400;700&display=swap"
        rel="stylesheet"
      />
      <Audio src={BG_MUSIC} volume={0.4} />
      <Sequence from={0} durationInFrames={SCENE} name="Intro">
        <Intro />
      </Sequence>
      <Sequence from={SCENE} durationInFrames={SCENE} name="Poster">
        <PosterScene />
      </Sequence>
      <Sequence from={SCENE * 2} durationInFrames={SCENE} name="App">
        <AppPreview />
      </Sequence>
      <Sequence from={SCENE * 3} durationInFrames={SCENE} name="Cta">
        <Cta />
      </Sequence>
      <Sequence from={SCENE * 4} durationInFrames={SCENE} name="Outro">
        <Outro />
      </Sequence>
    </AbsoluteFill>
  )
}

export const SalmangkaPromoComp = {
  id: 'SalmangkaPromo',
  component: SalmangkaPromo,
  durationInFrames: SCENE * 5,
  fps: FPS,
  width: 1080,
  height: 1920,
  defaultAudioCodec: 'aac',
  audioBitrate: 160,
}
