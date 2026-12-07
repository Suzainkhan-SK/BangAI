import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { RoundedBox, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

class WebGLErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback || null;
    return this.props.children;
  }
}

function createLoopVideo(src) {
  if (typeof document === 'undefined') return null;
  const v = document.createElement('video');
  v.src = src;
  v.muted = true;
  v.loop = true;
  v.playsInline = true;
  v.crossOrigin = 'anonymous';
  v.preload = 'metadata';
  v.play().catch(() => {});
  return v;
}

const REEL_SLIDES = [
  {
    id: 'bermuda',
    videoSrc: '/landing/clip-bermuda.mp4',
    posterSrc: '/template-world-mysteries.jpg',
    accent: '#ff5a1f'
  },
  {
    id: 'tatasteve',
    videoSrc: '/landing/clip-ocean.mp4',
    posterSrc: '/template-last-24-hours.jpg',
    accent: '#f59e0b'
  },
  {
    id: 'dragons',
    videoSrc: '/landing/clip-agi.mp4',
    posterSrc: '/template-time-travel.jpg',
    accent: '#38bdf8'
  },
  {
    id: 'fruits',
    videoSrc: null,
    posterSrc: '/template-ghar-ki-kahani.jpg',
    accent: '#10b981'
  }
];

const SCENE_LAYER_FRAMES = [
  '/landing/scrub/f06.webp',
  '/landing/scrub/f20.webp',
  '/landing/scrub/f36.webp'
];

function AtmosphereFieldShader({ pointerRef, scrollProgressRef, activeAccent }) {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
      uAccent: { value: new THREE.Color('#ff5a1f') },
      uSecondary: { value: new THREE.Color('#192745') },
      uBase: { value: new THREE.Color('#07080d') }
    }),
    []
  );

  useEffect(() => {
    uniforms.uAccent.value.set(activeAccent || '#ff5a1f');
  }, [activeAccent, uniforms]);

  useFrame((state, delta) => {
    uniforms.uTime.value = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    uniforms.uPointer.value.x = THREE.MathUtils.lerp(uniforms.uPointer.value.x, pointerRef.current.x, dt * 3);
    uniforms.uPointer.value.y = THREE.MathUtils.lerp(uniforms.uPointer.value.y, pointerRef.current.y, dt * 3);
    uniforms.uScroll.value = THREE.MathUtils.lerp(uniforms.uScroll.value, scrollProgressRef.current || 0, dt * 4);
  });

  return (
    <mesh position={[0, 0, -4.4]}>
      <planeGeometry args={[18, 10.5]} />
      <shaderMaterial
        transparent={false}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `}
        fragmentShader={`
          uniform float uTime;
          uniform vec2 uPointer;
          uniform float uScroll;
          uniform vec3 uAccent;
          uniform vec3 uSecondary;
          uniform vec3 uBase;
          varying vec2 vUv;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }

          float noise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }

          void main() {
            vec2 uv = vUv;
            vec2 warmCenter = vec2(0.74 + uPointer.x * 0.04, 0.50 - uPointer.y * 0.04 - uScroll * 0.12);
            vec2 coolCenter = vec2(0.84 - uPointer.x * 0.03, 0.24 + uScroll * 0.15);

            float dWarm = length((uv - warmCenter) * vec2(1.15, 0.92));
            float dCool = length((uv - coolCenter) * vec2(1.05, 1.15));

            float n = noise(uv * 3.8 + vec2(uTime * 0.08, -uTime * 0.05));
            float warmGlow = smoothstep(0.46, 0.0, dWarm) * (0.28 + n * 0.12);
            float coolGlow = smoothstep(0.55, 0.0, dCool) * 0.34;

            float leftGuard = smoothstep(0.32, 0.64, uv.x);
            vec3 col = uBase;
            col = mix(col, uSecondary, coolGlow * leftGuard);
            col += uAccent * warmGlow * leftGuard * 0.72;

            float grain = (hash(uv * 920.0 + fract(uTime * 17.0)) - 0.5) * 0.014;
            col += grain;

            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  );
}

