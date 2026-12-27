import { Braces, CodeXml, Terminal } from 'lucide-react'

// The same contour illustration also fits the dashboard banner.
export function Waves({ tiles = false }) {
  const curves = []
  for (let i = 0; i < 61; i++) {
    const t = i / 60
    const d = [
      'M -40', 140 + t * 148,
      'C 150', 130 - t * 220, '170', 510 - t * 100, '420', 238 + t * 45,
      'S 670', -50 + 450 * t, '880', 175 + t * 44,
    ].join(' ')
    curves.push(<path key={i} d={d} opacity={0.25 + 0.65 * Math.pow(Math.cos(t * 5.8), 6)} />)
  }
  return <div className="art" aria-hidden="true">
    <svg viewBox="0 0 800 480" preserveAspectRatio="none">
      <defs>
        <linearGradient id="aurora">
          <stop stopColor="#5784ff" /><stop offset=".26" stopColor="#946bff" />
          <stop offset=".49" stopColor="#bf63ff" /><stop offset=".69" stopColor="#7164ff" />
          <stop offset="1" stopColor="#39f5f2" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#aurora)" strokeWidth="1.1">{curves}</g>
      {Array.from({ length: 130 }, (_, i) =>
        <circle key={i} cx={(i * 151.72) % 800} cy={240 + 212 * Math.sin(i * 62.735)}
          r={i % 11 === 0 ? 2.3 : 1.1} fill={i % 3 ? '#bcb4ff' : '#70f9ff'} opacity={(i % 7 + 1) / 9} />)}
    </svg>
    {tiles && <><i><Braces /></i><i><CodeXml /></i><i><Terminal /></i></>}
  </div>
}

export const Logo = () => <div className="logo"><img src="/mark.svg" alt="" />VivaPrep</div>
