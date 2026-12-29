import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

// Positioned so at initial frame they frame the orb cleanly (C++ top-left, Java bottom-left,
// Python top-right, JS bottom-right) and glide smoothly along the 3D elliptical orbit.
const CUBES = [
  { label: 'C++', angle: 2.55, radiusX: 2.85, radiusY: 1.15, tiltY: 0.42, tiltX: 0.18 },
  { label: 'Python', angle: 0.58, radiusX: 2.88, radiusY: 1.15, tiltY: -0.42, tiltX: 0.14 },
  { label: 'Java', angle: 3.75, radiusX: 2.75, radiusY: 1.18, tiltY: 0.38, tiltX: -0.14 },
  { label: 'JS', angle: 5.65, radiusX: 2.82, radiusY: 1.15, tiltY: -0.38, tiltX: -0.16 },
]

function makeLabelTexture(text, isLight) {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, size, size)

  // Subtle frosted inner face with clean glass sheen
  const grad = ctx.createLinearGradient(0, 0, size, size)
  if (isLight) {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.78)')
    grad.addColorStop(1, 'rgba(188, 236, 235, 0.45)')
  } else {
    grad.addColorStop(0, 'rgba(185, 245, 248, 0.24)')
    grad.addColorStop(0.45, 'rgba(34, 70, 82, 0.32)')
    grad.addColorStop(1, 'rgba(12, 30, 38, 0.46)')
  }
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.roundRect(14, 14, size - 28, size - 28, 42)
  ctx.fill()

  // Crisp bright bevel edge
  ctx.strokeStyle = isLight ? 'rgba(0, 140, 134, 0.55)' : 'rgba(218, 255, 252, 0.72)'
  ctx.lineWidth = 4.5
  ctx.stroke()

  ctx.font = text.length > 4
    ? '700 54px Manrope Variable, system-ui, sans-serif'
    : '750 68px Manrope Variable, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = isLight ? 'rgba(0, 120, 120, 0.14)' : 'rgba(0, 245, 212, 0.45)'
  ctx.shadowBlur = 14
  ctx.fillStyle = isLight ? '#05262e' : '#f4ffff'
  ctx.fillText(text, size / 2, size / 2 + 3)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

const ORB_VERT = /* glsl */ `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  varying float vDisp;

  float ridge(vec3 p, float t) {
    float w1 = sin(p.x * 2.4 + t * 1.15) * cos(p.y * 2.2 - t * 0.85);
    float w2 = sin(p.z * 2.9 - t * 0.92 + p.y * 1.8) * cos(p.x * 2.1 + t * 0.68);
    float w3 = sin((p.x - p.y + p.z) * 3.4 + t * 0.75);
    return w1 * 0.085 + w2 * 0.062 + w3 * 0.032;
  }

  void main() {
    vLocalPos = position;
    vec3 nBase = normalize(normal);
    float d = ridge(position, uTime);
    vDisp = d;
    vec3 displaced = position * (1.0 + d);

    float eps = 0.035;
    vec3 refUp = abs(nBase.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 tx = normalize(cross(refUp, nBase));
    vec3 ty = normalize(cross(nBase, tx));
    vec3 px = normalize(position + tx * eps) * length(position);
    vec3 py = normalize(position + ty * eps) * length(position);
    vec3 dpx = px * (1.0 + ridge(px, uTime));
    vec3 dpy = py * (1.0 + ridge(py, uTime));
    vec3 nObj = normalize(cross(dpx - displaced, dpy - displaced));
    nObj = mix(nBase, nObj, 0.92);
    if (dot(nObj, nBase) < 0.0) nObj = nBase;

    vNormal = normalize(normalMatrix * nObj);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vViewPos = -mvPos.xyz;
    gl_Position = projectionMatrix * mvPos;
  }
`