function ExplodedSceneDeck({ activeAccent, scrollProgressRef, frameTextures }) {
  const slabRefs = [useRef(null), useRef(null), useRef(null)];

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const sp = scrollProgressRef.current || 0;
    const fan = sp * 0.82;

    const targets = [
      { x: 0.46 + fan * 0.46, y: 0.09 - fan * 0.10 + Math.sin(t * 0.8) * 0.025, z: -0.38 - fan * 0.22, ry: -0.26 - sp * 0.12, rz: -0.05 },
      { x: -0.44 - fan * 0.36, y: 0.07 + fan * 0.12 + Math.cos(t * 0.7) * 0.025, z: -0.46 - fan * 0.28, ry: -0.14 + sp * 0.10, rz: 0.045 },
      { x: -0.78 - fan * 0.56, y: -0.08 + fan * 0.05 + Math.sin(t * 0.9 + 1) * 0.025, z: -0.82 - fan * 0.42, ry: -0.22 + sp * 0.14, rz: 0.075 }
    ];

    slabRefs.forEach((r, idx) => {
      const m = r.current;
      const cfg = targets[idx];
      if (!m || !cfg) return;
      m.position.x = THREE.MathUtils.lerp(m.position.x, cfg.x, dt * 6);
      m.position.y = THREE.MathUtils.lerp(m.position.y, cfg.y, dt * 6);
      m.position.z = THREE.MathUtils.lerp(m.position.z, cfg.z, dt * 6);
      m.rotation.y = THREE.MathUtils.lerp(m.rotation.y, cfg.ry, dt * 6);
      m.rotation.z = THREE.MathUtils.lerp(m.rotation.z, cfg.rz, dt * 6);
    });
  });

  return (
    <group>
      {slabRefs.map((ref, idx) => {
        const tex = frameTextures[idx] || null;
        return (
          <group key={idx} ref={ref}>
            <RoundedBox args={[1.34, 2.38, 0.032]} radius={0.11} smoothness={4}>
              <meshPhysicalMaterial
                color="#121726"
                metalness={0.55}
                roughness={0.22}
                clearcoat={0.75}
                transparent
                opacity={idx === 2 ? 0.65 : 0.85}
              />
            </RoundedBox>
            <RoundedBox args={[1.37, 2.41, 0.015]} radius={0.12} smoothness={4} position={[0, 0, -0.015]}>
              <meshStandardMaterial
                color={idx === 0 ? activeAccent : '#334155'}
                emissive={idx === 0 ? activeAccent : '#1e293b'}
                emissiveIntensity={idx === 0 ? 0.35 : 0.18}
                metalness={0.8}
                roughness={0.28}
              />
            </RoundedBox>
            {tex && (
              <mesh position={[0, 0, 0.018]}>
                <planeGeometry args={[1.22, 2.18]} />
                <meshBasicMaterial
                  map={tex}
                  color="#94a3b8"
                  transparent
                  opacity={idx === 2 ? 0.38 : 0.62}
                  toneMapped={false}
                />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}

function FocalDirectorMonolith({
  activeIndex,
  pointerRef,
  scrollProgressRef,
  onCycleNext
}) {
  const rigRef = useRef(null);
  const monolithRef = useRef(null);
  const [hovered, setHovered] = useState(false);
  const [textures, setTextures] = useState({});
  const [layerTextures, setLayerTextures] = useState([]);

  const activeSlide = REEL_SLIDES[activeIndex] || REEL_SLIDES[0];

  useEffect(() => {
    let mounted = true;
    const loader = new THREE.TextureLoader();
    const vids = [];
    const disposables = [];

    SCENE_LAYER_FRAMES.forEach((src, i) => {
      loader.load(
        src,
        (t) => {
          if (!mounted) return;
          t.colorSpace = THREE.SRGBColorSpace;
          disposables.push(t);
          setLayerTextures((prev) => {
            const next = [...prev];
            next[i] = t;
            return next;
          });
        },
        undefined,
        () => {}
      );
    });

    REEL_SLIDES.forEach((slide) => {
      loader.load(
        slide.posterSrc,
        (imgTex) => {
          if (!mounted) return;
          imgTex.colorSpace = THREE.SRGBColorSpace;
          disposables.push(imgTex);
          setTextures((prev) => ({
            ...prev,
            [slide.id]: prev[slide.id] || imgTex
          }));
        },
        undefined,
        () => {}
      );

      if (slide.videoSrc) {
        const vid = createLoopVideo(slide.videoSrc);
        if (vid) {
          vids.push(vid);
          const onReady = () => {
            if (!mounted) return;
            const vTex = new THREE.VideoTexture(vid);
            vTex.colorSpace = THREE.SRGBColorSpace;
            vTex.minFilter = THREE.LinearFilter;
            vTex.magFilter = THREE.LinearFilter;
            disposables.push(vTex);
            setTextures((prev) => ({ ...prev, [slide.id]: vTex }));
          };
          vid.addEventListener('loadeddata', onReady, { once: true });
        }
      }
    });

    return () => {
      mounted = false;
      vids.forEach((v) => {
        v.pause();
        v.removeAttribute('src');
        v.load();
      });
      disposables.forEach((t) => t?.dispose?.());
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;
    const sp = scrollProgressRef.current || 0;

    if (rigRef.current) {
      const targetRy = -0.18 + px * 0.18 + sp * 0.34;
      const targetRx = 0.03 - py * 0.10 - sp * 0.12;
      const targetY = 0.02 + Math.sin(t * 0.85) * 0.035 - sp * 0.14;
      rigRef.current.rotation.y = THREE.MathUtils.lerp(rigRef.current.rotation.y, targetRy, dt * 4.5);
      rigRef.current.rotation.x = THREE.MathUtils.lerp(rigRef.current.rotation.x, targetRx, dt * 4.5);
      rigRef.current.position.y = THREE.MathUtils.lerp(rigRef.current.position.y, targetY, dt * 4.5);
    }

    if (monolithRef.current) {
      const targetZ = 0.28 + sp * 0.45;
      const targetScale = hovered ? 1.03 : 1.0;
      monolithRef.current.position.z = THREE.MathUtils.lerp(monolithRef.current.position.z, targetZ, dt * 5);
      const s = THREE.MathUtils.lerp(monolithRef.current.scale.x, targetScale, dt * 6);
      monolithRef.current.scale.set(s, s, s);
    }
  });

  const activeTexture = textures[activeSlide.id] || null;

  return (
    <group position={[1.72, 0.02, 0]} ref={rigRef}>
      <ExplodedSceneDeck
        activeAccent={activeSlide.accent}
        scrollProgressRef={scrollProgressRef}
        frameTextures={layerTextures}
      />

      {/* Focal 9:16 Machined Titanium Cinema Frame */}
      <group
        ref={monolithRef}
        onClick={(e) => {
          e.stopPropagation();
          onCycleNext?.();
        }}
        onPointerOver={() => {
          setHovered(true);
          if (typeof document !== 'undefined') document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setHovered(false);
          if (typeof document !== 'undefined') document.body.style.cursor = '';
        }}
      >
        <RoundedBox args={[1.64, 2.88, 0.09]} radius={0.14} smoothness={5} position={[0, 0, -0.05]}>
          <meshPhysicalMaterial
            color="#0e111a"
            metalness={0.86}
            roughness={0.2}
            clearcoat={1}
            clearcoatRoughness={0.12}
          />
        </RoundedBox>

        <RoundedBox args={[1.68, 2.92, 0.03]} radius={0.15} smoothness={5} position={[0, 0, -0.068]}>
          <meshStandardMaterial
            color={activeSlide.accent}
            emissive={activeSlide.accent}
            emissiveIntensity={hovered ? 0.65 : 0.35}
            metalness={0.7}
            roughness={0.25}
          />
        </RoundedBox>

        <mesh position={[0, 0, 0.002]}>
          <planeGeometry args={[1.50, 2.66]} />
          {activeTexture ? (
            <meshBasicMaterial map={activeTexture} toneMapped={false} />
          ) : (
            <meshStandardMaterial color="#10131d" roughness={0.45} />
          )}
        </mesh>
      </group>

      <Sparkles
        count={16}
        scale={[4.0, 3.6, 2.0]}
        size={1.2}
        speed={0.18}
        opacity={0.36}
        color={activeSlide.accent}
      />
    </group>
  );
}

export default function Hero3DCanvas({
  activeIndex = 0,
  scrollProgressRef,
  onCycleNext
}) {
  const containerRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [inView, setInView] = useState(true);
  const [webGLSupported, setWebGLSupported] = useState(true);

  const activeSlide = REEL_SLIDES[activeIndex] || REEL_SLIDES[0];

  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      if (!c.getContext('webgl2') && !c.getContext('webgl')) setWebGLSupported(false);
    } catch {
      setWebGLSupported(false);
    }
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onMove = (e) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      pointerRef.current.x = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1));
      pointerRef.current.y = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  const FallbackBackdrop = (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'radial-gradient(ellipse 60% 75% at 75% 48%, rgba(255, 79, 0, 0.22) 0%, #07080d 70%)'
      }}
    />
  );

  if (!webGLSupported) {
    return (
      <div ref={containerRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
        {FallbackBackdrop}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 0
      }}
    >
      <WebGLErrorBoundary fallback={FallbackBackdrop}>
        <Canvas
          dpr={[1, 1.75]}
          camera={{ position: [0, 0, 6.2], fov: 36 }}
          frameloop={inView ? 'always' : 'demand'}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
        >
          <color attach="background" args={['#07080d']} />
          <ambientLight intensity={0.95} />
          <directionalLight position={[4, 5, 6]} intensity={2.2} color="#ffffff" />
          <pointLight position={[2.8, 1.4, 3.6]} intensity={2.4} color={activeSlide.accent} />
          <pointLight position={[-1.5, -1.8, 3.2]} intensity={1.1} color="#38bdf8" />

          <AtmosphereFieldShader
            pointerRef={pointerRef}
            scrollProgressRef={scrollProgressRef}
            activeAccent={activeSlide.accent}
          />

          <FocalDirectorMonolith
            activeIndex={activeIndex}
            pointerRef={pointerRef}
            scrollProgressRef={scrollProgressRef}
            onCycleNext={onCycleNext}
          />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
