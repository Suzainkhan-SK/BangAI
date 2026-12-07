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
    posterSrc: '/template-world-mysteries.jpg'
  },
  {
    id: 'tatasteve',
    videoSrc: '/landing/clip-ocean.mp4',
    posterSrc: '/template-last-24-hours.jpg'
  },
  {
    id: 'dragons',
    videoSrc: '/landing/clip-agi.mp4',
    posterSrc: '/template-time-travel.jpg'
  },
  {
    id: 'fruits',
    videoSrc: null,
    posterSrc: '/template-ghar-ki-kahani.jpg'
  },
  {
    id: 'horror',
    videoSrc: null,
    posterSrc: '/template-3am-horror.jpg'
  }
];

function CinemaReelCard({
  index,
  activeIndex,
  slide,
  isLight,
  scrollProgressRef,
  onSelectSlide
}) {
  const groupRef = useRef(null);
  const [texture, setTexture] = useState(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    let mounted = true;
    let vidEl = null;
    let vidTex = null;
    let imgTex = null;

    const loader = new THREE.TextureLoader();
    loader.load(
      slide.posterSrc,
      (loaded) => {
        if (!mounted) return;
        loaded.colorSpace = THREE.SRGBColorSpace;
        imgTex = loaded;
        setTexture(loaded);
      },
      undefined,
      () => {}
    );

    if (slide.videoSrc) {
      vidEl = createLoopVideo(slide.videoSrc);
      if (vidEl) {
        const onLoaded = () => {
          if (!mounted) return;
          vidTex = new THREE.VideoTexture(vidEl);
          vidTex.colorSpace = THREE.SRGBColorSpace;
          vidTex.minFilter = THREE.LinearFilter;
          vidTex.magFilter = THREE.LinearFilter;
          setTexture(vidTex);
        };
        vidEl.addEventListener('loadeddata', onLoaded, { once: true });
      }
    }

    return () => {
      mounted = false;
      if (vidEl) {
        vidEl.pause();
        vidEl.removeAttribute('src');
        vidEl.load();
      }
      vidTex?.dispose?.();
      imgTex?.dispose?.();
    };
  }, [slide.videoSrc, slide.posterSrc]);

  // Circular shortest angular offset in range [-2, +2]
  const total = REEL_SLIDES.length;
  let rel = index - activeIndex;
  if (rel > total / 2) rel -= total;
  if (rel < -total / 2) rel += total;
  const isFront = rel === 0;

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const scrollP = scrollProgressRef.current || 0;

    // Sleek isometric cinema arc with zero canvas edge clipping
    const spreadX = 1.22 + scrollP * 0.65;
    const targetX = rel * spreadX;
    const targetZ = isFront ? 0.62 - scrollP * 0.35 : -Math.abs(rel) * 0.98 - scrollP * 0.55;
    const targetY = Math.sin(t * 0.9 + index * 1.1) * 0.05 + Math.abs(rel) * -0.08 + scrollP * Math.abs(rel) * 0.2;
    const targetRotY = -rel * 0.54 + (isFront ? 0.04 * Math.sin(t * 0.5) : 0);
    const targetRotZ = -rel * 0.055;
    const targetScale = (isFront ? 1.05 : Math.max(0.72, 0.88 - Math.abs(rel) * 0.1)) * (hovered ? 1.03 : 1);

    groupRef.current.position.x = THREE.MathUtils.lerp(groupRef.current.position.x, targetX, dt * 6);
    groupRef.current.position.y = THREE.MathUtils.lerp(groupRef.current.position.y, targetY, dt * 6);
    groupRef.current.position.z = THREE.MathUtils.lerp(groupRef.current.position.z, targetZ, dt * 6);
    groupRef.current.rotation.y = THREE.MathUtils.lerp(groupRef.current.rotation.y, targetRotY, dt * 6);
    groupRef.current.rotation.z = THREE.MathUtils.lerp(groupRef.current.rotation.z, targetRotZ, dt * 6);

    const s = THREE.MathUtils.lerp(groupRef.current.scale.x, targetScale, dt * 7);
    groupRef.current.scale.set(s, s, s);
  });

  const chassisColor = isLight ? '#2a2420' : '#141720';
  const rimAccent = isFront ? '#ff4f00' : (isLight ? '#8a7e72' : '#2c3344');

  return (
    <group
      ref={groupRef}
      onClick={(e) => {
        e.stopPropagation();
        onSelectSlide?.(index);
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
      {/* Precision Chamfered Obsidian Titanium Chassis */}
      <RoundedBox args={[1.44, 2.52, 0.08]} radius={0.12} smoothness={4} position={[0, 0, -0.045]}>
        <meshStandardMaterial
          color={chassisColor}
          metalness={0.82}
          roughness={0.24}
        />
      </RoundedBox>

      {/* Hairline Rim Bezel */}
      <RoundedBox args={[1.47, 2.55, 0.03]} radius={0.13} smoothness={4} position={[0, 0, -0.055]}>
        <meshStandardMaterial
          color={rimAccent}
          emissive={isFront ? '#ff4f00' : '#000000'}
          emissiveIntensity={isFront ? (isLight ? 0.25 : 0.45) : 0}
          metalness={0.6}
          roughness={0.3}
        />
      </RoundedBox>

      {/* Vertical 9:16 Video / Render Screen */}
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[1.32, 2.35]} />
        {texture ? (
          <meshBasicMaterial map={texture} toneMapped={false} />
        ) : (
          <meshStandardMaterial color="#10131c" roughness={0.4} />
        )}
      </mesh>
    </group>
  );
}

