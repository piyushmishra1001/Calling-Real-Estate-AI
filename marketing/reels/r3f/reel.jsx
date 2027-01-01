// A CallWale call reel in real 3D (react-three-fiber). render.py steps it frame by frame through window.seek(t).
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, advance, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const S = window.SPEC; // { headline, agent, customer, turns:[{role,text,en,start,end}], result, resultAt, outro, offer, endAt, amp:[], fps }
const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => 1 - (1 - clamp(x)) ** 3;
const smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
let now = 0;
const amp = (t) => S.amp[Math.max(0, Math.min(S.amp.length - 1, Math.round(t * S.fps)))] ?? 0;
const turnAt = (t) => S.turns.findLast((x) => t >= x.start - 0.12);

function Env() {
  const { gl, scene } = useThree();
  useLayoutEffect(() => { const p = new THREE.PMREMGenerator(gl); scene.environment = p.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55; }, [gl, scene]);
  return null;
}

/** The voice: a soft sphere whose surface ripples with the loudness of whoever is speaking. */
function Orb() {
  const mesh = useRef(), mat = useRef();
  const geo = useMemo(() => new THREE.IcosahedronGeometry(1, 40), []);
  const base = useMemo(() => geo.attributes.position.array.slice(), [geo]);
  const green = useMemo(() => new THREE.Color("#0f6b4f"), []), saffron = useMemo(() => new THREE.Color("#d9822b"), []);
  useFrame(() => {
    const t = now, a = amp(t), p = geo.attributes.position, k = 0.018 + a * 0.085;
    for (let i = 0; i < base.length; i += 3) {
      const x = base[i], y = base[i + 1], z = base[i + 2];
      const n = Math.sin(x * 3.1 + t * 2.6) * Math.cos(y * 2.7 - t * 2.1) + 0.55 * Math.sin(z * 5.2 + t * 3.4 + x * 2);
      const s = 1 + k * n; p.array[i] = x * s; p.array[i + 1] = y * s; p.array[i + 2] = z * s;
    }
    p.needsUpdate = true; geo.computeVertexNormals();
    const turn = turnAt(t), prev = S.turns[S.turns.indexOf(turn) - 1], isCust = (x) => (x?.role === "customer" ? 1 : 0);
    const mix = t > S.resultAt ? 0 : THREE.MathUtils.lerp(isCust(prev), isCust(turn), turn ? smooth((t - turn.start + 0.12) / 0.3) : 0);
    mat.current.color.copy(green).lerp(saffron, mix);
    mesh.current.rotation.y = t * 0.25;
    mesh.current.scale.setScalar(ease(t / 0.9) * (1 + a * 0.06));
  });
  return <mesh ref={mesh} geometry={geo}><meshPhysicalMaterial ref={mat} roughness={0.22} clearcoat={1} clearcoatRoughness={0.12} metalness={0.05} /></mesh>;
}

/** Ring of bars around the voice: a waveform in space, using the last moments of sound. */
function Ring() {
  const ref = useRef(), N = 84, o = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2, back = Math.abs(((i / N) * 2) % 1 - 0.5) * 2;
      const h = 0.05 + amp(now - back * 0.45) * (0.5 + 0.35 * Math.sin(i * 1.9)) * 0.75;
      o.position.set(Math.cos(th) * 1.78, 0, Math.sin(th) * 1.78); o.rotation.set(0, -th, 0); o.scale.set(0.045, h, 0.045); o.updateMatrix(); ref.current.setMatrixAt(i, o.matrix);
    }
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.rotation.set(0.42, now * 0.3, -0.16); ref.current.scale.setScalar(ease((now - 0.3) / 0.9));
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, N]} frustumCulled={false}><capsuleGeometry args={[0.5, 1, 4, 10]} /><meshStandardMaterial color="#2f9a75" roughness={0.35} /></instancedMesh>;
}

function coinFace() {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
  g.fillStyle = "#eba63e"; g.fillRect(0, 0, 256, 256); g.strokeStyle = "#c67f1e"; g.lineWidth = 12; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke();
  g.fillStyle = "#8a5208"; g.font = "600 150px Inter"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("₹", 128, 138);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.center.set(0.5, 0.5); t.rotation = Math.PI / 2; return t;
}
function Coins() {
  const g = useRef(), face = useMemo(coinFace, []);
  const list = useMemo(() => [[-2.0, 1.15, -0.4, 0.3, 0], [2.05, 0.95, -0.2, 0.36, 1.7], [-1.95, -1.05, 0.5, 0.25, 3.1], [1.9, -1.15, 0.3, 0.22, 4.4]], []);
  useFrame(() => g.current.children.forEach((c, i) => {
    const [x, y, z, r, p] = list[i], k = ease((now - 0.5 - i * 0.12) / 0.9);
    c.position.set(x * (0.5 + 0.5 * k), y + Math.sin(now * 1.1 + p) * 0.1, z); c.rotation.set(Math.PI / 2 + Math.sin(now * 0.8 + p) * 0.3, Math.sin(now * 0.7 + p) * 0.6, Math.sin(now * 0.6 + p) * 0.2); c.scale.setScalar(r * k);
  }));
  return <group ref={g}>{list.map((_, i) => <mesh key={i}><cylinderGeometry args={[1, 1, 0.22, 64]} /><meshStandardMaterial attach="material-0" color="#d8902c" metalness={0.45} roughness={0.3} /><meshStandardMaterial attach="material-1" map={face} metalness={0.25} roughness={0.35} /><meshStandardMaterial attach="material-2" map={face} metalness={0.25} roughness={0.35} /></mesh>)}</group>;
}

