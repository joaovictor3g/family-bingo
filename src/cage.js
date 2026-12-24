// The bingo cage: a wire globe on an axle between two A-frames, full of glossy balls with real 3D physics.
// The lever is fixed to the axle, so pulling it is what turns the globe. The called ball drops into a glass pipe, runs
// out between the legs and knocks into the row of balls called before it. Everything stands on the top line of the board.
// One unit is the radius of the globe, which turns around x; +z points at the viewer.
import {
  CanvasTexture, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshPhysicalMaterial,
  NeutralToneMapping, PerspectiveCamera, Plane, PMREMGenerator, Quaternion, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace,
  Curve, TorusGeometry, TubeGeometry, Vector3, WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { column, REVEAL_MS } from './shared.js'

const BALL = 0.135
const WALL = 1 - BALL - 0.02
const FLOOR = -1.6 // the line everything stands on
const GRAVITY = 8
const STEP = 1 / 180
const FRAME = 1.2 // the A-frames stand this far out on the axle
const LEVER = { x: 1.35, length: 0.98, lean: -0.32, swing: 2.1 }
const SEAT = 1.64 // where a called ball stops, and the row behind it begins
const PITCH = BALL * 2 + 0.006
const seat = (i) => SEAT + i * PITCH
// The pipe goes down from the globe, round a bend and out over the feet of the frame. `s` is how far along it a ball is.
const PIPE = { r: 0.168, top: -0.99, y: FLOOR + 0.06 + 0.168, bend: 0.34, mouth: 1.4 }
const DOWN = PIPE.top - PIPE.y - PIPE.bend
const ROUND = (Math.PI / 2) * PIPE.bend
const along = (s) => {
  if (s < DOWN) return [0, PIPE.top - s]
  const angle = (s - DOWN) / PIPE.bend
  if (s < DOWN + ROUND) return [PIPE.bend * (1 - Math.cos(angle)), PIPE.y + PIPE.bend * (1 - Math.sin(angle))]
  return [PIPE.bend + s - DOWN - ROUND, PIPE.y]
}
const lengthTo = (x) => DOWN + ROUND + x - PIPE.bend
// The ball lies on the bottom of the pipe, and hops down to the line at the end of it.
const inPipe = (s) => {
  const [x, y] = along(s)
  const low = clamp((s - DOWN) / ROUND, 0, 1) * (PIPE.r - 0.012 - BALL)
  const hop = clamp((x - PIPE.mouth) / 0.09, 0, 1) ** 2
  return [x, (y - low) * (1 - hop) + (FLOOR + BALL) * hop]
}
const UNDERLINED = new Set([6, 9, 19, 61]) // read as another number upside down
const UP = new Vector3(0, 1, 0)
const AHEAD = new Vector3(0, 0, 1)
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const ease = (t) => t * t * (3 - 2 * t)
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const css = getComputedStyle(document.documentElement)
const token = (name) => css.getPropertyValue(`--color-${name}`).trim()
const COLUMN = ['b', 'i', 'n', 'g', 'o'].map(token)

// The number four times around the ball, so one of them usually faces you.
function paint(canvas, n) {
  const c = canvas.getContext('2d')
  c.fillStyle = COLUMN[column(n)]
  c.fillRect(0, 0, 512, 256)
  c.textAlign = 'center'
  c.font = '900 94px "Sofia Sans Extra Condensed", Impact, sans-serif'
  for (const x of [0, 128, 256, 384, 512]) {
    c.fillStyle = token('paper')
    c.beginPath()
    c.arc(x, 128, 55, 0, 7)
    c.fill()
    c.fillStyle = token('ink')
    c.fillText(n, x, 159)
    if (UNDERLINED.has(n)) c.fillRect(x - 22, 165, 44, 6)
  }
}

// Wires at the back of the globe are faint, so the numbers in front stay easy to read.
const wire = (ink) => new ShaderMaterial({
  transparent: true,
  uniforms: { ink: { value: ink } },
  vertexShader: `
    varying float near;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      near = p.z - (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).z;
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    uniform vec3 ink; varying float near;
    void main() { gl_FragColor = vec4(ink, mix(0.28, 1.0, smoothstep(-0.08, 0.02, near))); }`,
})

// Clear in the middle and inked where it curves away, which is how you draw glass with a pen.
const glass = (ink) => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: { ink: { value: ink } },
  vertexShader: `
    varying vec3 n; varying vec3 eye;
    void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      n = normalize(normalMatrix * normal);
      eye = normalize(-p.xyz);
      gl_Position = projectionMatrix * p;
    }`,
  fragmentShader: `
    uniform vec3 ink; varying vec3 n; varying vec3 eye;
    void main() {
      vec3 m = normalize(n);
      float edge = smoothstep(0.54, 0.63, 1.0 - abs(dot(m, normalize(eye))));
      float shine = smoothstep(0.93, 0.965, dot(m, normalize(vec3(-0.35, 0.62, 0.7))));
      gl_FragColor = vec4(mix(vec3(1.0), ink, edge), max(edge, mix(0.22, 0.75, shine)));
    }`,
})