const ORB_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uLight;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  varying float vDisp;

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPos);
    float NdV = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - NdV, 2.1);
    float sharpRim = pow(1.0 - NdV, 4.6);

    // Rich translucent crystal base + luminous internal bioluminescence
    vec3 crystalShadow = mix(vec3(0.02, 0.14, 0.19), vec3(0.14, 0.52, 0.58), uLight);
    vec3 aquaCore = vec3(0.18, 1.0, 0.92);
    vec3 skyTint = vec3(0.45, 0.88, 1.0);
    vec3 coralGlow = vec3(1.0, 0.52, 0.5);
    vec3 whiteSpec = vec3(0.96, 1.0, 1.0);

    // Crisp wave-fold contrast so every 3D liquid glass ripple pops
    float crest = smoothstep(-0.02, 0.12, vDisp);
    float valley = smoothstep(0.04, -0.11, vDisp);

    // Bright cyan inner heart + coral warm refraction on right/bottom side
    float centerGlow = pow(NdV, 1.45);
    float coralSide = smoothstep(-0.1, 0.88, vLocalPos.x * 0.72 - vLocalPos.y * 0.42 + sin(uTime * 0.7) * 0.18);

    vec3 col = mix(crystalShadow, aquaCore * 0.88, centerGlow * 0.82);
    col = mix(col, crystalShadow * 0.65, valley * 0.42);
    col += aquaCore * crest * 0.28;
    col += coralGlow * coralSide * (0.38 + 0.42 * fresnel);

    // Iridescent refraction sheen along the edges
    float iri = (1.0 - NdV) * 6.0 + vDisp * 14.0 + uTime * 0.3;
    vec3 prism = 0.5 + 0.5 * cos(iri + vec3(0.0, 2.1, 4.2));
    col = mix(col, mix(skyTint, coralGlow, prism.r), fresnel * 0.45);

    // Sharp curved white glass reflection bubble (upper-left) & multi-softbox glints
    vec3 L1 = normalize(vec3(-0.62, 0.74, 0.68));
    vec3 L2 = normalize(vec3(0.75, -0.3, 0.58));
    vec3 L3 = normalize(vec3(-0.28, 0.9, 0.42));
    float s1 = pow(max(dot(N, normalize(L1 + V)), 0.0), 38.0);
    float s2 = pow(max(dot(N, normalize(L2 + V)), 0.0), 42.0);
    float s3 = pow(max(dot(N, normalize(L3 + V)), 0.0), 120.0);

    // Broad liquid glass highlight patch on upper-left like a real studio softbox
    float softbox = smoothstep(0.68, 0.88, dot(N, normalize(vec3(-0.45, 0.55, 0.7))));

    col += whiteSpec * s1 * 0.72;
    col += coralGlow * s2 * 0.48;
    col += whiteSpec * s3 * 1.15;
    col += whiteSpec * softbox * 0.48;
    col += mix(aquaCore, whiteSpec, 0.65) * sharpRim * 1.15;

    // Gentle tone curve so highlights stay glossy white without turning muddy
    col = col / (col * 0.36 + vec3(0.84));

    float alpha = clamp(mix(0.62, 0.72, uLight) + fresnel * 0.32 + softbox * 0.25 + s3 * 0.3, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`

export default function LiquidOrb3D({ compact = false }) {
  const hostRef = useRef(null)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' })
    } catch {
      return
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.22
    renderer.setClearColor(0x000000, 0)
    host.innerHTML = ''
    host.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = envTex

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40)
    camera.position.set(0, 0.22, compact ? 8.1 : 7.65)

    // 3-Point studio lighting for the thick 3D extruded glass cubes
    const ambient = new THREE.AmbientLight(0xdffcf9, 0.85)
    scene.add(ambient)
    const keyLight = new THREE.PointLight(0x00f5d4, 28, 18, 1.2)
    keyLight.position.set(-2.8, 2.4, 4.2)
    scene.add(keyLight)
    const coralLight = new THREE.PointLight(0xff6b6b, 22, 16, 1.2)
    coralLight.position.set(2.9, -1.6, 3.2)
    scene.add(coralLight)
    const whiteSpec = new THREE.DirectionalLight(0xffffff, 3.1)
    whiteSpec.position.set(2.6, 4.4, 5.4)
    scene.add(whiteSpec)

    const root = new THREE.Group()
    scene.add(root)

    let currentTheme = document.documentElement.getAttribute('data-theme') || 'dark'

    // ==================== RADIANT BACKDROP BLOOM ====================
    const haloCanvas = document.createElement('canvas')
    haloCanvas.width = 256
    haloCanvas.height = 256
    const hctx = haloCanvas.getContext('2d')
    const hg = hctx.createRadialGradient(128, 128, 10, 128, 128, 124)
    hg.addColorStop(0, 'rgba(30, 255, 228, 0.56)')
    hg.addColorStop(0.42, 'rgba(255, 107, 107, 0.24)')
    hg.addColorStop(0.75, 'rgba(0, 180, 216, 0.08)')
    hg.addColorStop(1, 'rgba(0, 0, 0, 0)')
    hctx.fillStyle = hg
    hctx.fillRect(0, 0, 256, 256)
    const haloTex = new THREE.CanvasTexture(haloCanvas)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false }))
    halo.scale.set(5.2, 5.2, 1)
    halo.position.z = -0.7
    root.add(halo)

    // ==================== SCULPTED LIQUID GLASS ORB ====================
    const orbGeo = new THREE.IcosahedronGeometry(1.38, 64)
    const orbMat = new THREE.ShaderMaterial({
      vertexShader: ORB_VERT,
      fragmentShader: ORB_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 1.4 },
        uLight: { value: currentTheme === 'light' ? 1.0 : 0.0 },
      },
    })
    const orb = new THREE.Mesh(orbGeo, orbMat)
    root.add(orb)

    // ==================== ELLIPTICAL HAIRLINE ORBIT RING ====================
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x9dfef0, transparent: true, opacity: 0.42 })
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.012, 12, 160), ringMat)
    ring.rotation.x = Math.PI * 0.38
    ring.rotation.y = -0.18
    root.add(ring)

    // ==================== 4 REAL 3D EXTRUDED GLASS CUBES ====================
    const cubeGeo = new RoundedBoxGeometry(0.92, 0.92, 0.34, 6, 0.17)
    const labelGeo = new THREE.PlaneGeometry(0.8, 0.8)

    const cubeGroups = CUBES.map(item => {
      const group = new THREE.Group()
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: currentTheme === 'light' ? 0xdff8f6 : 0x70c7cf,
        metalness: 0.22,
        roughness: 0.09,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        iridescence: 0.85,
        envMapIntensity: 2.2,
        transparent: true,
        opacity: currentTheme === 'light' ? 0.82 : 0.52,
      })
      const body = new THREE.Mesh(cubeGeo, glassMat)
      group.add(body)

      const tex = makeLabelTexture(item.label, currentTheme === 'light')
      const labelMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
      const front = new THREE.Mesh(labelGeo, labelMat)
      front.position.z = 0.176
      group.add(front)

      const back = new THREE.Mesh(labelGeo, labelMat)
      back.position.z = -0.176
      back.rotation.y = Math.PI
      group.add(back)

      root.add(group)
      return { group, item, glassMat, labelMat, tex }
    })

    function syncTheme() {
      const next = document.documentElement.getAttribute('data-theme') || 'dark'
      if (next === currentTheme) return
      currentTheme = next
      const isLight = next === 'light'
      orbMat.uniforms.uLight.value = isLight ? 1.0 : 0.0
      ringMat.color.set(isLight ? 0x008b84 : 0x9dfef0)
      ringMat.opacity = isLight ? 0.42 : 0.42
      halo.material.opacity = isLight ? 0.5 : 1.0
      cubeGroups.forEach(c => {
        c.glassMat.color.set(isLight ? 0xdff8f6 : 0x70c7cf)
        c.glassMat.opacity = isLight ? 0.82 : 0.52
        c.tex.dispose()
        c.tex = makeLabelTexture(c.item.label, isLight)
        c.labelMat.map = c.tex
        c.labelMat.needsUpdate = true
      })
    }

    const themeObs = new MutationObserver(syncTheme)
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })

    function resize() {
      const w = Math.max(1, host.clientWidth)
      const h = Math.max(1, host.clientHeight)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(host)

    let mx = 0
    let my = 0
    let tx = 0
    let ty = 0
    const onMove = e => {
      tx = (e.clientX / window.innerWidth - 0.5) * 2
      ty = (e.clientY / window.innerHeight - 0.5) * 2
    }
    window.addEventListener('pointermove', onMove, { passive: true })

    let raf = 0
    let t = 1.4

    function frame() {
      mx += (tx - mx) * 0.07
      my += (ty - my) * 0.07

      orbMat.uniforms.uTime.value = t
      // Clearly visible liquid float & rotation
      orb.position.y = Math.sin(t * 1.1) * 0.09
      orb.rotation.y = t * 0.24 + mx * 0.42
      orb.rotation.x = Math.sin(t * 0.4) * 0.18 + my * 0.26

      root.rotation.y = mx * 0.26
      root.rotation.x = my * 0.16

      // Smoothly orbit the 4 isometric 3D glass cubes along the tilted elliptical ring
      cubeGroups.forEach(({ group, item }, idx) => {
        const a = item.angle + t * 0.28
        const x = Math.cos(a) * item.radiusX
        const z = Math.sin(a) * 1.15
        const y = Math.sin(a) * item.radiusY * 0.68 - Math.cos(a) * 0.36 + Math.sin(t * 1.3 + idx * 1.6) * 0.07
        group.position.set(x, y, z)
        // Isometric 3D angle so the thick extruded glass side edges always catch specular light
        group.rotation.y = item.tiltY + Math.cos(a) * 0.22 + mx * 0.22
        group.rotation.x = item.tiltX + Math.sin(t * 0.8 + idx) * 0.08 + my * 0.15
        group.rotation.z = Math.sin(t * 0.6 + idx) * 0.04
      })

      renderer.render(scene, camera)
      t += 0.016
      raf = requestAnimationFrame(frame)
    }

    frame()
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      themeObs.disconnect()
      window.removeEventListener('pointermove', onMove)
      orbGeo.dispose()
      orbMat.dispose()
      haloTex.dispose()
      halo.material.dispose()
      cubeGeo.dispose()
      labelGeo.dispose()
      ring.geometry.dispose()
      ringMat.dispose()
      envTex.dispose()
      pmrem.dispose()
      cubeGroups.forEach(c => {
        c.glassMat.dispose()
        c.labelMat.dispose()
        c.tex.dispose()
      })
      renderer.dispose()
    }
  }, [compact])

  return <div ref={hostRef} className={`orb-3d-host ${compact ? 'compact' : ''}`} aria-hidden="true" />
}