function Rig({ children }) {
  const g = useRef();
  useFrame(({ camera }) => {
    camera.position.set(Math.sin(now * 0.35) * 0.45, 0.25 + Math.sin(now * 0.5) * 0.12, 6.6); camera.lookAt(0, 0, 0);
    g.current.scale.setScalar(1 + 0.06 * smooth((now - S.endAt) / 0.8));
  });
  return <group ref={g}>{children}</group>;
}

const fade = (k, y = 24) => ({ opacity: k, transform: `translateY(${(1 - k) * y}px)` });
function Chat({ t }) {
  // Three messages fit unless one of them is long; then keep two so the chat never reaches the speaker's name.
  const last = S.turns.filter((x) => t >= x.start - 0.12).slice(-3);
  const shown = last.some((x) => x.text.length > 60) ? last.slice(-2) : last;
  const out = 1 - smooth((t - S.resultAt + 0.1) / 0.3);
  return <div className="chat" style={{ opacity: out }}>{shown.map((x) => {
    const k = ease((t - x.start + 0.12) / 0.35), live = t < x.end + 0.1;
    return <div key={x.start} className={`b ${x.role}`} style={{ opacity: k * (live ? 1 : 0.62), transform: `translateY(${(1 - k) * 40}px)` }}><p>{x.text}</p><small>{x.en}</small></div>;
  })}</div>;
}
function Overlay() {
  const [t, setT] = useState(0);
  window.__setT = setT;
  const turn = turnAt(t), call = 1 - smooth((t - S.endAt) / 0.4), end = ease((t - S.endAt - 0.25) / 0.6), res = ease((t - S.resultAt - 0.15) / 0.5) * call;
  return <>
    <div className="logo"><b>CallWale</b> <b className="ai">AI</b></div>
    <div className="head" style={{ opacity: call }}><span>{S.headline[0]}</span><i>{S.headline[1]}</i></div>
    <div className="who" style={{ opacity: ease((t - 0.9) / 0.4) * call }}>{t > S.resultAt ? "Saved on the lead" : turn?.role === "customer" ? S.customer : `${S.agent}, AI agent`}</div>
    <Chat t={t} />
    {res > 0 && <div className="result" style={fade(res, 40)}>{S.result.map(([a, b]) => <div key={a}><span>{a}</span><strong>{b}</strong></div>)}</div>}
    <div className="note" style={{ opacity: call * ease((t - 0.9) / 0.4) }}>Example call with AI voices</div>
    {end > 0 && <>
      <div className="head" style={fade(end)}><span>{S.outro[0]}</span><i>{S.outro[1]}</i></div>
      <div className="offer" style={fade(ease((t - S.endAt - 0.6) / 0.6), 50)}><em>{S.offer.tag}</em><div className="price">{S.offer.price}<small>{S.offer.unit}</small></div><p>{S.offer.line}</p><p className="fine">{S.offer.fine}</p></div>
      <div className="cta" style={fade(ease((t - S.endAt - 1.1) / 0.5))}>Book a demo at callwale.com</div>
    </>}
  </>;
}

createRoot(document.getElementById("root")).render(<>
  <div className="stage"><Canvas frameloop="never" dpr={1} gl={{ preserveDrawingBuffer: true, antialias: true, alpha: true }} camera={{ fov: 36, near: 0.1, far: 50 }} onCreated={({ gl }) => { gl.toneMappingExposure = 1.1; }}>
    <Env /><directionalLight position={[4, 6, 5]} intensity={2.2} /><directionalLight position={[-5, 1, 2]} intensity={0.7} color="#ffdcae" />
    <Rig><Orb /><Ring /><Coins /></Rig>
  </Canvas></div>
  <Overlay />
</>);
window.seek = (t) => { now = t; flushSync(() => window.__setT(t)); advance(t * 1000); };
document.fonts.ready.then(() => setTimeout(() => { window.READY = true; }, 300));
