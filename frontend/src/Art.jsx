import { useEffect, useRef } from 'react'
import { Moon, Sun } from 'lucide-react'
import LiquidOrb3D from './LiquidOrb3D'

/**
 * GPU-light 3D perspective wireframe wave mesh with bioluminescent particles.
 * Automatically adapts colors for Dark and Light themes and reacts gently to pointer parallax.
 */
export function BiolumeMesh({ className = '', intensity = 1, showWave = true }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    let raf = 0
    let w = 0
    let h = 0
    let dpr = Math.min(window.devicePixelRatio || 1, 2)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

    let mx = 0
    let my = 0
    let tx = 0
    let ty = 0

    const particles = Array.from({ length: 42 }, (_, i) => ({
      x: ((i * 73.13) % 100) / 100,
      y: ((i * 39.71) % 100) / 100,
      r: (i % 4 === 0 ? 2.1 : 1.1),
      s: 0.00018 + (i % 7) * 0.000045,
      p: i * 1.7,
      coral: i % 9 === 0,
    }))

    function resize() {
      const rect = canvas.getBoundingClientRect()
      w = Math.max(1, rect.width)
      h = Math.max(1, rect.height)
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    function onMove(e) {
      if (reduced.matches || e.pointerType !== 'mouse') return
      tx = (e.clientX / window.innerWidth - 0.5) * 2
      ty = (e.clientY / window.innerHeight - 0.5) * 2
    }

    let previous = 0
    let t = 0
    const rows = 15
    const cols = 38

    function draw(now) {
      const dt = Math.max(0, Math.min((now - previous) / 1000, .08))
      previous = now
      const ease = 1 - Math.exp(-2.5 * dt)
      mx += (tx - mx) * ease
      my += (ty - my) * ease
      t += dt * .84

      const light = document.documentElement.getAttribute('data-theme') === 'light'
      ctx.clearRect(0, 0, w, h)

      // Ambient biolume glows
      const g1 = ctx.createRadialGradient(w * (0.22 + mx * 0.03), h * (0.28 + my * 0.03), 10, w * 0.22, h * 0.28, w * 0.52)
      if (light) {
        g1.addColorStop(0, `rgba(0, 188, 176, ${0.14 * intensity})`)
        g1.addColorStop(1, 'rgba(0, 188, 176, 0)')
      } else {
        g1.addColorStop(0, `rgba(0, 245, 212, ${0.14 * intensity})`)
        g1.addColorStop(1, 'rgba(0, 245, 212, 0)')
      }
      ctx.fillStyle = g1
      ctx.fillRect(0, 0, w, h)

      const g2 = ctx.createRadialGradient(w * (0.82 - mx * 0.025), h * (0.68 - my * 0.025), 10, w * 0.82, h * 0.68, w * 0.45)
      if (light) {
        g2.addColorStop(0, `rgba(240, 84, 79, ${0.09 * intensity})`)
        g2.addColorStop(1, 'rgba(240, 84, 79, 0)')
      } else {
        g2.addColorStop(0, `rgba(255, 107, 107, ${0.09 * intensity})`)
        g2.addColorStop(1, 'rgba(255, 107, 107, 0)')
      }
      ctx.fillStyle = g2
      ctx.fillRect(0, 0, w, h)

      // Project 3D wireframe ribbon wave (used on Dashboard banner; skipped on Orb stages so the orbital ring stays clean)
      if (showWave) {
        const pts = []
        const baseLine = h * (0.68 + my * 0.02)
        for (let r = 0; r < rows; r++) {
          const rn = r / (rows - 1)
          const rowPts = []
          for (let c = 0; c < cols; c++) {
            const cn = c / (cols - 1)
            const x = (cn - 0.5) * w * 1.24 + w * 0.5 + mx * (rn - 0.3) * 28
            const wave1 = Math.sin(cn * 5.2 + t * 0.9 + rn * 2.1) * (24 + rn * 28)
            const wave2 = Math.cos(cn * 2.6 - t * 0.55 + rn * 3.4) * (16 + rn * 18)
            const ribbonTwist = Math.sin(cn * Math.PI * 2 + 0.5) * (rn - 0.5) * 90
            const y = baseLine + (rn - 0.5) * 150 + wave1 + wave2 + ribbonTwist
            rowPts.push({ x, y })
          }
          pts.push(rowPts)
        }

        for (let r = 0; r < rows; r++) {
          const rn = r / (rows - 1)
          const alpha = (0.08 + 0.24 * Math.sin(rn * Math.PI)) * intensity
          ctx.beginPath()
          for (let c = 0; c < cols; c++) {
            const p = pts[r][c]
            if (c === 0) ctx.moveTo(p.x, p.y)
            else ctx.lineTo(p.x, p.y)
          }
          ctx.strokeStyle = light
            ? `rgba(0, 148, 145, ${alpha * 0.95})`
            : `rgba(0, 245, 212, ${alpha})`
          ctx.lineWidth = r % 3 === 0 ? 1.15 : 0.75
          ctx.stroke()
        }

        for (let c = 0; c < cols; c += 2) {
          const cn = c / (cols - 1)
          const alpha = (0.05 + 0.14 * Math.sin(cn * Math.PI)) * intensity
          ctx.beginPath()
          for (let r = 0; r < rows; r++) {
            const p = pts[r][c]
            if (r === 0) ctx.moveTo(p.x, p.y)
            else ctx.lineTo(p.x, p.y)
          }
          ctx.strokeStyle = light
            ? `rgba(14, 116, 144, ${alpha * 0.8})`
            : `rgba(92, 225, 230, ${alpha})`
          ctx.lineWidth = 0.7
          ctx.stroke()
        }
      }

      // Bioluminescent floating dust
      for (const pt of particles) {
        const px = ((pt.x + t * pt.s * 60) % 1) * w
        const py = pt.y * h + Math.sin(t * 0.8 + pt.p) * 14
        const a = (0.2 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.4 + pt.p))) * intensity
        ctx.beginPath()
        ctx.arc(px, py, pt.r, 0, Math.PI * 2)
        if (pt.coral) {
          ctx.fillStyle = light ? `rgba(240, 84, 79, ${a * 0.65})` : `rgba(255, 107, 107, ${a})`
        } else {
          ctx.fillStyle = light ? `rgba(0, 158, 148, ${a * 0.65})` : `rgba(0, 245, 212, ${a})`
        }
        ctx.fill()
      }

      if (!reduced.matches) raf = requestAnimationFrame(draw)
    }

    function refresh() {
      cancelAnimationFrame(raf)
      if (document.hidden) return
      if (reduced.matches) mx = my = tx = ty = 0
      previous = performance.now()
      draw(previous)
    }

    const resizeObserver = new ResizeObserver(() => {
      resize()
      refresh()
    })
    resizeObserver.observe(canvas)
    const themeObserver = new MutationObserver(refresh)
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    window.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('visibilitychange', refresh)
    reduced.addEventListener('change', refresh)
    return () => {
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      themeObserver.disconnect()
      reduced.removeEventListener('change', refresh)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('pointermove', onMove)
    }
  }, [intensity, showWave])

  return <canvas ref={canvasRef} className={`biolume-canvas ${className}`} aria-hidden="true" />
}

