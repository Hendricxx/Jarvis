import { memo, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { OrbState } from '../types/jarvis';
import { formatOrbStateLabel } from '../utils/hudState';

interface CoreOrbProps {
  orbState: OrbState;
  thought: string;
  muted: boolean;
  audioLevelRef: React.MutableRefObject<number>;
  hudVisible: boolean;
  onSelectState: (state: OrbState) => void;
}

interface Particle {
  angle: number;
  radius: number;
  speed: number;
  tilt: number;
  size: number;
  trail: number;
}

const PARTICLE_COUNT = 54;
const BAR_COUNT = 72;

function createParticles(): Particle[] {
  const list: Particle[] = [];
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    const t = i / PARTICLE_COUNT;
    list.push({
      angle: t * Math.PI * 2,
      radius: 0.72 + ((i * 37) % 100) / 280,
      speed: 0.35 + ((i * 53) % 100) / 110,
      tilt: ((i * 19) % 100) / 100 - 0.5,
      size: 1 + ((i * 11) % 3) * 0.45,
      trail: 0.14 + ((i * 23) % 100) / 340,
    });
  }
  return list;
}

export const CoreOrb = memo(function CoreOrb({
  orbState,
  thought,
  muted,
  audioLevelRef,
  hudVisible,
  onSelectState,
}: CoreOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const orbMotionRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<OrbState>(orbState);
  const mutedRef = useRef<boolean>(muted);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [wireframeError, setWireframeError] = useState(false);
  const [latticeError, setLatticeError] = useState(false);
  const [cyanMeshError, setCyanMeshError] = useState(false);
  const [videoError, setVideoError] = useState(false);

  stateRef.current = orbState;
  mutedRef.current = muted;

  const isListening = orbState === 'listening';
  const isThinking = orbState === 'thinking';
  const isSpeaking = orbState === 'speaking';

  useEffect(() => {
    const video = videoRef.current;
    if (!video || videoError) {
      return;
    }
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Autoplay may be blocked in some headless contexts; static mesh fallback remains visible.
      });
    }
  }, [orbState, videoError]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    const particles = createParticles();
    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let smoothLevel = audioLevelRef.current;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      elapsed += dt;

      const mode = stateRef.current;
      const isMuted = mutedRef.current;
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;
      const baseRadius = Math.min(w, h) * 0.34;

      // Compute reactive amplitude without triggering React state updates
      let targetLevel = audioLevelRef.current;
      if (mode === 'speaking') {
        const wave =
          0.46 +
          0.26 * Math.sin(elapsed * 8.4) +
          0.18 * Math.sin(elapsed * 15.2 + 0.9) +
          0.1 * Math.cos(elapsed * 23.1);
        targetLevel = Math.max(targetLevel * 0.55, isMuted ? 0.12 : wave);
      } else if (mode === 'listening') {
        const breath = 0.28 + 0.14 * Math.sin(elapsed * 3.1);
        targetLevel = isMuted ? 0.08 : Math.max(targetLevel * 0.65, breath);
      } else if (mode === 'thinking') {
        targetLevel = 0.34 + 0.08 * Math.sin(elapsed * 5.2);
      } else {
        targetLevel = 0.08 + 0.03 * Math.sin(elapsed * 1.6);
      }
      smoothLevel += (targetLevel - smoothLevel) * Math.min(1, dt * 10);

      // Direct GPU transform modulation on the orb core wrapper during speaking
      if (orbMotionRef.current) {
        if (mode === 'speaking') {
          const s = 1 + smoothLevel * 0.075;
          orbMotionRef.current.style.transform = `scale(${s.toFixed(4)})`;
        } else {
          orbMotionRef.current.style.transform = 'scale(1)';
        }
      }

      ctx.clearRect(0, 0, w, h);

      // Outer precision reticle ring
      ctx.save();
      ctx.strokeStyle =
        mode === 'listening'
          ? 'rgba(6, 182, 212, 0.22)'
          : 'rgba(255, 153, 0, 0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.24, 0, Math.PI * 2);
      ctx.stroke();

      // Segmented degree ticks around outer ring
      const tickCount = 60;
      for (let i = 0; i < tickCount; i += 1) {
        const ang = (i / tickCount) * Math.PI * 2 + elapsed * (mode === 'thinking' ? 0.22 : 0.04);
        const major = i % 5 === 0;
        const inner = baseRadius * (major ? 1.205 : 1.225);
        const outer = baseRadius * 1.265;
        ctx.strokeStyle =
          mode === 'listening'
            ? major
              ? 'rgba(56, 189, 248, 0.55)'
              : 'rgba(6, 182, 212, 0.22)'
            : major
              ? 'rgba(255, 215, 0, 0.48)'
              : 'rgba(255, 153, 0, 0.18)';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
        ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
        ctx.stroke();
      }
      ctx.restore();

      // Mode-specific procedural telemetry visuals
      if (mode === 'listening') {
        // Deep blue/cyan concentric acoustic ripple rings
        for (let r = 0; r < 4; r += 1) {
          const progress = (elapsed * 0.42 + r * 0.25) % 1;
          const rippleRadius = baseRadius * (0.68 + progress * 0.72);
          const alpha = (1 - progress) * (isMuted ? 0.18 : 0.56);
          ctx.beginPath();
          ctx.arc(cx, cy, rippleRadius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(6, 182, 212, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 1.6 - progress * 0.9;
          ctx.stroke();
        }
      }

      if (mode === 'thinking') {
        // Fast thin spiraling light particles
        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          const angularVel = p.speed * 2.5;
          const headAngle = p.angle + elapsed * angularVel;
          const tailAngle = headAngle - p.trail * 2.1;
          const rx = baseRadius * p.radius * 1.18;
          const ry = baseRadius * p.radius * (0.58 + Math.abs(p.tilt) * 0.72);
          const rot = p.tilt * Math.PI + elapsed * 0.28;

          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, tailAngle, headAngle);
          ctx.strokeStyle =
            i % 3 === 0
              ? 'rgba(255, 215, 0, 0.72)'
              : 'rgba(255, 153, 0, 0.48)';
          ctx.lineWidth = p.size * 0.85;
          ctx.stroke();

          const hx = Math.cos(headAngle) * rx;
          const hy = Math.sin(headAngle) * ry;
          ctx.fillStyle = '#FFF3B0';
          ctx.beginPath();
          ctx.arc(hx, hy, p.size * 0.95, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        // Gentle orbital motes for idle/listening/speaking
        for (let i = 0; i < 24; i += 1) {
          const p = particles[i];
          const ang = p.angle + elapsed * (mode === 'speaking' ? 0.48 : 0.16) * p.speed;
          const dist = baseRadius * (0.94 + Math.sin(elapsed * 0.7 + i) * 0.08 + p.radius * 0.18);
          const px = cx + Math.cos(ang) * dist;
          const py = cy + Math.sin(ang) * dist;
          ctx.fillStyle =
            mode === 'listening'
              ? 'rgba(103, 232, 249, 0.55)'
              : 'rgba(255, 215, 0, 0.45)';
          ctx.beginPath();
          ctx.arc(px, py, p.size * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (mode === 'speaking') {
        // Frequency / amplitude modulated radial waveform bars
        for (let i = 0; i < BAR_COUNT; i += 1) {
          const theta = (i / BAR_COUNT) * Math.PI * 2 - Math.PI / 2;
          const harmonic =
            0.35 +
            0.4 * Math.abs(Math.sin(theta * 3 + elapsed * 7.2)) +
            0.25 * Math.abs(Math.cos(theta * 7 - elapsed * 11.4));
          const barLen = Math.max(
            4,
            baseRadius * 0.28 * harmonic * (isMuted ? 0.2 : smoothLevel * 1.35),
          );
          const r0 = baseRadius * 0.96;
          const r1 = r0 + barLen;
          ctx.strokeStyle =
            i % 4 === 0
              ? 'rgba(255, 215, 0, 0.92)'
              : 'rgba(255, 153, 0, 0.68)';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(theta) * r0, cy + Math.sin(theta) * r0);
          ctx.lineTo(cx + Math.cos(theta) * r1, cy + Math.sin(theta) * r1);
          ctx.stroke();
        }
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [audioLevelRef]);

  const cycleNextState = () => {
    const order: OrbState[] = ['idle', 'listening', 'thinking', 'speaking'];
    const idx = order.indexOf(orbState);
    onSelectState(order[(idx + 1) % order.length]);
  };

  return (
    <section
      aria-label="JARVIS Core Orb"
      className={`relative z-10 flex flex-col items-center justify-center select-none ${
        hudVisible ? 'flex-none lg:flex-1' : 'flex-1'
      }`}
    >
      {/* Interactive centered holographic orb */}
      <div
        className={`relative flex items-center justify-center transition-all duration-500 ${
          hudVisible
            ? 'h-[clamp(185px,28svh,245px)] w-[clamp(185px,28svh,245px)] lg:h-[clamp(300px,49svh,490px)] lg:w-[clamp(300px,49svh,490px)]'
            : 'h-[clamp(260px,50svh,560px)] w-[clamp(260px,50svh,560px)]'
        }`}
      >
        {/* Outer reactive CSS glow ring */}
        <motion.div
          aria-hidden="true"
          className={`absolute inset-[16%] rounded-full ${
            isListening ? 'hud-orb-shadow-cyan' : 'hud-orb-shadow-amber'
          }`}
          animate={
            isListening
              ? { scale: [1, 1.07, 1], opacity: [0.72, 0.96, 0.72] }
              : isThinking
                ? { scale: [0.98, 1.05, 0.98], opacity: [0.85, 1, 0.85] }
                : isSpeaking
                  ? { scale: [1, 1.06, 1], opacity: [0.88, 1, 0.88] }
                  : { scale: [1, 1.05, 1], opacity: [0.68, 0.9, 0.68] }
          }
          transition={{
            duration: isThinking ? 1.8 : isListening ? 2.4 : isSpeaking ? 1.1 : 4,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />

        {/* Direct rAF amplitude scale wrapper */}
        <div
          ref={orbMotionRef}
          className="relative flex h-full w-full items-center justify-center will-change-transform"
        >
          {/* Breathing procedural radial core with soft outer feather */}
          <motion.div
            aria-hidden="true"
            className="relative flex h-[64%] w-[64%] items-center justify-center overflow-hidden rounded-full"
            style={{
              maskImage:
                'radial-gradient(circle, rgba(0,0,0,1) 52%, rgba(0,0,0,0) 76%)',
              WebkitMaskImage:
                'radial-gradient(circle, rgba(0,0,0,1) 52%, rgba(0,0,0,0) 76%)',
            }}
            animate={{
              scale: isListening
                ? [1, 1.04, 1]
                : isThinking
                  ? [0.97, 1.03, 0.97]
                  : [1, 1.05, 1],
              background: isListening
                ? 'radial-gradient(circle at 50% 50%, rgba(165, 243, 252, 0.78) 0%, rgba(6, 182, 212, 0.45) 32%, rgba(29, 78, 216, 0.28) 58%, rgba(2, 6, 23, 0.0) 82%)'
                : isThinking
                  ? 'radial-gradient(circle at 50% 50%, rgba(255, 243, 176, 0.85) 0%, rgba(255, 215, 0, 0.48) 28%, rgba(255, 153, 0, 0.22) 56%, rgba(5, 4, 3, 0.0) 82%)'
                  : isSpeaking
                    ? 'radial-gradient(circle at 50% 50%, rgba(255, 248, 200, 0.88) 0%, rgba(255, 204, 36, 0.52) 30%, rgba(255, 136, 0, 0.26) 58%, rgba(5, 4, 3, 0.0) 84%)'
                    : 'radial-gradient(circle at 50% 50%, rgba(255, 238, 168, 0.74) 0%, rgba(255, 185, 25, 0.38) 30%, rgba(255, 153, 0, 0.16) 58%, rgba(5, 4, 3, 0.0) 84%)',
            }}
            transition={{
              duration: isThinking ? 1.6 : 4,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          >
            {/* Amber neural wireframe sphere (user attachment: images_14719f4e.jpg) */}
            {!wireframeError && (
              <motion.img
                src="/assets/aistudio/images_14719f4e.jpg"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setWireframeError(true)}
                className="pointer-events-none absolute inset-[-6%] h-[112%] w-[112%] object-cover object-center mix-blend-screen"
                style={{
                  maskImage:
                    'radial-gradient(circle, rgba(0,0,0,1) 46%, rgba(0,0,0,0) 70%)',
                  WebkitMaskImage:
                    'radial-gradient(circle, rgba(0,0,0,1) 46%, rgba(0,0,0,0) 70%)',
                }}
                animate={{
                  opacity: isListening ? 0 : isThinking ? 0.96 : isSpeaking ? 0.88 : 0.92,
                  rotate: 360,
                  scale: isThinking ? 1.06 : 1,
                }}
                transition={{
                  rotate: {
                    duration: isThinking ? 9 : isSpeaking ? 16 : 38,
                    repeat: Infinity,
                    ease: 'linear',
                  },
                  opacity: { duration: 0.45 },
                  scale: { duration: 0.55 },
                }}
              />
            )}

            {/* Golden starburst lattice (user attachment: images_c7419419.jpg) */}
            {!latticeError && (
              <motion.img
                src="/assets/aistudio/images_c7419419.jpg"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setLatticeError(true)}
                className="pointer-events-none absolute inset-[-10%] h-[120%] w-[120%] object-cover object-center mix-blend-screen"
                style={{
                  maskImage:
                    'radial-gradient(circle, rgba(0,0,0,1) 34%, rgba(0,0,0,0) 68%)',
                  WebkitMaskImage:
                    'radial-gradient(circle, rgba(0,0,0,1) 34%, rgba(0,0,0,0) 68%)',
                }}
                animate={{
                  opacity: isListening ? 0 : isThinking ? 0.72 : isSpeaking ? 0.55 : 0.28,
                  rotate: -360,
                }}
                transition={{
                  rotate: {
                    duration: isThinking ? 7 : 26,
                    repeat: Infinity,
                    ease: 'linear',
                  },
                  opacity: { duration: 0.45 },
                }}
              />
            )}

            {/* Deep cyan geodesic mesh orb (user attachment: images_fb169310.jpg) */}
            {!cyanMeshError && (
              <motion.img
                src="/assets/aistudio/images_fb169310.jpg"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                onError={() => setCyanMeshError(true)}
                className="pointer-events-none absolute inset-[-8%] h-[116%] w-[116%] object-cover object-center mix-blend-screen"
                style={{
                  maskImage:
                    'radial-gradient(circle, rgba(0,0,0,1) 46%, rgba(0,0,0,0) 70%)',
                  WebkitMaskImage:
                    'radial-gradient(circle, rgba(0,0,0,1) 46%, rgba(0,0,0,0) 70%)',
                }}
                animate={{
                  opacity: isListening ? 0.94 : 0,
                  scale: isListening ? 1.02 : 0.85,
                  rotate: isListening ? 360 : 0,
                }}
                transition={{
                  rotate: { duration: 28, repeat: Infinity, ease: 'linear' },
                  opacity: { duration: 0.45 },
                  scale: { duration: 0.5 },
                }}
              />
            )}

            {/* Rotating holographic voice orb video (user attachment) */}
            {!videoError && (
              <motion.video
                ref={videoRef}
                src="/assets/aistudio/Holographic_voice_orb_rotating_4b58e2ac_05a6ed2b.mp4"
                autoPlay
                loop
                muted
                playsInline
                aria-hidden="true"
                onError={() => setVideoError(true)}
                className="pointer-events-none absolute inset-[-20%] h-[140%] w-[140%] object-cover object-center mix-blend-screen"
                style={{
                  maskImage:
                    'radial-gradient(circle, rgba(0,0,0,1) 36%, rgba(0,0,0,0) 64%)',
                  WebkitMaskImage:
                    'radial-gradient(circle, rgba(0,0,0,1) 36%, rgba(0,0,0,0) 64%)',
                }}
                animate={{
                  opacity: isListening ? 0.95 : 0,
                  filter: 'hue-rotate(0deg) saturate(1.25) brightness(1.1)',
                }}
                transition={{ duration: 0.45 }}
              />
            )}
          </motion.div>

          {/* Procedural rAF canvas layer (ripples / spiraling particles / waveform bars) */}
          <canvas
            ref={canvasRef}
            data-testid="orb-canvas"
            data-orb-state={orbState}
            className="pointer-events-none absolute inset-0 h-full w-full"
          />

          {/* Accessible click target to cycle state directly on the orb */}
          <button
            type="button"
            onClick={cycleNextState}
            aria-label={`Orb state is ${formatOrbStateLabel(orbState)}. Click to cycle state.`}
            className="absolute inset-[18%] cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF9900]"
          />
        </div>
      </div>

      {/* Clean unboxed state + live thought readout beneath orb */}
      <div className="mt-2 flex max-w-xl flex-col items-center px-6 text-center">
        <div className="flex items-center gap-2 font-mono text-xs tracking-wider uppercase">
          <span
            className={
              isListening ? 'text-cyan-300' : 'text-[#FF9900]'
            }
          >
            {formatOrbStateLabel(orbState)}
          </span>
          <span aria-hidden="true" className="text-white/30">
            ·
          </span>
          <span className="text-white/60">
            {muted ? 'Mic muted' : 'Voice channel ready'}
          </span>
        </div>
        <p
          data-testid="orb-thought"
          className="mt-2 min-h-[2.75rem] text-sm leading-relaxed text-white/85 md:text-[15px]"
          style={{ textWrap: 'balance' }}
        >
          {thought}
        </p>
      </div>
    </section>
  );
});
