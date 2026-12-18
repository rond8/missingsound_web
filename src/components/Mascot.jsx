import idle from '../assets/mascot/idle.png'
import celebrate from '../assets/mascot/celebrate.png'
import welcome from '../assets/mascot/welcome.png'
import singing from '../assets/mascot/singing.png'

const POSES = { idle, celebrate, welcome, singing }

/** Mango — the Missing Sound mascot. pose: idle | celebrate | welcome | singing */
export default function Mascot({ pose = 'idle', size = 120, float = true, className = '', style }) {
  return (
    <img
      src={POSES[pose] || idle}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`mascot mascot--${pose}${float ? ' is-floating' : ''} ${className}`}
      style={{ height: size, width: 'auto', ...style }}
    />
  )
}