/**
 * Legacy-compatible decorative export for banner accents.
 */
export function Waves({ tiles = false }) {
  return <BiolumeMesh className={tiles ? 'mesh-hero' : 'mesh-banner'} intensity={tiles ? 1.15 : 0.85} />
}

/**
 * Subtle mouse-tracking 3D perspective tilt wrapper with dynamic specular highlight.
 */
export function TiltCard({ children, className = '', strength = 5, as: Tag = 'div', ...props }) {
  const ref = useRef(null)

  function onMove(e) {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = el.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width
    const py = (e.clientY - rect.top) / rect.height
    const rx = (0.5 - py) * strength
    const ry = (px - 0.5) * strength
    el.style.setProperty('--rx', `${rx.toFixed(2)}deg`)
    el.style.setProperty('--ry', `${ry.toFixed(2)}deg`)
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`)
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`)
  }

  function onLeave() {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--rx', '0deg')
    el.style.setProperty('--ry', '0deg')
  }

  return (
    <Tag
      ref={ref}
      className={`tilt-surface ${className}`}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      {...props}
    >
      {children}
    </Tag>
  )
}

export function LiquidOrbScene({ compact = false }) {
  return <LiquidOrb3D compact={compact} />
}

export const Logo = ({ beta = false }) => (
  <div className="logo">
    <img src="/mark.svg" alt="" />
    <span>Viva<b>Prep</b></span>
    {beta && <em className="beta-tag">BETA</em>}
  </div>
)

export function ThemeToggle({ theme, onToggle }) {
  const isLight = theme === 'light'
  return (
    <button
      type="button"
      className="icon theme-toggle"
      onClick={onToggle}
      title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
      aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
    >
      {isLight ? <Moon /> : <Sun />}
    </button>
  )
}
