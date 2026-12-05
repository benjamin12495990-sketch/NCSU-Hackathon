import { useEffect, useMemo, useRef, useState } from 'react'
import { useTheme } from '../lib/theme.js'
import { COLOURED, moleculeModel } from '../lib/moleculeModel.js'
import './sim/CrystalViewer.css'
import './MoleculeViewer.css'

// One molecule in 3D, ball and stick: atoms as spheres coloured by element (legend below), bonds as sticks (two for a double bond,
// three for a triple, a full and a thinner inner one for an aromatic bond), drag to rotate. It follows CrystalViewer.jsx: three.js
// is fetched only when the viewer first mounts, so it stays out of the page's main bundle; the stage is built once and reused when
// the molecule changes; it draws only while on screen and when something moved; reduced motion keeps it still; everything is freed
// on unmount. No colour is written in this file: the element colours, the sticks and the light from below are CSS variables of
// MoleculeViewer.css, read again when the theme changes. Positions come from the caller's data as they are (angstrom); the sizes
// of the spheres and sticks are chosen for legibility (src/lib/moleculeModel.js), and the legend says so.

const FOV = 32
const VIEW = [0, 0.3, 1] // the camera starts in front, a little above: x, the segment's longest axis, runs across the canvas
const ZOOM_MIN = 0.4
const ZOOM_MAX = 1.8
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// The colours the stage needs, read from the CSS variables in force on the viewer's own element (so a theme can change any of them).
function readColors(el) {
  const css = getComputedStyle(el)
  const get = (name) => css.getPropertyValue(name).trim()
  const other = get('--mv-el-other') || get('--muted')
  const elements = Object.fromEntries(COLOURED.map((e) => [e, get(`--mv-el-${e}`) || other]))
  return { elements, other, stick: get('--mv-stick') || get('--muted'), ground: get('--mv-ground') }
}

