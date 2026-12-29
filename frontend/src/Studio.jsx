import { useEffect, useRef } from 'react'
import { CodeXml } from 'lucide-react'
import './studio.css'

const languages = ['Python', 'C++', 'Java', 'JS']

// Project circular tracks tilted around two axes. Draw each half separately
// so traveling lights pass behind the examiner and back into the foreground.
function animate(stage) {
  const canvases = [...stage.querySelectorAll('canvas')]
  const contexts = canvases.map(canvas => canvas.getContext('2d'))
  if (contexts.some(ctx => !ctx)) return
  const tags = stage.querySelectorAll('.satellite')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const size = 600
  const tau = Math.PI * 2
  const colors = ['#44fcff', '#ffb375', '#ec94ff', '#739dff']
  let raf, previous, elapsed = 0, visible = true, x = 0, y = 0, dx = 0, dy = 0

  function render(t) {
    x += (dx - x) * .09
    y += (dy - y) * .09
    stage.style.setProperty('--pan', x * 8 + 'px')
    for (const ctx of contexts) ctx.clearRect(0, 0, size, size)
    function light(ctx, px, py, color, r) {
      ctx.fillStyle = '#fff'
      ctx.shadowColor = color
      ctx.shadowBlur = 12
      ctx.beginPath()
      ctx.arc(px, py, r, 0, tau)
      ctx.fill()
      ctx.fill()
      ctx.shadowBlur = 0
    }
    for (let i = 0; i < 2; i++) {
      const radius = i ? 222 : 257
      const tilt = (i ? -.36 : -.29) + .045 * Math.sin(t * .27 + i) + x * .035
      const pitch = (i ? .34 : .21) + y * .05
      function project(angle) {
        const u = Math.cos(angle) * radius
        const v = Math.sin(angle) * radius * Math.sin(pitch)
        const z = Math.sin(angle) * radius * Math.cos(pitch)
        const scale = 1200 / (1200 - z)
        return [300 + (u * Math.cos(tilt) - v * Math.sin(tilt)) * scale + x * z / 14,
          (i ? 394 : 254) + (u * Math.sin(tilt) + v * Math.cos(tilt)) * scale, scale]
      }
      contexts.forEach((ctx, side) => {
        const gradient = ctx.createLinearGradient(50, 0, 550, 0)
        gradient.addColorStop(0, colors[i + 1])
        gradient.addColorStop(.45, colors[3])
        gradient.addColorStop(.75, colors[0])
        gradient.addColorStop(1, colors[i ? 2 : 1])
        ctx.globalAlpha = side ? .98 : .64
        ctx.strokeStyle = gradient
        ctx.lineWidth = side ? 1.8 : 1.25
        ctx.beginPath()
        for (let n = 0; n <= 90; n++) {
          const [px, py] = project((n / 90 + 1 - side) * Math.PI)
          ctx.lineTo(px, py)
        }
        ctx.stroke()
        ctx.globalAlpha = 1
      })
      for (let n = 0; n < 5; n++) {
        const angle = t * (i ? -.32 : .24) + n * tau / 5 + i
        const [px, py, scale] = project(angle)
        light(contexts[Number(scale >= 1)], px, py, colors[n % 4], scale * (n % 2 ? 2.6 : 4.1))
      }
      // Keep labels near the ends of each track, clear of the face and copy.
      for (let j = 0; j < 2; j++) {
        const index = i * 2 + j
        const spread = index === 1 ? .2 : .32
        const angle = j * Math.PI + spread * Math.sin(.35 * t + index * 2) - (index === 1 ? .78 : 0)
        const [px, py, scale] = project(angle)
        const tag = tags[index]
        tag.style.left = (px / 6) + '%'
        tag.style.top = (py / 6) + '%'
        tag.style.transform = 'translate(-50%,-50%) scale(' + scale + ') rotate(' + (j ? 5 : -6) + 'deg)'
      }
    }
    // A rotating point sphere follows the glass core beneath the shoulders.
    for (let k = 0; k < 160; k++) {
      const h = 2 * (k + .5) / 160 - 1
      const a = 2.39996 * k + t * .34
      const r = 91 * Math.sqrt(1 - h * h)
      const z = Math.sin(a) * r
      const ctx = contexts[Number(z > 0)]
      ctx.fillStyle = z > 0 ? '#e0ffffaa' : '#98aeff70'
      const px = 300 + Math.cos(a) * r + x * 8
      const py = 460 + 91 * h
      if (k % 23 === 0) light(ctx, px, py, colors[k % 4], 1.8)
      else ctx.fillRect(px, py, 1.5, 1.5)
    }
  }
  function frame(now) {
    if (now - previous >= 30) {
      elapsed += Math.min(now - previous, 80) / 1000
      previous = now
      render(elapsed)
    }
    raf = requestAnimationFrame(frame)
  }
  function refresh() {
    cancelAnimationFrame(raf)
    if (!visible || document.hidden) return
    previous = performance.now()
    if (reduced.matches) x = y = dx = dy = 0
    render(elapsed)
    if (!reduced.matches) raf = requestAnimationFrame(frame)
  }
  function move(e) {
    if (e.pointerType !== 'mouse' || reduced.matches) return
    dx = 2 * e.clientX / innerWidth - 1
    dy = 2 * e.clientY / innerHeight - 1
  }
  const resize = new ResizeObserver(() => {
    const pixels = Math.min(1400, Math.round(stage.clientWidth * devicePixelRatio))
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
  return () => {
    cancelAnimationFrame(raf)
    observer.disconnect()
    resize.disconnect()
    document.removeEventListener('visibilitychange', refresh)
    reduced.removeEventListener('change', refresh)
    window.removeEventListener('pointermove', move)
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