// A round bar between two points.
function bar(a, b, r, r2 = r) {
  const from = new Vector3(...a)
  const along = new Vector3(...b).sub(from)
  return new CylinderGeometry(r2, r, along.length(), 20)
    .applyQuaternion(new Quaternion().setFromUnitVectors(UP, along.clone().normalize()))
    .translate(from.x + along.x / 2, from.y + along.y / 2, from.z + along.z / 2)
}
const drum = (x, r, width) => new CylinderGeometry(r, r, width, 40).rotateZ(Math.PI / 2).translate(x, 0, 0)

function buildStage() {
  const ink = token('ink')
  // Black enamel: ink like the page, with just enough shine to belong with the balls.
  const enamel = new MeshPhysicalMaterial({ color: ink, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.55 })
  // The shader writes stylesheet values straight to the screen, so it takes them unconverted.
  const raw = new Vector3(...[1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16) / 255))
  const model = new Group()

  const wires = Array.from({ length: 7 }, (_, i) => new TorusGeometry(1, 0.0095, 8, 128).rotateX((i / 7) * Math.PI))
  for (const at of [-0.7, 0.7]) wires.push(new TorusGeometry(Math.sqrt(1 - at * at), 0.0095, 8, 112).rotateY(Math.PI / 2).translate(at, 0, 0))
  const globe = new Mesh(mergeGeometries(wires), wire(raw))
  model.add(globe)

  const parts = []
  for (const side of [-1, 1]) {
    const x = side * FRAME
    for (const z of [-0.52, 0.52]) parts.push(bar([x, FLOOR, z], [x, 0, 0], 0.046, 0.036))
    parts.push(bar([x, FLOOR + 0.03, -0.6], [x, FLOOR + 0.03, 0.6], 0.03)) // foot
    parts.push(drum(x, 0.105, 0.1), bar([side * 0.98, 0, 0], [x, 0, 0], 0.045), drum(side * 0.985, 0.13, 0.03))
  }
  parts.push(bar([FRAME, 0, 0], [LEVER.x, 0, 0], 0.045))
  // The pipe: a funnel under the globe, glass all the way, and a ring at each joint.
  const ring = (s, r = PIPE.r + 0.012, thick = 0.022) => {
    const [x, y] = along(s)
    const lean = clamp((s - DOWN) / PIPE.bend, 0, Math.PI / 2)
    parts.push(new TorusGeometry(r, thick, 12, 48).rotateX(Math.PI / 2).rotateZ(lean).translate(x, y, 0))
  }
  ring(0.075)
  ring(DOWN + ROUND)
  ring(lengthTo(PIPE.mouth), PIPE.r + 0.02, 0.032)
  parts.push(new TorusGeometry(0.25, 0.02, 12, 56).rotateX(Math.PI / 2).translate(0, PIPE.top + 0.02, 0))
  const funnel = new Mesh(new CylinderGeometry(0.25, PIPE.r, 0.095, 48, 1, true).translate(0, PIPE.top - 0.03, 0), enamel.clone())
  funnel.material.side = DoubleSide
  const way = new (class extends Curve {
    getPoint(t, target = new Vector3()) {
      const [x, y] = along(0.07 + t * (lengthTo(PIPE.mouth) - 0.07))
      return target.set(x, y, 0)
    }
  })()
  const pipe = new Mesh(new TubeGeometry(way, 90, PIPE.r, 40), glass(raw))
  pipe.renderOrder = 5
  model.add(pipe, funnel)
  const frame = new Mesh(mergeGeometries(parts.map((p) => p.toNonIndexed())), enamel)
  model.add(frame)

  const lever = new Group()
  lever.position.set(LEVER.x, 0, 0)
  const arm = new Mesh(mergeGeometries([bar([0, 0, 0], [0, LEVER.length, 0], 0.034, 0.026), drum(0, 0.085, 0.09)]), enamel)
  const knob = new Mesh(new SphereGeometry(0.15, 40, 28), new MeshPhysicalMaterial({ color: '#f2452a', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15 }))
  knob.position.y = LEVER.length
  lever.add(arm, knob)
  model.add(lever)
  return { model, globe, lever, knob }
}

