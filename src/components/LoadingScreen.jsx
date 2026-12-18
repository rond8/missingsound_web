import Mascot from './Mascot.jsx'

export default function LoadingScreen() {
  return (
    <div className="loading-screen">
      <div className="loading-content">
        <Mascot pose="singing" size={150} />
        <h1 className="loading-title">MISSING <span>SOUND</span></h1>
        <div className="loading-bar">
          <div className="loading-bar-inner"></div>
        </div>
        <p className="loading-text">Tuning the instruments...</p>
      </div>
    </div>
  )
}