// Builds the WebGL stage inside `mount`. Throws when the browser has no WebGL.
function createStage(THREE, OrbitControls, mount, { still, onGrab }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  mount.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1000)
  camera.position.set(...VIEW)
  scene.add(camera)
  // Both lights are three.js's default white; the tint of the light from below comes from the CSS (setColors).
  const sky = new THREE.HemisphereLight()
  sky.intensity = 1.5
  scene.add(sky)
  const lamp = new THREE.DirectionalLight() // rides with the camera, so the lit side always faces the visitor
  lamp.intensity = 2
  lamp.position.set(-2, 4, 5)
  camera.add(lamp)

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableZoom = false // the wheel keeps scrolling the page; the + and − buttons zoom
  controls.enablePan = false
  controls.enableDamping = true
  controls.autoRotate = !still
  controls.autoRotateSpeed = 0.9
  // OrbitControls turns touch scrolling off on its canvas; give vertical swipes back to the page (a sideways drag still rotates).
  renderer.domElement.style.touchAction = 'pan-y'
  controls.addEventListener('start', onGrab)

  const sphere = new THREE.SphereGeometry(1, 24, 16)
  const rod = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true) // open ends: the spheres cover them
  const stickMaterial = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0 })
  const matrix = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const at = new THREE.Vector3()
  const size = new THREE.Vector3()
  const dir = new THREE.Vector3()
  const yAxis = new THREE.Vector3(0, 1, 0)
  const orbit = new THREE.Spherical()
  const noTurn = new THREE.Quaternion()

  let group = null
  let palette = { elements: {}, other: '' }
  let balls = []
  let sticks = null
  let reach = { around: 1, up: 1 }
  let zoom = 1
  let dirty = true
  let frame = 0
  let onScreen = true

  const paint = (mesh) => {
    const value = palette.elements[mesh.userData.el] ?? palette.other
    if (value) mesh.material.color.set(value)
  }

  // Camera distance at which the whole molecule stays on the canvas while it turns about the vertical axis: across, a circle of
  // radius reach.around; up and down, reach.up, plus the near side of that circle seen from a little above.
  const fitDistance = () => {
    const v = (FOV * Math.PI) / 180
    const h = 2 * Math.atan(Math.tan(v / 2) * camera.aspect)
    const tilt = Math.atan2(VIEW[1], Math.hypot(VIEW[0], VIEW[2]))
    const across = reach.around / Math.sin(h / 2)
    const tall = reach.around + (reach.up + reach.around * Math.sin(tilt)) / Math.tan(v / 2)
    return Math.max(across, tall) * 1.05
  }
  const frameCamera = () => {
    const d = fitDistance()
    camera.near = d / 50
    camera.far = d * 20
    camera.position.sub(controls.target).setLength(d * zoom).add(controls.target)
    camera.updateProjectionMatrix()
    dirty = true
  }

  const clear = () => {
    if (!group) return
    scene.remove(group)
    for (const mesh of balls) {
      mesh.material.dispose()
      mesh.dispose()
    }
    sticks?.dispose()
    group = null
    balls = []
    sticks = null
  }

  const tick = () => {
    frame = requestAnimationFrame(tick)
    const moved = controls.update()
    if (moved || dirty) {
      renderer.render(scene, camera)
      dirty = false
    }
  }
  const run = () => {
    if (!frame && onScreen) frame = requestAnimationFrame(tick)
  }
  const pause = () => {
    cancelAnimationFrame(frame)
    frame = 0
  }

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = mount
    if (!w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    frameCamera()
    renderer.render(scene, camera) // resizing clears the canvas, so draw at once instead of flashing empty for a frame
    dirty = false
  }
  const resizeWatch = new ResizeObserver(resize)
  resizeWatch.observe(mount)
  resize()
  // Nothing is drawn while the stage is scrolled off the screen.
  const screenWatch = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
    onScreen = entries.some((e) => e.isIntersecting)
    if (onScreen) { dirty = true; run() } else pause()
  })
  screenWatch?.observe(mount)
  run()

  return {
    // Shows another molecule (or nothing, for null): the old spheres and sticks are freed first.
    setModel(model) {
      clear()
      if (model) {
        reach = model.reach
        group = new THREE.Group()
        for (const e of model.elements) {
          const mesh = new THREE.InstancedMesh(sphere, new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.05 }), e.positions.length)
          size.setScalar(e.radius)
          e.positions.forEach((p, i) => {
            matrix.compose(at.set(p[0], p[1], p[2]), noTurn, size)
            mesh.setMatrixAt(i, matrix)
          })
          mesh.userData.el = e.el
          paint(mesh)
          mesh.frustumCulled = false
          balls.push(mesh)
          group.add(mesh)
        }
        sticks = new THREE.InstancedMesh(rod, stickMaterial, Math.max(1, model.sticks.length))
        sticks.count = model.sticks.length
        model.sticks.forEach((s, i) => {
          dir.set(s.to[0] - s.from[0], s.to[1] - s.from[1], s.to[2] - s.from[2])
          const length = dir.length()
          turn.setFromUnitVectors(yAxis, dir.normalize())
          at.set((s.from[0] + s.to[0]) / 2, (s.from[1] + s.to[1]) / 2, (s.from[2] + s.to[2]) / 2)
          matrix.compose(at, turn, size.set(s.radius, length, s.radius))
          sticks.setMatrixAt(i, matrix)
        })
        sticks.frustumCulled = false
        group.add(sticks)
        scene.add(group)
        zoom = 1
        frameCamera()
      }
      dirty = true
    },
    // The colours of the page as they are now: the element colours, the sticks and the light from below.
    setColors({ elements, other, stick, ground }) {
      palette = { elements, other }
      if (stick) stickMaterial.color.set(stick)
      if (ground) sky.groundColor.set(ground)
      balls.forEach(paint)
      dirty = true
    },
    setTurning(on) {
      controls.autoRotate = on
    },
    // Arrow keys: move the camera around the molecule by these angles (radians).
    nudge(dTheta, dPhi) {
      orbit.setFromVector3(at.copy(camera.position).sub(controls.target))
      orbit.theta += dTheta
      orbit.phi = Math.min(Math.PI - 0.05, Math.max(0.05, orbit.phi + dPhi))
      camera.position.setFromSpherical(orbit).add(controls.target)
      camera.lookAt(controls.target)
      dirty = true
    },
    zoomBy(factor) {
      zoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom * factor))
      frameCamera()
    },
    reset() {
      zoom = 1
      controls.target.set(0, 0, 0)
      camera.position.set(...VIEW)
      frameCamera()
    },
    dispose() {
      pause()
      onScreen = false
      resizeWatch.disconnect()
      screenWatch?.disconnect()
      controls.removeEventListener('start', onGrab)
      controls.dispose()
      clear()
      sphere.dispose()
      rod.dispose()
      stickMaterial.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}

const list = (items) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items[0] ?? '')

