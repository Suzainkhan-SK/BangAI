import React, { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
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
  }, [slide.posterSrc]);

  // Decode & upload live MP4 VideoTexture strictly ONLY for the active front reel (eliminates multi-video decode lag)
  const total = REEL_SLIDES.length;
  let rel = index - activeIndex;
  if (rel > total / 2) rel -= total;
  if (rel < -total / 2) rel += total;
  const isFront = rel === 0;

  useEffect(() => {
    if (!slide.videoSrc || !isFront) return;
    let mounted = true;
    const vidEl = createLoopVideo(slide.videoSrc);
    let vidTex = null;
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
    return () => {
      mounted = false;
      if (vidEl) {
        vidEl.pause();
        vidEl.removeAttribute('src');
        vidEl.load();
      }
      vidTex?.dispose?.();
    };
  }, [slide.videoSrc, isFront]);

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
      <RoundedBox args={[1.44, 2.52, 0.08]} radius={0.12} smoothness={2} position={[0, 0, -0.045]}>
        <meshLambertMaterial color={chassisColor} />
      </RoundedBox>

      {/* Hairline Rim Bezel */}
      <RoundedBox args={[1.47, 2.55, 0.03]} radius={0.13} smoothness={2} position={[0, 0, -0.055]}>
        <meshLambertMaterial
          color={rimAccent}
          emissive={isFront ? '#ff4f00' : '#000000'}
          emissiveIntensity={isFront ? (isLight ? 0.35 : 0.65) : 0}
        />
      </RoundedBox>

      {/* Vertical 9:16 Video / Render Screen */}
      <mesh position={[0, 0, 0.002]}>
        <planeGeometry args={[1.32, 2.35]} />
        {texture ? (
          <meshBasicMaterial map={texture} toneMapped={false} />
        ) : (
          <meshBasicMaterial color="#10131c" />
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
  const [tabVisible, setTabVisible] = useState(true);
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
    if (typeof document === 'undefined') return;
    const onVis = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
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
          dpr={typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4 ? 1 : [1, 1.25]}
          camera={{ position: [0, 0, 5.8], fov: 37 }}
          frameloop={inView && tabVisible ? 'always' : 'demand'}
          gl={{
            antialias: !(typeof navigator !== 'undefined' && (navigator.hardwareConcurrency || 8) <= 4),
            alpha: true,
            powerPreference: 'high-performance'
          }}
        >
          <ambientLight intensity={isLight ? 1.55 : 1.05} />
          <directionalLight position={[3, 4, 5]} intensity={isLight ? 1.45 : 1.65} color="#ffffff" />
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