function StudioAtmosphereRig({
  activeIndex,
  pointerRef,
  scrollProgressRef,
  isLight,
  onSelectSlide
}) {
  const rigRef = useRef(null);

  // Soft optical radial sheen shader (zero primitive wireframes/hoops)
  const glowUniforms = useMemo(() => ({
    uColorA: { value: new THREE.Color(isLight ? '#ff7033' : '#ff4f00') },
    uColorB: { value: new THREE.Color(isLight ? '#d8e2ef' : '#13243b') },
    uOpacity: { value: isLight ? 0.28 : 0.42 }
  }), []);

  useEffect(() => {
    glowUniforms.uColorA.value.set(isLight ? '#ff7733' : '#ff4f00');
    glowUniforms.uColorB.value.set(isLight ? '#fffefb' : '#090a0d');
    glowUniforms.uOpacity.value = isLight ? 0.16 : 0.38;
  }, [isLight, glowUniforms]);

  useFrame((_, delta) => {
    if (!rigRef.current) return;
    const dt = Math.min(delta, 0.05);
    const px = pointerRef.current.x;
    const py = pointerRef.current.y;
    const scrollP = scrollProgressRef.current || 0;

    const targetRy = px * 0.14;
    const targetRx = -py * 0.08 + scrollP * 0.16;
    rigRef.current.rotation.y = THREE.MathUtils.lerp(rigRef.current.rotation.y, targetRy, dt * 4);
    rigRef.current.rotation.x = THREE.MathUtils.lerp(rigRef.current.rotation.x, targetRx, dt * 4);
  });

  return (
    <group ref={rigRef} position={[0, 0.02, 0]}>
      {/* Radial Studio Key-Light Glow (0% opacity well inside bounds — no box seam) */}
      <mesh position={[0, 0, -2.1]}>
        <planeGeometry args={[6.4, 5.4]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          uniforms={glowUniforms}
          vertexShader={`
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            uniform vec3 uColorA;
            uniform vec3 uColorB;
            uniform float uOpacity;
            varying vec2 vUv;
            void main() {
              float d = length(vUv - vec2(0.5, 0.5));
              float core = smoothstep(0.45, 0.02, d);
              vec3 col = mix(uColorB, uColorA, core);
              gl_FragColor = vec4(col, core * uOpacity);
            }
          `}
        />
      </mesh>

      {/* 5 Interactive 9:16 Rendered Shorts Arranged in 3D Stage Arc */}
      {REEL_SLIDES.map((slide, idx) => (
        <CinemaReelCard
          key={slide.id}
          index={idx}
          activeIndex={activeIndex}
          slide={slide}
          isLight={isLight}
          scrollProgressRef={scrollProgressRef}
          onSelectSlide={onSelectSlide}
        />
      ))}

      {/* Subtle Micro Dust Particles (never distracting blobs) */}
      <Sparkles
        count={24}
        scale={[7, 4.2, 3]}
        size={1.25}
        speed={0.22}
        opacity={isLight ? 0.25 : 0.45}
        color={isLight ? '#c2410c' : '#ff8c5a'}
      />
    </group>
  );
}

export default function Hero3DCanvas({
  isLight,
  activeIndex = 0,
  scrollProgressRef,
  onSelectSlide
}) {
  const containerRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [inView, setInView] = useState(true);
  const [webGLSupported, setWebGLSupported] = useState(true);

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

  const handlePointerMove = (e) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    pointerRef.current.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    pointerRef.current.y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
  };

  const handlePointerLeave = () => {
    pointerRef.current.x = 0;
    pointerRef.current.y = 0;
  };

  const FallbackPoster = (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px'
      }}
    >
      <div
        style={{
          width: '240px',
          aspectRatio: '9 / 16',
          borderRadius: '24px',
          overflow: 'hidden',
          border: '2px solid rgba(255,79,0,0.45)',
          boxShadow: '0 28px 60px rgba(0,0,0,0.45)'
        }}
      >
        <video
          src="/landing/clip-bermuda.mp4"
          poster="/template-world-mysteries.jpg"
          autoPlay
          muted
          loop
          playsInline
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      </div>
    </div>
  );

  if (!webGLSupported) {
    return (
      <div ref={containerRef} style={{ width: '100%', height: '100%', minHeight: '420px' }}>
        {FallbackPoster}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        width: '100%',
        height: '100%',
        minHeight: '460px',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      <WebGLErrorBoundary fallback={FallbackPoster}>
        <Canvas
          dpr={[1, 1.75]}
          camera={{ position: [0, 0, 5.8], fov: 37 }}
          frameloop={inView ? 'always' : 'demand'}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        >
          <ambientLight intensity={isLight ? 1.4 : 0.9} />
          <directionalLight position={[3, 4, 5]} intensity={isLight ? 1.8 : 2.1} color="#ffffff" />
          <pointLight position={[-3, 1.5, 4]} intensity={1.8} color="#ff5a1f" />
          <pointLight position={[3, -1.5, 3]} intensity={1.2} color={isLight ? '#93c5fd' : '#38bdf8'} />
          <StudioAtmosphereRig
            activeIndex={activeIndex}
            pointerRef={pointerRef}
            scrollProgressRef={scrollProgressRef}
            isLight={isLight}
            onSelectSlide={onSelectSlide}
          />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