// mol: { e, xyz, b } (src/lib/moleculeModel.js), or null with `missing` saying why there is no picture. what: names the picture for
// screen readers. children: the caller's caption, under the legend.
export default function MoleculeViewer({ mol, what = 'a molecule', missing = 'No 3D structure for this molecule.', children }) {
  const rootRef = useRef(null)
  const mountRef = useRef(null)
  const stageRef = useRef(null)
  const [status, setStatus] = useState('loading') // loading | ready | nowebgl | failed
  const [turning, setTurning] = useState(() => !reducedMotion())
  const theme = useTheme()
  const model = useMemo(() => (mol ? moleculeModel(mol) : null), [mol])

  // Fetch three.js and build the stage once; free everything when the viewer leaves the page.
  useEffect(() => {
    const mount = mountRef.current
    let gone = false
    let stage = null
    const start = async () => {
      let THREE, OrbitControls
      try {
        [THREE, { OrbitControls }] = await Promise.all([import('three'), import('three/examples/jsm/controls/OrbitControls.js')])
      } catch {
        if (!gone) setStatus('failed')
        return
      }
      if (gone) return
      try {
        stage = createStage(THREE, OrbitControls, mount, { still: reducedMotion(), onGrab: () => setTurning(false) })
      } catch {
        setStatus('nowebgl') // no WebGL on this device; the legend and caption below still show
        return
      }
      stageRef.current = stage
      setStatus('ready')
    }
    start()
    return () => {
      gone = true
      stageRef.current = null
      stage?.dispose()
    }
  }, [])

  // The colours come from the CSS and are read again when the theme changes. This effect stands before the one that builds the
  // spheres, so the first molecule is drawn in colour at once.
  useEffect(() => {
    if (status === 'ready' && rootRef.current) stageRef.current?.setColors(readColors(rootRef.current))
  }, [status, theme])
  useEffect(() => {
    if (status === 'ready') stageRef.current?.setModel(model)
  }, [status, model])
  useEffect(() => {
    if (status === 'ready') stageRef.current?.setTurning(turning)
  }, [status, turning])

  const live = status === 'ready' && !!model
  const onKey = (e) => {
    const stage = stageRef.current
    if (!live || !stage) return
    const step = 0.16
    const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (move) {
      e.preventDefault()
      setTurning(false)
      stage.nudge(move[0], move[1])
    } else if (e.key === '+' || e.key === '=') {
      stage.zoomBy(0.85)
    } else if (e.key === '-') {
      stage.zoomBy(1 / 0.85)
    }
  }
  const label = model
    ? `3D model of ${what}: ${model.atoms} atoms (${list(model.elements.map((e) => `${e.n} ${e.el}`))}), ${model.bonds} bonds. Drag or use the arrow keys to rotate.`
    : `3D model of ${what}: not available. ${missing}`

  return (
    <div className="stage cv mv" ref={rootRef}>
      <div className="canvas cv-canvas mv-canvas" role="img" aria-label={label} tabIndex={live ? 0 : -1} onKeyDown={onKey}>
        <div className="cv-mount" ref={mountRef} />
        {!model && <p className="note cv-msg">{missing}</p>}
        {model && status === 'loading' && <p className="note cv-msg">Loading the 3D view…</p>}
        {model && status === 'nowebgl' && <p className="note cv-msg">The 3D view needs WebGL, which this browser has turned off.</p>}
        {model && status === 'failed' && <p className="note cv-msg">The 3D code did not load. Reload the page to try again.</p>}
      </div>
      {model && (
        <>
          <div className="cv-tools">
            <button type="button" className="chip" aria-pressed={turning} disabled={!live} onClick={() => setTurning((t) => !t)}>Turn slowly</button>
            <button type="button" className="chip" disabled={!live} onClick={() => stageRef.current?.reset()}>Reset view</button>
            <button type="button" className="chip cv-zoom" disabled={!live} aria-label="Zoom in" onClick={() => stageRef.current?.zoomBy(0.8)}>+</button>
            <button type="button" className="chip cv-zoom" disabled={!live} aria-label="Zoom out" onClick={() => stageRef.current?.zoomBy(1.25)}>−</button>
          </div>
          <ul className="legend cv-legend" aria-label="Elements and their number of atoms">
            {model.elements.map((e) => (
              <li key={e.el}><span className="dot" style={{ background: `var(${e.colour})` }} />{e.el} <b>{e.n}</b></li>
            ))}
            <li className="cv-count">{model.atoms} atoms, {model.bonds} bonds</li>
          </ul>
        </>
      )}
      {children}
    </div>
  )
}