// `limit` gives the x on screen where the row of called balls has to end. `sound` is told what happens.
export function createCage(canvas, { flood, shelf, limit, sound }) {
  const view = canvas.parentElement
  let ground = 1 // column whose colour is behind the cage
  const setGround = (c) => (view.style.backgroundColor = COLUMN[(ground = c)])
  setGround(1)

  let renderer
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  } catch {
    // No 3D on this device: the game goes on with the number alone.
    return {
      lever: null, spot: null, plain: true, hold() {}, hover() {}, cheer() {},
      set: ({ called }) => setGround(called.length ? column(called.at(-1)) : 1),
      eject: (n) => new Promise((done) => setTimeout(() => done(setGround(column(n))), 300)),
    }
  }

  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 0.92
  renderer.shadowMap.enabled = true
  renderer.clippingPlanes = [new Plane(UP, -FLOOR)] // what sinks below the line is gone

  const scene = new Scene()
  scene.environment = new PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.03).texture
  scene.environmentIntensity = 0.5
  scene.add(new HemisphereLight('#ffffff', '#ffe9b8', 0.35))
  const sun = new DirectionalLight('#fff6e4', 2.6)
  sun.position.set(-2.2, 4.6, 3.4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.normalBias = 0.015
  Object.assign(sun.shadow.camera, { left: -1.6, right: 3.2, top: 1.4, bottom: -2.4, near: 1, far: 10 })
  scene.add(sun)
  const { model, globe, lever, knob } = buildStage()
  scene.add(model)

  // The outline of the globe, always square to the viewer.
  const rim = new Mesh(new TorusGeometry(1.004, 0.016, 10, 160), new MeshBasicMaterial({ color: token('ink'), toneMapped: false }))
  scene.add(rim)

  const camera = new PerspectiveCamera(16, 1, 0.1, 60)
  // The eye is level with the line, so everything standing on it lines up whatever its depth.
  const middle = new Vector3(0.2, FLOOR, 0)
  const from = new Vector3(0.34, 0, 1).normalize()
  let wide = true
  const tip = (amount) => lever.rotation.set(LEVER.lean + amount * LEVER.swing, 0, 0)

  // Everything that has to stay in the picture, lever up and lever down included.
  const extent = [[-1.02, 0, 0], [-FRAME, FLOOR, 0.6], [0, 1.02, 0], [LEVER.x + 0.15, LEVER.length + 0.1, 0], [SEAT + BALL, FLOOR, 0]].map((p) => new Vector3(...p))

  const ballShape = new SphereGeometry(BALL, 36, 24)
  const makeBall = (n) => {
    const picture = Object.assign(document.createElement('canvas'), { width: 512, height: 256 })
    paint(picture, n)
    const map = new CanvasTexture(picture)
    map.colorSpace = SRGBColorSpace
    map.anisotropy = 8
    const mesh = new Mesh(ballShape, new MeshPhysicalMaterial({ map, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.7 }))
    mesh.castShadow = mesh.receiveShadow = true
    mesh.visible = false
    scene.add(mesh)
    return { n, mesh, map, picture, p: mesh.position, v: new Vector3(), w: new Vector3(), was: new Vector3() }
  }
  const all = Array.from({ length: 75 }, (_, i) => makeBall(i + 1))
  // Painted once with a stand-in font, then again when the real one arrives.
  document.fonts.load('900 94px "Sofia Sans Extra Condensed"').then(() => {
    for (const b of all) {
      paint(b.picture, b.n)
      b.map.needsUpdate = true
    }
    wake()
  })

  let inside = []
  let seats = 1 // how many called balls there is room for on the line
  let row = [] // those balls, newest first
  let out = null // the ball on its way there: { ball, at, start, turned, heard }
  let rolling = false
  let spin = 0
  let pull = 0 // where the lever is, 0 up to 1 down
  let speed = 0 // of the lever, while its spring has it
  let held = null // where a finger is holding it
  let slam = false // pulled by a key or a tap
  let hover = false
  let notch = 0
  let aside = 1 // 1 with room for the number, 0 at centre stage
  let views = null // where those two are
  let hop = null // the last few balls jumping for joy: { at, count }
  let frame = 0
  let last = 0
  let quiet = 0
  const d = new Vector3()
  const q = new Quaternion()

  function step() {
    for (const b of inside) {
      b.was.copy(b.p)
      const edge = b.p.length()
      if (edge > WALL - 0.03 && spin > 0.02) {
        // The turning wires drag along whatever touches them...
        const grip = Math.min(1, STEP * 7)
        b.v.y += (-spin * b.p.z - b.v.y) * grip
        b.v.z += (spin * b.p.y - b.v.z) * grip
        // ...and now and then throw one clear of the pile.
        if (spin > 2 && b.p.y < 0.1 && Math.random() < STEP * 5) {
          b.v.set((Math.random() - 0.5) * 2.6, 2.6 + Math.random() * 2, b.v.z * 0.3 + (Math.random() - 0.3) * 2)
        }
      }
      b.v.y -= GRAVITY * STEP
      b.p.addScaledVector(b.v, STEP)
    }
    for (let pass = 0; pass < 4; pass++) {
      for (let i = 0; i < inside.length; i++) {
        const a = inside[i]
        for (let j = i + 1; j < inside.length; j++) {
          const b = inside[j]
          d.subVectors(b.p, a.p)
          const gap = d.lengthSq()
          if (gap >= 4 * BALL * BALL || gap === 0) continue
          const far = Math.sqrt(gap)
          d.multiplyScalar((2 * BALL - far) / 2 / far)
          a.p.sub(d)
          b.p.add(d)
          if (pass === 0 && spin > 1) {
            const hit = a.v.distanceTo(b.v)
            if (hit > 2.2) sound.clack(hit)
          }
        }
      }
      for (const b of inside) if (b.p.lengthSq() > WALL * WALL) b.p.setLength(WALL)
    }
    let fastest = 0
    for (const b of inside) {
      b.v.subVectors(b.p, b.was).divideScalar(STEP).clampLength(0, 5).multiplyScalar(0.997)
      fastest = Math.max(fastest, b.v.lengthSq())
      d.crossVectors(UP, b.v).divideScalar(BALL)
      b.w.lerp(d, 0.08)
      turn(b.mesh, b.w, STEP)
    }
    return Math.sqrt(fastest)
  }

  function turn(mesh, w, dt) {
    const speed = w.length()
    if (speed < 0.05) return
    mesh.quaternion.premultiply(q.setFromAxisAngle(d.copy(w).divideScalar(speed), speed * dt)).normalize()
  }

  function facing(position) {
    // +z of a ball carries a number; aim it at the camera.
    const probe = new Mesh()
    probe.position.copy(position)
    probe.lookAt(camera.position)
    return probe.quaternion
  }

  const upright = (ball, x, angle = 0) => {
    ball.p.set(x, FLOOR + BALL, 0)
    ball.mesh.quaternion.copy(facing(ball.p)).premultiply(q.setFromAxisAngle(AHEAD, angle))
  }

  function lineUp(balls) {
    for (const b of row) if (!balls.includes(b)) b.mesh.visible = false
    row = balls.slice(0, seats)
    balls.forEach((b, i) => (b.mesh.visible = i < seats))
    row.forEach((b, i) => upright(b, seat(i)))
  }

  let stay = false // the machine keeps to its side even while it turns
  let drawn = []
  function fill(called, pour) {
    drawn = called
    const gone = new Set(called)
    inside = all.filter((b) => !gone.has(b.n))
    for (const b of all) b.mesh.visible = !gone.has(b.n)
    ;[...inside].sort(() => Math.random() - 0.5).forEach((b, i) => {
      b.p.set(((i % 5) - 2) * 0.27, -0.55 + Math.floor(i / 25) * (pour ? 0.5 : 0.27), ((Math.floor(i / 5) % 5) - 2) * 0.27)
      b.p.x += Math.random() * 0.02
      b.v.set(0, 0, 0)
      b.w.set(0, 0, 0)
      b.mesh.quaternion.random()
    })
    // A new game starts with the balls tumbling in. Otherwise they have settled before they are first seen.
    if (!pour) for (let i = 0; i < 420; i++) step()
    lineUp(called.slice(-seats).reverse().map((n) => all[n - 1]))
  }

  // Drop into the pipe, run through it, knock the row along by one. In parts of REVEAL_MS.
  const DROP = 0.13
  const RUN = 0.18
  const KNOCK = 0.52
  const STILL = 0.66
  function travel(now) {
    const t = clamp((now - out.at) / REVEAL_MS, 0, 1)
    const { ball, start, turned, heard } = out
    const once = (name, when, play) => t >= when && !heard.has(name) && heard.add(name) && play()
    const end = lengthTo(SEAT)
    if (t < RUN) {
      if (t < DROP) ball.p.lerpVectors(start, d.set(0, -WALL, 0), ease(t / DROP))
      else ball.p.set(0, -WALL + (PIPE.top + WALL) * ((t - DROP) / (RUN - DROP)) ** 1.5, 0)
      const first = facing(ball.p).premultiply(q.setFromAxisAngle(AHEAD, end / BALL))
      ball.mesh.quaternion.slerpQuaternions(turned, first, ease(t / RUN))
    } else {
      const slowing = clamp((t - KNOCK) / (STILL - KNOCK), 0, 1)
      const push = 1 - (1 - slowing) ** 2.4
      const s = t < KNOCK ? (end - PITCH) * ((t - RUN) / (KNOCK - RUN)) ** 1.35 : end - PITCH * (1 - push)
      const [x, y] = inPipe(s)
      upright(ball, x, (end - s) / BALL) // rolls without slipping, and stops with its number the right way up
      ball.p.y = y
      if (t >= KNOCK) {
        row.forEach((b, i) => {
          upright(b, seat(i) + PITCH * push, Math.PI * 2 * (1 - push))
          if (i === seats - 1) b.p.y -= (clamp((t - KNOCK - 0.07) / 0.14, 0, 1) ** 2) * 2.2 * BALL // no room left: down into the board
        })
      }
    }
    once('pipe', RUN, () => (sound.clack(6), sound.roll((KNOCK - RUN) * REVEAL_MS / 1000)))
    once('knock', KNOCK, () => row.forEach((_, i) => setTimeout(() => sound.clack(5 - i * 0.7), i * 38)))
  }

  function jump(now) {
    const t = (now - hop.at) / 1000
    const over = t > 1.5
    row.slice(0, hop.count).forEach((b, i) => {
      const own = clamp((t - i * 0.09) / 1.1, 0, 1)
      const high = over ? 0 : Math.abs(Math.sin(own * Math.PI * 3)) * 0.62 * (1 - own) ** 1.2
      upright(b, seat(i), over ? 0 : -Math.PI * 2 * ease(clamp(own * 3, 0, 1)))
      b.p.y += high
    })
    if (over) hop = null
  }

  function screen(point) {
    const s = point.clone().project(camera)
    return { x: ((s.x + 1) / 2) * canvas.clientWidth, y: ((1 - s.y) / 2) * canvas.clientHeight }
  }

  const look = (at) => camera.setViewOffset(views.w, views.h, views.centre + (views.home - views.centre) * at, views.y, views.w, views.h)

  function layout() {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
    renderer.setSize(w, h, false)
    // The machine gets the left of a TV or the top of a phone; the number has the rest.
    wide = matchMedia('(min-width: 1024px)').matches
    const part = wide ? { w: w * 0.58, h } : { w, h: h * 0.54 }
    const margin = wide ? h * 0.06 : 14
    camera.aspect = w / h
    camera.clearViewOffset()
    let distance = 12
    let frame
    for (let i = 0; i < 8; i++) {
      camera.position.copy(middle).addScaledVector(from, distance)
      camera.lookAt(middle)
      camera.updateMatrixWorld()
      const seen = extent.map(screen)
      const xs = seen.map((s) => s.x)
      const ys = seen.map((s) => s.y)
      frame = { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
      distance *= Math.max((frame.right - frame.left) / (part.w - margin * 2), (frame.bottom - frame.top) / (part.h - (wide ? margin : 46)))
    }
    // Feet on the line. On a phone that is `shelf`, halfway down.
    const line = screen(d.set(0, FLOOR, 0)).y
    const globeAt = screen(d.set(0, 0, 0)).x
    const home = wide ? frame.left - margin : (frame.left + frame.right - part.w) / 2
    views = { w, h, y: line - part.h, home, centre: wide ? globeAt - w * 0.47 : home }
    look(1)
    rim.lookAt(camera.position.x, 0, camera.position.z)
    camera.updateMatrixWorld()
    const perUnit = h / distance / 2 / Math.tan((camera.fov * Math.PI) / 360)

    shelf.style.top = `${part.h}px`
    // Where the lever can be grabbed on screen.
    const spots = [0, 0.35, 0.7, 1].map((at) => {
      tip(at)
      lever.updateMatrixWorld()
      return screen(knob.getWorldPosition(new Vector3()))
    })
    tip(pull)
    const first = screen(d.set(SEAT, FLOOR + BALL, 0)).x
    const each = screen(d.set(SEAT + PITCH, FLOOR + BALL, 0)).x - first
    seats = wide ? clamp(Math.floor((limit() - first) / each), 1, 6) : 1
    const xs = spots.map((s) => s.x)
    const ys = spots.map((s) => s.y)
    const room = Math.max(28, perUnit * 0.22)
    api.lever = {
      left: Math.min(...xs) - room, top: Math.min(...ys) - room,
      width: Math.max(...xs) - Math.min(...xs) + room * 2, height: Math.max(...ys) - Math.min(...ys) + room * 2,
      travel: Math.max(...ys) - Math.min(...ys),
    }
    if (!out) lineUp(drawn.slice(-seats).reverse().map((n) => all[n - 1]))
    look(ease(aside))
    wake()
  }

  // The lever takes the globe with it on the way down, and springs back up without it.
  function moveLever(dt) {
    const before = pull
    if (held !== null) {
      pull += (held - pull) * Math.min(1, dt * 40)
      speed = 0
    } else if (slam) {
      pull = Math.min(1, pull + dt * (1.5 + pull * 9))
      speed = 0
      if (pull === 1) {
        slam = false
        sound.thunk()
      }
    } else {
      for (let i = 0; i < 4; i++) {
        speed += (-150 * pull - 8.5 * speed) * (dt / 4)
        pull += speed * (dt / 4)
      }
    }
    tip(pull)
    if (pull > before && (held !== null || slam)) spin = Math.max(spin, Math.min(6, ((pull - before) * LEVER.swing) / dt))
    const at = Math.floor(pull * 9)
    if (at > notch && (held !== null || slam)) sound.tick()
    notch = at
  }

  function tick(now) {
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016)
    last = now
    moveLever(dt)
    const drive = rolling && !slam ? 5.2 : 0
    spin += (drive - spin) * Math.min(1, dt * (drive ? 5 : held !== null ? 8 : 2.6))
    globe.rotation.x += spin * dt
    const goal = (rolling || out) && !stay ? 0 : 1
    if (aside !== goal) {
      aside = clamp(aside + Math.sign(goal - aside) * (dt / 0.65), 0, 1)
      if (views) look(ease(aside))
    }
    knob.scale.setScalar(knob.scale.x + ((held !== null ? 1.14 : hover ? 1.08 : 1) - knob.scale.x) * Math.min(1, dt * 18))
    let fastest = 0
    for (let t = 0; t < dt; t += STEP) fastest = step()
    if (out) travel(now)
    else if (hop) jump(now)
    renderer.render(scene, camera)
    const busy = rolling || out || hop || held !== null || spin > 0.02 || Math.abs(pull) > 0.003 || Math.abs(speed) > 0.02 || aside !== goal || fastest > 0.12
    quiet = busy ? 0 : quiet + dt
    frame = quiet < 1.2 ? requestAnimationFrame(tick) : 0 // stop using the battery once all is still
  }

  function wake() {
    quiet = 0
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  const api = {
    lever: null,
    spot: null, // where the called ball was on screen when its number came up
    // `pour`: let the balls tumble in, if they have to be put back. `beside`: leave room for something next to the cage.
    set({ called, rolling: on, pour = false, beside = false }) {
      stay = beside
      const starting = on && !rolling && !calm.matches
      if (inside.length !== 75 - called.length || inside.some((b) => called.includes(b.n))) {
        const fresh = !called.length && (starting || pour)
        fill(called, fresh && !calm.matches)
        if (fresh && !stay) aside = 0
      }
      drawn = called
      rolling = on && !calm.matches
      if (starting) hop = null
      if (starting && pull < 0.6) slam = true
      setGround(called.length ? column(called.at(-1)) : 1)
      wake()
    },
    hold(amount) {
      held = amount
      wake()
    },
    cheer(count) {
      if (calm.matches) return
      hop = { at: performance.now(), count }
      wake()
    },
    hover(on) {
      hover = on
      wake()
    },
    // Resolves when the number should appear. A timer, not frames: hidden tabs draw nothing.
    async eject(n) {
      rolling = slam = false
      const ball = all[n - 1]
      inside = inside.filter((b) => b !== ball)
      if (!calm.matches) {
        out = { ball, at: performance.now(), start: ball.p.clone(), turned: ball.mesh.quaternion.clone(), heard: new Set() }
        const { x, y } = screen(d.set(SEAT, FLOOR + BALL, 0))
        const wash = flood.animate(
          [{ clipPath: `circle(0px at ${x}px ${y}px)` }, { clipPath: `circle(${Math.hypot(canvas.clientWidth, canvas.clientHeight)}px at ${x}px ${y}px)` }],
          { delay: REVEAL_MS * 0.76, duration: REVEAL_MS * 0.24, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'both' },
        )
        flood.style.backgroundColor = COLUMN[column(n)]
        flood.hidden = false
        wake()
        await new Promise((done) => setTimeout(done, REVEAL_MS))
        api.spot = { x, y }
        out = null
        flood.hidden = true
        wash.cancel()
      }
      setGround(column(n))
      lineUp([ball, ...row])
      wake()
    },
  }
  new ResizeObserver(layout).observe(canvas)
  return api
}
