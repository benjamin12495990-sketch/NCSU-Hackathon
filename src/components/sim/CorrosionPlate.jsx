import { useEffect, useRef, useState } from 'react'
import { useTheme } from '../../lib/theme.js'
import { THICKNESS, YEARS, mm, plateLoss } from '../../lib/corrosionPlate.js'
import './CorrosionPlate.css'

// The corrosion page's 3D view: a plate of the chosen thickness, to scale, after the chosen number of years in this exposure. The solid
// part is the metal left at the cautious upper estimate; the coloured part on top of it is the metal left at the predicted rate but not
// at the cautious estimate (at risk); the outline is the original plate. Rate x years under uniform corrosion of one face at a constant
// rate, which the caption says. three.js is fetched when the view first mounts. Colours come from CorrosionPlate.css.

const W = 40 // plate width, mm
const D = 28 // plate depth, mm
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function createStage(THREE, OrbitControls, mount) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  mount.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 1, 1000)
  camera.position.set(52, 34, 62)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a93a6, 1.6))
  const sun = new THREE.DirectionalLight(0xffffff, 2)
  sun.position.set(30, 60, 40)
  scene.add(sun)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableZoom = false
  controls.enablePan = false
  controls.enableDamping = true
  controls.autoRotate = !reducedMotion()
  controls.autoRotateSpeed = 0.8
  const group = new THREE.Group()
  scene.add(group)
  const mats = {
    metal: new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.55 }),
    risk: new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1, transparent: true, opacity: 0.85 }),
    line: new THREE.LineBasicMaterial(),
  }
  let disposed = false
  const resize = () => {
    const w = mount.clientWidth || 1, h = mount.clientHeight || 1
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const watcher = new ResizeObserver(resize)
  watcher.observe(mount)
  resize()
  let frame = 0
  const loop = () => { if (disposed) return; controls.update(); renderer.render(scene, camera); frame = requestAnimationFrame(loop) }
  loop()
  const clear = () => {
    for (const child of [...group.children]) { group.remove(child); child.geometry?.dispose() }
  }
  return {
    setColors({ metal, risk, line }) { mats.metal.color.set(metal); mats.risk.color.set(risk); mats.line.color.set(line) },
    // Heights in mm: left (metal left at the cautious estimate), mid (metal left at the prediction), top (the original thickness).
    setPlate({ low, mid, top }) {
      clear()
      const box = (y0, y1, mat) => {
        if (y1 - y0 <= 1e-6) return
        const m = new THREE.Mesh(new THREE.BoxGeometry(W, y1 - y0, D), mat)
        m.position.y = (y0 + y1) / 2 - top / 2
        group.add(m)
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), mats.line)
        e.position.copy(m.position)
        group.add(e)
      }
      box(0, low, mats.metal)
      box(low, mid, mats.risk)
      const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, top, D)), mats.line)
      group.add(outline)
      controls.target.set(0, 0, 0)
    },
    dispose() {
      disposed = true
      cancelAnimationFrame(frame)
      watcher.disconnect()
      clear()
      Object.values(mats).forEach((m) => m.dispose())
      controls.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
}

export default function CorrosionPlate({ predLog, hw, name, extrapolated = false }) {
  const [thickness, setThickness] = useState(THICKNESS.start)
  const [years, setYears] = useState(YEARS.start)
  const [status, setStatus] = useState('loading')
  const rootRef = useRef(null)
  const mountRef = useRef(null)
  const stageRef = useRef(null)
  const theme = useTheme()
  const r = plateLoss(predLog, hw, years, thickness)

  useEffect(() => {
    let gone = false
    let stage = null
    ;(async () => {
      let THREE, OrbitControls
      try {
        [THREE, { OrbitControls }] = await Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js')])
      } catch { if (!gone) setStatus('failed'); return }
      if (gone) return
      try { stage = createStage(THREE, OrbitControls, mountRef.current) } catch { setStatus('nowebgl'); return }
      stageRef.current = stage
      setStatus('ready')
    })()
    return () => { gone = true; stageRef.current = null; stage?.dispose() }
  }, [])
  useEffect(() => {
    if (status !== 'ready' || !rootRef.current) return
    const css = getComputedStyle(rootRef.current)
    stageRef.current?.setColors({ metal: css.getPropertyValue('--cp-metal').trim(), risk: css.getPropertyValue('--cp-risk').trim(), line: css.getPropertyValue('--muted').trim() })
  }, [status, theme])
  useEffect(() => {
    if (status === 'ready') stageRef.current?.setPlate({ low: r.leftHi, mid: r.left, top: thickness })
  }, [status, r.leftHi, r.left, thickness])

  const num = (set, lim) => (e) => {
    const v = Number(e.target.value)
    if (Number.isFinite(v)) set(Math.min(lim.max, Math.max(lim.min, v)))
  }
  const label = `3D plate of ${name}, ${thickness} mm thick, after ${years} years: ${r.through ? 'eaten through' : `${mm(r.left)} mm left`} at the predicted rate, ` +
    `${r.throughHi ? 'eaten through' : `${mm(r.leftHi)} mm left`} at the cautious upper estimate.`
  return (
    <div className="cp" ref={rootRef}>
      <h3>A plate of it after {years} {years === 1 ? 'year' : 'years'}</h3>
      <div className="cp-inputs">
        <label>Thickness, mm <input type="number" min={THICKNESS.min} max={THICKNESS.max} step="0.5" value={thickness} onChange={num(setThickness, THICKNESS)} /></label>
        <label>Service life, years <input type="number" min={YEARS.min} max={YEARS.max} step="1" value={years} onChange={num(setYears, YEARS)} /></label>
      </div>
      <div className="canvas cp-canvas" role="img" aria-label={label}>
        <div className="cp-mount" ref={mountRef} />
        {status === 'loading' && <p className="note cp-msg">Loading the 3D view…</p>}
        {status === 'nowebgl' && <p className="note cp-msg">The 3D view needs WebGL, which this browser has turned off. The numbers are below.</p>}
        {status === 'failed' && <p className="note cp-msg">The 3D code did not load. Reload the page to try again; the numbers are below.</p>}
      </div>
      <ul className="legend cp-legend">
        <li><span className="dot cp-metal" />metal left at the cautious upper estimate: {r.throughHi ? 'none' : `${mm(r.leftHi)} mm`}</li>
        <li><span className="dot cp-risk" />also left at the predicted rate: {r.through ? 'none' : `${mm(r.left - r.leftHi)} mm more`}</li>
        <li><span className="dot cp-line" />outline: the plate as installed, {thickness} mm</li>
      </ul>
      <p className="fine">
        At the predicted {mm(r.rate)} mm/yr, {r.through ? <b>eaten through after about {mm(r.yearsThrough)} years</b> : <>{mm(r.loss)} mm of {thickness} mm is lost in {years} years</>};
        at the cautious upper estimate, {mm(r.rateHi)} mm/yr, {r.throughHi ? <b>eaten through after about {mm(r.yearsThroughHi)} years</b> : <>{mm(r.lossHi)} mm</>}.
        {extrapolated && ' These rates are extrapolated beyond the measured conditions, so even the cautious one is not cautious here.'}
        {' '}Drawn to scale: rate × years, with uniform corrosion of the top face at a constant rate. Real rates change over time (a surface
        film can slow them), and pitting or crevice corrosion is local and can perforate a plate far sooner than this.
      </p>
    </div>
  )
}
