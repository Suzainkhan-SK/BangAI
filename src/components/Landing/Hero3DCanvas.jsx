import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Sparkles } from '@react-three/drei';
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
    if (this.state.hasError) {
      return this.props.fallback || null;
    }
    return this.props.children;
  }
}

function createVideoElement(src) {
  if (typeof document === 'undefined') return null;
  const video = document.createElement('video');
  video.src = src;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.preload = 'metadata';
  video.play().catch(() => {});
  return video;
}

function SpatialFrameShard({
  position,
  rotation,
  scale = 1,
  videoSrc,
  fallbackSrc,
  orbitSpeed = 0.2,
  phase = 0,
  isLight
}) {
  const meshRef = useRef(null);
  const [texture, setTexture] = useState(null);

  useEffect(() => {
    let active = true;
    let vidEl = null;
    let vidTex = null;
    let imgTex = null;

    const loader = new THREE.TextureLoader();
    loader.load(
      fallbackSrc,
      (loaded) => {
        if (!active) return;
        loaded.colorSpace = THREE.SRGBColorSpace;
        imgTex = loaded;
        setTexture(loaded);
      },
      undefined,
      () => {}
    );

    if (videoSrc) {
      vidEl = createVideoElement(videoSrc);
      if (vidEl) {
        const onReady = () => {
          if (!active) return;
          vidTex = new THREE.VideoTexture(vidEl);
          vidTex.colorSpace = THREE.SRGBColorSpace;
          vidTex.minFilter = THREE.LinearFilter;
          vidTex.magFilter = THREE.LinearFilter;
          setTexture(vidTex);
        };
        vidEl.addEventListener('loadeddata', onReady, { once: true });
      }
    }

    return () => {
      active = false;
      if (vidEl) {
        vidEl.pause();
        vidEl.removeAttribute('src');
        vidEl.load();
      }
      vidTex?.dispose?.();
      imgTex?.dispose?.();
    };
  }, [videoSrc, fallbackSrc]);

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.elapsedTime;
    meshRef.current.position.y = position[1] + Math.sin(t * 0.9 + phase) * 0.16;
    meshRef.current.rotation.y = rotation[1] + Math.sin(t * orbitSpeed + phase) * 0.14;
    meshRef.current.rotation.z = rotation[2] + Math.cos(t * 0.4 + phase) * 0.03;
  });

  const frameBorderColor = isLight ? '#d8cfc4' : '#3d4455';

  return (
    <group ref={meshRef} position={position} rotation={rotation} scale={scale}>
      {/* Sleek Outer Metallic Bezel */}
      <mesh position={[0, 0, -0.025]}>
        <boxGeometry args={[1.06, 1.84, 0.04]} />
        <meshStandardMaterial
          color={isLight ? '#ede7df' : '#141822'}
          metalness={0.75}
          roughness={0.28}
        />
      </mesh>
      {/* Glowing Subtle Edge Hairline */}
      <mesh position={[0, 0, -0.024]}>
        <boxGeometry args={[1.09, 1.87, 0.02]} />
        <meshBasicMaterial color={frameBorderColor} wireframe opacity={0.25} transparent />
      </mesh>
      {/* Live Video / Keyframe Surface */}
      <mesh position={[0, 0, 0.005]}>
        <planeGeometry args={[0.98, 1.74]} />
        {texture ? (
          <meshBasicMaterial map={texture} toneMapped={false} />
        ) : (
          <meshStandardMaterial color={isLight ? '#f4ede4' : '#1b202c'} metalness={0.2} roughness={0.5} />
        )}
      </mesh>
    </group>
  );
}

