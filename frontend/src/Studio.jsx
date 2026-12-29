import { useEffect, useRef } from 'react'
import { CodeXml } from 'lucide-react'
import './studio.css'

const languages = ['Python', 'C++', 'Java', 'JS']

const size = 600
const tau = Math.PI * 2
const colors = ['#55fff1', '#ffbd89', '#ec9cff', '#86aaff']

// Two canvases let a light travel behind the examiner and emerge in front.
function animate(stage) {
  const canvases = [...stage.querySelectorAll('canvas')]
  const contexts = canvases.map(canvas => canvas.getContext('2d'))
  if (contexts.some(ctx => !ctx)) return
  const [back, front] = contexts
  const tags = stage.querySelectorAll('.satellite')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let raf, previous, elapsed = 0, visible = true, unit = 1
  let x = 0, y = 0, dx = 0, dy = 0

  // Reuse soft light sprites instead of blurring every point on each frame.
  const lights = colors.map(color => {
    const sprite = document.createElement('canvas')
    sprite.width = sprite.height = 64
    const ctx = sprite.getContext('2d')
    const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    glow.addColorStop(0, '#fff')
    glow.addColorStop(.16, '#fff')
    glow.addColorStop(.25, color)
    glow.addColorStop(.47, color + '55')
    glow.addColorStop(1, color + '00')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 64, 64)
    return sprite
  })

  function light(ctx, px, py, tint, radius) {
    ctx.drawImage(lights[tint], px - radius, py - radius, radius * 2, radius * 2)
  }

  function platform(t, lift) {
    const radius = 186 + 12 * lift
    back.save()
    back.translate(300, 562)
    back.scale(1, .125)
    const glow = back.createRadialGradient(0, 0, 0, 0, 0, radius)
    glow.addColorStop(0, '#afffff')
    glow.addColorStop(.34, '#28e9ea99')
    glow.addColorStop(.76, '#518dff33')
    glow.addColorStop(1, '#518dff00')
    back.globalAlpha = .76 - .28 * lift
    back.fillStyle = glow
    back.fillRect(-radius, -radius, 2 * radius, 2 * radius)
    back.restore()
    for (let i = 0; i < 2; i++) {
      const r = i ? 218 : 151
      const a = (i ? -.44 : .63) * t + i * Math.PI
      back.beginPath()
      back.ellipse(300, 562, r, r * .123, 0, 0, tau)
      back.lineWidth = 1.4
      back.strokeStyle = i ? '#80dcff55' : '#90fff888'
      back.stroke()
      back.beginPath()
      back.ellipse(300, 562, r, r * .123, 0, a - .46, a + .46)
      back.strokeStyle = i ? '#9cbfff' : '#afffff'
      back.lineWidth = 2.4
      back.stroke()
      light(back, 300 + Math.cos(a) * r, 562 + Math.sin(a) * r * .123, i ? 3 : 0, 12)
    }
  }

  function orbit(i, t, cx, cy) {
    const radius = i ? 232 : 249
    const tilt = (i ? -.23 : -.29) + .055 * Math.sin(t * .52 + i) + x * .045
    const pitch = (i ? .32 : .24) + y * .055
    const cos = Math.cos(tilt), sin = Math.sin(tilt)
    function project(angle) {
      const u = Math.cos(angle) * radius
      const v = Math.sin(angle) * radius * Math.sin(pitch)
      const z = Math.sin(angle) * radius * Math.cos(pitch)
      const scale = 1200 / (1200 - z)
      return [cx + (u * cos - v * sin) * scale + x * z / 16,
        cy + (u * sin + v * cos) * scale, scale]
    }

    contexts.forEach((ctx, side) => {
      const gradient = ctx.createLinearGradient(40, 0, 560, 0)
      gradient.addColorStop(0, colors[i ? 3 : 1])
      gradient.addColorStop(.5, colors[3])
      gradient.addColorStop(1, colors[i ? 2 : 0])
      ctx.globalAlpha = side ? .72 : .38
      ctx.strokeStyle = gradient
      ctx.lineWidth = side ? 1.7 : 1.3
      ctx.beginPath()
      for (let n = 0; n <= 72; n++) {
        const [px, py] = project((n / 72 + 1 - side) * Math.PI)
        ctx.lineTo(px, py)
      }
      ctx.stroke()
      ctx.globalAlpha = 1
    })

    // Short fading wakes track the same ellipse as the leading lights.
    const speed = i ? -.51 : .59
    for (let n = 0; n < 3; n++) {
      const angle = t * speed + n * tau / 3 + i + .48
      const tint = (i + n * 2) % 4
      const [px, py, scale] = project(angle)
      let lastX = px, lastY = py
      for (let k = 1; k <= 14; k++) {
        const [sx, sy, depth] = project(angle - speed * k * .065)
        const ctx = depth > 1 ? front : back
        ctx.strokeStyle = colors[tint]
        ctx.globalAlpha = (1 - k / 15) ** 2
        ctx.lineWidth = 3.8 * depth
        ctx.beginPath()
        ctx.moveTo(lastX, lastY)
        ctx.lineTo(sx, sy)
        ctx.stroke()
        ctx.globalAlpha = 1
        lastX = sx
        lastY = sy
      }
      light(scale > 1 ? front : back, px, py, tint, scale * 18)
    }

    // Limit the arc of each badge so the center stays clear and labels stay readable.
    for (let j = 0; j < 2; j++) {
      const index = i * 2 + j
      const phase = t * .83 + index * 1.65
      const [px, py, scale] = project(j * Math.PI + .34 * Math.sin(phase))
      const angle = (j ? 4 : -4) + Math.cos(phase) * 2
      tags[index].style.transform = 'translate3d(' + (px - 300) * unit + 'px,' +
        (py - 300) * unit + 'px,0) translate(-50%,-50%) rotate(' + angle + 'deg) scale(' + scale + ')'
    }
  }

  function render(t) {
    const lift = .5 + .5 * Math.sin(t * tau / 5.6)
    const pan = x * 13 + Math.sin(t * .72) * 5
    const rise = y * 6 - 32 * lift
    stage.style.setProperty('--pan', pan * unit + 'px')
    stage.style.setProperty('--rise', rise * unit + 'px')
    for (const ctx of contexts) ctx.clearRect(0, 0, size, size)
    platform(t, lift)
    // Dust rises from the projection base, fading at both ends of its path.
    for (let k = 0; k < 46; k++) {
      const age = (k * .618 + t * (.075 + k % 4 * .016)) % 1
      const a = k * 2.4 + age * 1.7
      const px = 300 + Math.cos(a) * (110 + k % 5 * 19 + 53 * age) + pan * age
      const py = 560 - 519 * age + Math.sin(a) * 14
      back.globalAlpha = Math.sin(age * Math.PI) * .8
      light(back, px, py, k % 4, 5 + k % 5)
    }
    back.globalAlpha = 1
    orbit(0, t, 300 + pan * .6, 210 + rise * .48)
    orbit(1, t, 300 + pan * .8, 381 + rise * .68)
  }

  function frame(now) {
    const dt = Math.min((now - previous) / 1000, .08)
    if (dt >= .015) {
      previous = now
      elapsed += dt
      const ease = 1 - Math.exp(-5 * dt)
      x += (dx - x) * ease
      y += (dy - y) * ease
      render(elapsed)
    }
    raf = requestAnimationFrame(frame)
  }

  function refresh() {
    cancelAnimationFrame(raf)
    if (!visible || document.hidden) return
    previous = performance.now()
    if (reduced.matches) x = y = dx = dy = 0
    render(reduced.matches ? 0 : elapsed)
    if (!reduced.matches) raf = requestAnimationFrame(frame)
  }

  function move(e) {
    if (e.pointerType !== 'mouse' || reduced.matches || !visible) return
    dx = 2 * e.clientX / innerWidth - 1
    dy = 2 * e.clientY / innerHeight - 1
  }

  function center() {
    dx = dy = 0
  }

  const resize = new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width
    unit = width / size
    const pixels = Math.min(1400, Math.round(width * devicePixelRatio))
    canvases.forEach((canvas, i) => {
      canvas.width = canvas.height = pixels
      contexts[i].scale(pixels / size, pixels / size)
    })
    refresh()
  })
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh() })
  resize.observe(stage)
  observer.observe(stage)
  document.addEventListener('visibilitychange', refresh)
  reduced.addEventListener('change', refresh)
  window.addEventListener('pointermove', move)
  document.documentElement.addEventListener('pointerleave', center)
  return () => {
    cancelAnimationFrame(raf)
    observer.disconnect()
    resize.disconnect()
    document.removeEventListener('visibilitychange', refresh)
    reduced.removeEventListener('change', refresh)
    window.removeEventListener('pointermove', move)
    document.documentElement.removeEventListener('pointerleave', center)
  }
}

export function Studio({ compact = false }) {
  const stage = useRef(null)
  useEffect(() => animate(stage.current), [])
  return <div className={compact ? "studio compact" : "studio"}>
    <div className="scene" ref={stage} aria-hidden="true">
      {/* Remove the black matte even inside a translucent stacking context. */}
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <filter id="examiner-alpha" colorInterpolationFilters="sRGB">
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  2 2 2 0 0" />
        </filter>
      </svg>
      <div className="facets" />
      <canvas />
      <img src="/examiner.webp" alt="" fetchPriority="high" />
      <canvas />
      {languages.map(lang => <span key={lang} className="satellite"><CodeXml />{lang}</span>)}
    </div>
  </div>
}