function NeuralCinemaCore({ pointerRef, scrollProgressRef, isLight }) {
  const rigRef = useRef(null);
  const outerRingRef = useRef(null);
  const innerRingRef = useRef(null);
  const gemRef = useRef(null);

  const wireGeo = useMemo(() => new THREE.IcosahedronGeometry(1.42, 1), []);
  const coreGeo = useMemo(() => new THREE.OctahedronGeometry(0.92, 2), []);

  useEffect(() => {
    return () => {
      wireGeo.dispose();
      coreGeo.dispose();
    };
  }, [wireGeo, coreGeo]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;
    const scrollP = scrollProgressRef.current || 0;

    if (rigRef.current) {
      const targetRx = -py * 0.22 + scrollP * 0.55;
      const targetRy = px * 0.34 + scrollP * 0.9;
      rigRef.current.rotation.x = THREE.MathUtils.lerp(rigRef.current.rotation.x, targetRx, dt * 4);
      rigRef.current.rotation.y = THREE.MathUtils.lerp(rigRef.current.rotation.y, targetRy, dt * 4);
      rigRef.current.position.y = THREE.MathUtils.lerp(rigRef.current.position.y, -scrollP * 0.9, dt * 5);
    }

    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += dt * 0.28;
      outerRingRef.current.rotation.x = 0.5 + Math.sin(state.clock.elapsedTime * 0.45) * 0.12;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z -= dt * 0.36;
      innerRingRef.current.rotation.y += dt * 0.22;
    }
    if (gemRef.current) {
      gemRef.current.rotation.y += dt * 0.32;
      gemRef.current.rotation.x += dt * 0.16;
    }
  });

  const accentOrange = '#ff4f00';
  const accentCyan = isLight ? '#1863dc' : '#38bdf8';

  return (
    <group ref={rigRef} position={[0, 0.65, 0]}>
      {/* Central Iridescent Glass Neural Lens */}
      <Float speed={1.6} rotationIntensity={0.25} floatIntensity={0.35}>
        <group>
          <mesh ref={gemRef} geometry={coreGeo}>
            <meshPhysicalMaterial
              color={isLight ? '#ffd6c2' : '#ff6b2b'}
              emissive={accentOrange}
              emissiveIntensity={isLight ? 0.35 : 0.88}
              roughness={0.12}
              metalness={0.32}
              clearcoat={1}
              clearcoatRoughness={0.1}
              iridescence={0.9}
              iridescenceIOR={1.35}
            />
          </mesh>

          <mesh geometry={wireGeo}>
            <meshBasicMaterial
              color={isLight ? '#c57551' : '#ff8c5a'}
              wireframe
              transparent
              opacity={isLight ? 0.36 : 0.42}
            />
          </mesh>
        </group>
      </Float>

      {/* Precision Orbital Aperture Rings (Pragen-Hatlen caliper feel) */}
      <mesh ref={outerRingRef} rotation={[0.5, 0.2, 0]}>
        <torusGeometry args={[2.35, 0.024, 16, 120]} />
        <meshStandardMaterial
          color={accentOrange}
          emissive={accentOrange}
          emissiveIntensity={isLight ? 0.4 : 0.95}
          metalness={0.6}
          roughness={0.22}
        />
      </mesh>

      <mesh ref={innerRingRef} rotation={[1.15, -0.35, 0.3]}>
        <torusGeometry args={[1.82, 0.016, 14, 100]} />
        <meshStandardMaterial
          color={accentCyan}
          emissive={accentCyan}
          emissiveIntensity={isLight ? 0.28 : 0.82}
          metalness={0.7}
          roughness={0.2}
        />
      </mesh>

      {/* Three Spatial 9:16 Rendered Shorts Flanking Left & Right in Depth */}
      <SpatialFrameShard
        position={[-3.35, 0.25, -0.35]}
        rotation={[0.04, 0.42, -0.06]}
        scale={0.95}
        videoSrc="/landing/clip-bermuda.mp4"
        fallbackSrc="/template-world-mysteries.jpg"
        phase={0}
        isLight={isLight}
      />
      <SpatialFrameShard
        position={[3.35, 0.2, -0.3]}
        rotation={[-0.03, -0.44, 0.06]}
        scale={0.95}
        videoSrc="/landing/clip-agi.mp4"
        fallbackSrc="/template-time-travel.jpg"
        phase={2.1}
        isLight={isLight}
      />
      <SpatialFrameShard
        position={[0.0, -2.25, -1.2]}
        rotation={[-0.22, 0, 0]}
        scale={0.78}
        videoSrc="/landing/clip-ocean.mp4"
        fallbackSrc="/template-last-24-hours.jpg"
        phase={4.2}
        isLight={isLight}
      />

      {/* Ambient Atmospheric Studio Particles */}
      <Sparkles
        count={isLight ? 42 : 70}
        scale={[10, 6, 4]}
        size={isLight ? 2.1 : 2.6}
        speed={0.4}
        opacity={isLight ? 0.45 : 0.72}
        color={accentOrange}
      />
    </group>
  );
}

export default function Hero3DCanvas({ isLight, scrollProgressRef, isMobile }) {
  const containerRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [inView, setInView] = useState(true);
  const [webGLSupported, setWebGLSupported] = useState(true);

  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) setWebGLSupported(false);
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
    const onMove = (e) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointerRef.current.x = nx;
      pointerRef.current.y = ny;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  const FallbackBackdrop = (
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        background: isLight
          ? 'radial-gradient(circle at 50% 35%, rgba(255,79,0,0.12) 0%, rgba(24,99,220,0.06) 45%, transparent 72%)'
          : 'radial-gradient(circle at 50% 35%, rgba(255,79,0,0.18) 0%, rgba(56,189,248,0.07) 45%, transparent 72%)',
        pointerEvents: 'none'
      }}
    />
  );

  if (!webGLSupported || isMobile) {
    return (
      <div ref={containerRef} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}>
        {FallbackBackdrop}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 1,
        opacity: isLight ? 0.85 : 1
      }}
    >
      <WebGLErrorBoundary fallback={FallbackBackdrop}>
        <Canvas
          dpr={[1, 1.65]}
          camera={{ position: [0, 0.1, 5.5], fov: 44 }}
          frameloop={inView ? 'always' : 'demand'}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        >
          <ambientLight intensity={isLight ? 1.15 : 0.7} />
          <pointLight position={[4, 4, 5]} intensity={2.4} color="#ff6b2b" />
          <pointLight position={[-4, -2, 4]} intensity={1.5} color={isLight ? '#1863dc' : '#38bdf8'} />
          <NeuralCinemaCore
            pointerRef={pointerRef}
            scrollProgressRef={scrollProgressRef}
            isLight={isLight}
          />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
