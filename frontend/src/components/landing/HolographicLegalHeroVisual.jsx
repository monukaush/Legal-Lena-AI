import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  ShieldCheck,
  Play,
  Pause,
  RotateCcw,
  FileText,
  Lock,
  ScanLine,
} from 'lucide-react';
import { cn } from '../../utils/cn';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import lenaAssistantImg from '../../assets/lena-hologram-assistant.jpg';

const PHASES = [
  { id: 0, label: 'Standby', duration: 1500, dotClass: 'bg-cyan-400' },
  { id: 1, label: 'AI Blue Scan', duration: 2600, dotClass: 'bg-sky-400' },
  { id: 2, label: 'Clauses Locked', duration: 2500, dotClass: 'bg-violet-400' },
  { id: 3, label: 'Risk Detected', duration: 2500, dotClass: 'bg-rose-500' },
  { id: 4, label: 'Green Sweep', duration: 2300, dotClass: 'bg-emerald-400' },
  { id: 5, label: 'Shield Verified', duration: 3000, dotClass: 'bg-emerald-300' },
];

const CONTRACT_CLAUSES = [
  {
    id: 'c1',
    ref: 'CL 01',
    title: 'Remuneration & TDS',
    meta: 'Sec. 192 · Compliant',
    lineWidths: ['w-4/5', 'w-3/5'],
    isRisk: false,
  },
  {
    id: 'c2',
    ref: 'CL 02',
    title: 'IP Assignment & Confidentiality',
    meta: 'Scope Checked',
    lineWidths: ['w-11/12', 'w-2/3'],
    isRisk: false,
  },
  {
    id: 'c3',
    ref: 'CL 03',
    title: '24-Mo Non-Compete Covenant',
    meta: 'ICA Sec. 27 · Void Risk',
    lineWidths: ['w-5/6', 'w-3/4'],
    isRisk: true,
  },
  {
    id: 'c4',
    ref: 'CL 04',
    title: 'Arbitration & Jurisdiction',
    meta: 'ACA Sec. 12(5)',
    lineWidths: ['w-3/4', 'w-1/2'],
    isRisk: false,
  },
];

// Deterministic particle coordinates to avoid layout flicker on re-render
const PARTICLES = [
  { id: 1, x: '8%', y: '78%', size: 2.5, color: '#38bdf8', duration: 7.4, delay: 0.2, dx: '8px', opacity: 0.7 },
  { id: 2, x: '15%', y: '62%', size: 2, color: '#a78bfa', duration: 8.6, delay: 1.1, dx: '-6px', opacity: 0.55 },
  { id: 3, x: '22%', y: '84%', size: 3, color: '#22d3ee', duration: 6.8, delay: 2.4, dx: '10px', opacity: 0.75 },
  { id: 4, x: '31%', y: '24%', size: 2, color: '#38bdf8', duration: 9.2, delay: 0.8, dx: '-8px', opacity: 0.45 },
  { id: 5, x: '39%', y: '72%', size: 2.5, color: '#34d399', duration: 7.9, delay: 1.9, dx: '7px', opacity: 0.65 },
  { id: 6, x: '46%', y: '34%', size: 2, color: '#818cf8', duration: 8.3, delay: 0.5, dx: '-5px', opacity: 0.5 },
  { id: 7, x: '52%', y: '82%', size: 3, color: '#22d3ee', duration: 6.9, delay: 3.1, dx: '9px', opacity: 0.7 },
  { id: 8, x: '58%', y: '56%', size: 2, color: '#38bdf8', duration: 7.6, delay: 1.5, dx: '-7px', opacity: 0.6 },
  { id: 9, x: '63%', y: '20%', size: 2.5, color: '#a78bfa', duration: 8.8, delay: 0.3, dx: '6px', opacity: 0.5 },
  { id: 10, x: '71%', y: '76%', size: 2, color: '#34d399', duration: 7.2, delay: 2.2, dx: '-9px', opacity: 0.6 },
  { id: 11, x: '78%', y: '42%', size: 2.5, color: '#22d3ee', duration: 8.1, delay: 1.4, dx: '5px', opacity: 0.55 },
  { id: 12, x: '86%', y: '68%', size: 2, color: '#38bdf8', duration: 9.0, delay: 2.9, dx: '-6px', opacity: 0.48 },
  { id: 13, x: '91%', y: '30%', size: 2.5, color: '#818cf8', duration: 7.7, delay: 0.7, dx: '-8px', opacity: 0.52 },
  { id: 14, x: '12%', y: '38%', size: 2, color: '#22d3ee', duration: 8.4, delay: 3.6, dx: '9px', opacity: 0.5 },
  { id: 15, x: '48%', y: '18%', size: 2.5, color: '#34d399', duration: 7.5, delay: 2.0, dx: '4px', opacity: 0.45 },
  { id: 16, x: '27%', y: '52%', size: 2, color: '#38bdf8', duration: 6.7, delay: 1.0, dx: '-7px', opacity: 0.62 },
  { id: 17, x: '67%', y: '88%', size: 3, color: '#a78bfa', duration: 8.2, delay: 0.4, dx: '7px', opacity: 0.55 },
  { id: 18, x: '82%', y: '86%', size: 2, color: '#22d3ee', duration: 7.1, delay: 2.7, dx: '-5px', opacity: 0.65 },
];

/**
 * Premium futuristic 3D-style holographic legal AI hero visual.
 * Features a floating rotating holographic contract, realistic holographic AI assistant,
 * blue vertical scanning beam, sequential clause highlights, green sweep lines,
 * digital particles, glowing red risk indicator, and final green screened shield.
 *
 * Also supports optional MP4/WebM video playback with autoplay, muted, loop, and playsInline.
 */
export default function HolographicLegalHeroVisual({
  videoSrc = null,
  mp4Src = null,
  webmSrc = null,
  poster = null,
  className = '',
}) {
  const prefersReducedMotion = useReducedMotion();
  const containerRef = useRef(null);
  const [inView, setInView] = useState(true);
  const [isPlaying, setIsPlaying] = useState(!prefersReducedMotion);
  const [phase, setPhase] = useState(prefersReducedMotion ? 5 : 0);
  const [highlightStep, setHighlightStep] = useState(prefersReducedMotion ? 4 : -1);
  const [videoFailed, setVideoFailed] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });

  const resolvedMp4 = mp4Src || (videoSrc && !videoSrc.endsWith('.webm') ? videoSrc : null);
  const resolvedWebm = webmSrc || (videoSrc && videoSrc.endsWith('.webm') ? videoSrc : null);
  const shouldRenderVideo = Boolean((resolvedMp4 || resolvedWebm) && !videoFailed);

  // Sync reduced motion preference
  useEffect(() => {
    if (prefersReducedMotion) {
      setIsPlaying(false);
      setPhase(5);
      setHighlightStep(4);
    }
  }, [prefersReducedMotion]);

  // Pause timers when scrolled out of viewport
  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => setInView(entry.isIntersecting));
      },
      { threshold: 0.15 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Main continuous cinematic phase sequence
  useEffect(() => {
    if (prefersReducedMotion || !isPlaying || !inView || shouldRenderVideo) return undefined;

    const currentDuration = PHASES[phase]?.duration ?? 2400;
    const timer = setTimeout(() => {
      setPhase((prev) => (prev + 1) % PHASES.length);
    }, currentDuration);

    return () => clearTimeout(timer);
  }, [phase, isPlaying, inView, prefersReducedMotion, shouldRenderVideo]);

  // Sequential clause highlight progression
  useEffect(() => {
    if (prefersReducedMotion || shouldRenderVideo) {
      setHighlightStep(4);
      return undefined;
    }

    if (phase === 0) {
      setHighlightStep(-1);
      return undefined;
    }

    if (phase === 1) {
      // Reveal subtle first two highlights as the blue scan beam passes
      const t1 = setTimeout(() => setHighlightStep(0), 650);
      const t2 = setTimeout(() => setHighlightStep(1), 1350);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
      };
    }

    if (phase === 2) {
      // Sequentially lock onto all 4 clauses
      setHighlightStep(0);
      const t1 = setTimeout(() => setHighlightStep(1), 420);
      const t2 = setTimeout(() => setHighlightStep(2), 920);
      const t3 = setTimeout(() => setHighlightStep(3), 1480);
      return () => {
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    }

    // Phases 3, 4, 5 keep all clauses lit
    setHighlightStep(4);
    return undefined;
  }, [phase, prefersReducedMotion, shouldRenderVideo]);

  // Subtle pointer parallax on non-touch desktop hover
  const handlePointerMove = (e) => {
    if (prefersReducedMotion || shouldRenderVideo) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const relX = (e.clientX - rect.left) / rect.width - 0.5;
    const relY = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      x: Math.max(-1, Math.min(1, relY)) * -4.5,
      y: Math.max(-1, Math.min(1, relX)) * 6,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ x: 0, y: 0 });
  };

  const handleSelectPhase = (nextPhase) => {
    setIsPlaying(false);
    setPhase(nextPhase);
  };

  const handleReplay = () => {
    if (prefersReducedMotion) return;
    setPhase(0);
    setHighlightStep(-1);
    setIsPlaying(true);
  };

  const isBlueScanning = phase === 1;
  const isRiskVisible = phase === 3 || prefersReducedMotion;
  const isRiskCompact = phase === 4 || phase === 5;
  const isGreenSweeping = phase === 4;
  const isShieldVisible = phase === 5;

  // Dynamic tether beam accent matching current analysis phase
  const tetherColor = useMemo(() => {
    if (phase === 3) return '#fb7185'; // glowing rose-red
    if (phase === 4 || phase === 5) return '#34d399'; // emerald green
    if (phase === 2) return '#a78bfa'; // violet-purple
    return '#38bdf8'; // electric cyan-blue
  }, [phase]);

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={cn(
        'relative w-full min-h-[360px] sm:min-h-0 aspect-[4/4.2] sm:aspect-[16/11] lg:aspect-[12/10] max-w-[660px] mx-auto rounded-3xl overflow-hidden',
        'bg-[#020617] border border-cyan-400/25 shadow-[0_28px_90px_-24px_rgba(14,165,233,0.42),inset_0_1px_0_rgba(186,230,253,0.14)]',
        'select-none',
        className
      )}
      aria-label="Futuristic holographic AI legal contract analysis visualization"
    >
      {/* Optional Video Playback Mode (MP4/WebM with autoplay, muted, loop, playsInline) */}
      {shouldRenderVideo ? (
        <div className="relative w-full h-full">
          <video
            autoPlay
            muted
            loop
            playsInline
            poster={poster || lenaAssistantImg}
            onError={() => setVideoFailed(true)}
            className="w-full h-full object-cover"
          >
            {resolvedWebm && <source src={resolvedWebm} type="video/webm" />}
            {resolvedMp4 && <source src={resolvedMp4} type="video/mp4" />}
          </video>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#020617]/75 via-transparent to-[#020617]/30" />
        </div>
      ) : (
        <>
          {/* LAYER 1: Deep futuristic navy/black atmospheric chamber */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 70% 58% at 32% 46%, rgba(14,165,233,0.18), transparent 68%), radial-gradient(ellipse 56% 62% at 76% 42%, rgba(124,58,237,0.22), transparent 68%), radial-gradient(ellipse 64% 40% at 50% 94%, rgba(6,182,212,0.18), transparent 72%), linear-gradient(180deg, #020617 0%, #050b21 48%, #01030b 100%)',
            }}
          />

          {/* Subtle green ambient wash during verification & shield phases */}
          <motion.div
            aria-hidden="true"
            animate={{ opacity: phase >= 4 ? 0.85 : 0 }}
            transition={{ duration: 0.9, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 52% 46% at 34% 48%, rgba(16,185,129,0.22), transparent 70%)',
            }}
          />

          {/* Subtle crimson warning ambient pulse during Risk Detection */}
          <motion.div
            aria-hidden="true"
            animate={{ opacity: phase === 3 ? 0.75 : 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 38% 36% at 30% 58%, rgba(244,63,94,0.2), transparent 72%)',
            }}
          />

          {/* Perspective Holographic Floor Grid */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[-18%] bottom-[-2%] h-[42%] opacity-[0.22]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(56,189,248,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.35) 1px, transparent 1px)',
              backgroundSize: '36px 26px',
              transform: 'perspective(380px) rotateX(64deg)',
              transformOrigin: 'center top',
              WebkitMaskImage:
                'radial-gradient(ellipse 68% 82% at 50% 60%, #000 32%, transparent 94%)',
              maskImage:
                'radial-gradient(ellipse 68% 82% at 50% 60%, #000 32%, transparent 94%)',
            }}
          />

          {/* LAYER 2: Orbital Holographic HUD Rings */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 480"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-45"
          >
            <g className={cn(!prefersReducedMotion && 'animate-holo-orbit')} style={{ transformOrigin: '240px 236px' }}>
              <circle
                cx="240"
                cy="236"
                r="176"
                fill="none"
                stroke="rgba(56,189,248,0.22)"
                strokeWidth="1"
                strokeDasharray="6 10"
              />
              <circle
                cx="240"
                cy="60"
                r="3"
                fill="#38bdf8"
              />
            </g>
            <g
              className={cn(!prefersReducedMotion && 'animate-holo-orbit-reverse')}
              style={{ transformOrigin: '240px 236px' }}
            >
              <circle
                cx="240"
                cy="236"
                r="142"
                fill="none"
                stroke="rgba(167,139,250,0.22)"
                strokeWidth="0.9"
                strokeDasharray="24 14 4 14"
              />
              <circle
                cx="382"
                cy="236"
                r="2.4"
                fill="#34d399"
              />
            </g>
          </svg>

          {/* LAYER 3: Subtle Drifting Digital Particles */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {PARTICLES.map((p) => (
              <span
                key={p.id}
                className={cn('absolute rounded-full', !prefersReducedMotion && 'animate-holo-particle')}
                style={{
                  left: p.x,
                  top: p.y,
                  width: p.size,
                  height: p.size,
                  backgroundColor: p.color,
                  boxShadow: `0 0 ${p.size * 3.5}px ${p.color}`,
                  opacity: prefersReducedMotion ? p.opacity * 0.6 : undefined,
                  '--particle-duration': `${p.duration}s`,
                  '--particle-delay': `${p.delay}s`,
                  '--particle-dx': p.dx,
                  '--particle-opacity': p.opacity,
                }}
              />
            ))}
          </div>

          {/* LAYER 4: Realistic Holographic Human AI Assistant (Right Side) */}
          <motion.div
            className="pointer-events-none absolute inset-y-0 right-[-8%] sm:right-[-5%] w-[94%] sm:w-[90%] flex items-end justify-end z-10"
            animate={
              prefersReducedMotion
                ? undefined
                : {
                    y: [0, -5, 0],
                    x: tilt.y * -0.9,
                  }
            }
            transition={{
              y: { duration: 5.8, repeat: Infinity, ease: 'easeInOut' },
              x: { type: 'spring', stiffness: 120, damping: 20 },
            }}
          >
            {/* Volumetric Rim Aura behind assistant */}
            <div
              aria-hidden="true"
              className={cn(
                'absolute right-[10%] top-[12%] w-[52%] h-[68%] rounded-full blur-3xl',
                !prefersReducedMotion && 'animate-lena-glow'
              )}
              style={{
                background:
                  'radial-gradient(circle at 50% 42%, rgba(34,211,238,0.28), rgba(139,92,246,0.22) 52%, transparent 75%)',
              }}
            />

            {/* Photorealistic Holographic AI Image blended seamlessly onto dark chamber */}
            <div className="relative h-[96%] w-full flex items-end justify-end overflow-hidden">
              <img
                src={lenaAssistantImg}
                alt="Holographic Legal Lena AI assistant"
                className="h-full w-auto max-w-none object-contain object-bottom mix-blend-screen holo-assistant-mask opacity-95"
                style={{
                  filter: 'contrast(1.06) saturate(1.12) brightness(1.04)',
                }}
                draggable={false}
              />

              {/* Subtle Holographic Scanline Shimmer sweeping over assistant */}
              {!prefersReducedMotion && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 overflow-hidden mix-blend-screen opacity-20"
                >
                  <div
                    className="w-full h-24 animate-holo-shimmer"
                    style={{
                      background:
                        'linear-gradient(180deg, transparent 0%, rgba(125,211,252,0.5) 50%, transparent 100%)',
                    }}
                  />
                </div>
              )}
            </div>

            {/* Assistant Hologram Pedestal Label */}
            <div className="absolute right-[16%] sm:right-[18%] bottom-[7%] hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/75 border border-cyan-400/35 backdrop-blur-md shadow-[0_0_20px_-6px_rgba(34,211,238,0.6)]">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]" />
              <span className="text-[9px] font-mono font-semibold tracking-wider text-cyan-200 uppercase">
                Lena AI · Co-Pilot
              </span>
            </div>
          </motion.div>

          {/* LAYER 5: Neural Data Tether connecting AI Assistant's Hand to Active Contract */}
          <svg
            aria-hidden="true"
            viewBox="0 0 600 480"
            preserveAspectRatio="xMidYMid slice"
            className="pointer-events-none absolute inset-0 w-full h-full z-20 opacity-70"
          >
            <motion.path
              d="M 412 194 C 362 192, 344 218, 294 226"
              fill="none"
              stroke={tetherColor}
              strokeWidth="1.25"
              strokeDasharray="4 6"
              className={cn(!prefersReducedMotion && 'animate-holo-dash')}
              animate={{ opacity: phase >= 1 ? 0.85 : 0.25 }}
              transition={{ duration: 0.45 }}
            />
            <motion.circle
              cx="412"
              cy="194"
              r="3.2"
              fill={tetherColor}
              animate={{
                opacity: phase >= 1 ? [0.55, 1, 0.55] : 0.35,
                scale: phase >= 1 ? [0.9, 1.35, 0.9] : 1,
              }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                filter: `drop-shadow(0 0 6px ${tetherColor})`,
              }}
            />
            <motion.circle
              cx="294"
              cy="226"
              r="2.6"
              fill={tetherColor}
              animate={{ opacity: phase >= 1 ? 0.9 : 0.2 }}
              style={{
                filter: `drop-shadow(0 0 5px ${tetherColor})`,
              }}
            />
          </svg>

          {/* LAYER 6: Floating Rotating 3D Holographic Legal Contract (Left-Center) */}
          <div className="perspective-1200 absolute left-[4%] sm:left-[6%] top-[14%] sm:top-[11%] w-[61%] sm:w-[50%] max-w-[320px] z-20">
            {/* Soft Holographic Floor Projection under Contract */}
            <div
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 w-[88%] h-8 rounded-[100%] blur-md',
                !prefersReducedMotion && 'animate-holo-ring'
              )}
              style={{
                background:
                  phase >= 4
                    ? 'radial-gradient(ellipse at center, rgba(16,185,129,0.52), transparent 72%)'
                    : phase === 3
                    ? 'radial-gradient(ellipse at center, rgba(244,63,94,0.46), transparent 72%)'
                    : 'radial-gradient(ellipse at center, rgba(14,165,233,0.52), transparent 72%)',
              }}
            />

            <motion.div
              className="preserve-3d relative"
              animate={
                prefersReducedMotion
                  ? { rotateY: 11, rotateX: 3 }
                  : {
                      y: [0, -8, 0],
                      rotateY: [10 + tilt.y, 15 + tilt.y, 7 + tilt.y, 10 + tilt.y],
                      rotateX: [4 + tilt.x, 2 + tilt.x, 6 + tilt.x, 4 + tilt.x],
                    }
              }
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : {
                      y: { duration: 6.2, repeat: Infinity, ease: 'easeInOut' },
                      rotateY: { duration: 11, repeat: Infinity, ease: 'easeInOut' },
                      rotateX: { duration: 9, repeat: Infinity, ease: 'easeInOut' },
                    }
              }
            >
              {/* Back 3D Glass Slab Layers for Physical Hologram Thickness */}
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-2xl border border-indigo-400/20 bg-indigo-950/30"
                style={{ transform: 'translateZ(-22px) translateX(-10px) translateY(8px)' }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-2xl border border-cyan-400/25 bg-sky-950/35"
                style={{ transform: 'translateZ(-11px) translateX(-5px) translateY(4px)' }}
              />

              {/* Primary Front Holographic Legal Contract Surface */}
              <div
                className={cn(
                  'relative overflow-hidden rounded-2xl border p-3 sm:p-4 backdrop-blur-xl transition-colors duration-700',
                  phase >= 4
                    ? 'bg-[#041418]/85 border-emerald-400/55 shadow-[0_22px_60px_-18px_rgba(16,185,129,0.52),inset_0_0_24px_rgba(16,185,129,0.12)]'
                    : phase === 3
                    ? 'bg-[#0b0d20]/88 border-rose-400/50 shadow-[0_22px_60px_-18px_rgba(244,63,94,0.44),inset_0_0_24px_rgba(56,189,248,0.1)]'
                    : 'bg-[#060f26]/86 border-cyan-400/45 shadow-[0_22px_60px_-18px_rgba(14,165,233,0.5),inset_0_0_24px_rgba(56,189,248,0.12)]'
                )}
              >
                {/* Internal subtle cyber blueprint grid */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-[0.09]"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(56,189,248,0.8) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.8) 1px, transparent 1px)',
                    backgroundSize: '18px 18px',
                  }}
                />

                {/* Top Contract Header */}
                <div className="relative z-10 flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-cyan-400/20">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-lg bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
                      <FileText className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] sm:text-[10px] font-bold tracking-wider uppercase text-cyan-100 truncate">
                        Master Contract
                      </p>
                      <p className="text-[8px] font-mono text-cyan-300/75 truncate">
                        REF · ICA-1872/2026
                      </p>
                    </div>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 px-1.5 py-0.5 rounded text-[7px] sm:text-[8px] font-mono font-semibold uppercase tracking-wide border transition-colors',
                      phase >= 4
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/45'
                        : phase === 3
                        ? 'bg-rose-500/20 text-rose-300 border-rose-400/45'
                        : 'bg-sky-500/15 text-sky-300 border-sky-400/35'
                    )}
                  >
                    {phase >= 5 ? 'Screened' : phase === 4 ? 'Verifying' : phase === 3 ? 'Flagged' : 'Scanning'}
                  </span>
                </div>

                {/* Abstract Legal Preamble Bars */}
                <div className="relative z-10 space-y-1 mb-2.5 opacity-60">
                  <div className="h-1 w-full rounded-full bg-gradient-to-r from-cyan-300/45 via-sky-300/25 to-transparent" />
                  <div className="h-1 w-4/5 rounded-full bg-gradient-to-r from-cyan-300/30 to-transparent" />
                </div>

                {/* Sequential Highlightable Contract Clauses */}
                <div className="relative z-10 space-y-2">
                  {CONTRACT_CLAUSES.map((clause, idx) => {
                    const isLit = highlightStep >= idx;
                    const isCriticalRisk = clause.isRisk && phase >= 3;
                    const isVerifiedSafe = !clause.isRisk && phase >= 4;

                    return (
                      <motion.div
                        key={clause.id}
                        animate={{
                          scale: isLit && phase === 2 && highlightStep === idx ? 1.02 : 1,
                        }}
                        transition={{ duration: 0.28 }}
                        className={cn(
                          'relative rounded-lg border px-2 py-1.5 transition-all duration-500',
                          isCriticalRisk
                            ? 'bg-rose-500/18 border-rose-400/75 shadow-[0_0_18px_-4px_rgba(244,63,94,0.75)]'
                            : isVerifiedSafe
                            ? 'bg-emerald-500/14 border-emerald-400/55 shadow-[0_0_16px_-5px_rgba(16,185,129,0.55)]'
                            : isLit
                            ? 'bg-cyan-500/16 border-cyan-300/65 shadow-[0_0_16px_-5px_rgba(56,189,248,0.65)]'
                            : 'bg-slate-900/55 border-slate-700/50'
                        )}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={cn(
                                'shrink-0 text-[7px] sm:text-[8px] font-mono font-bold px-1 py-0.5 rounded',
                                isCriticalRisk
                                  ? 'bg-rose-500/25 text-rose-200'
                                  : isVerifiedSafe
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : isLit
                                  ? 'bg-cyan-500/25 text-cyan-200'
                                  : 'bg-slate-800 text-slate-400'
                              )}
                            >
                              {clause.ref}
                            </span>
                            <span className="text-[8.5px] sm:text-[9.5px] font-semibold text-slate-100 truncate">
                              {clause.title}
                            </span>
                          </div>
                          {isCriticalRisk ? (
                            <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0 drop-shadow-[0_0_6px_rgba(251,113,133,0.9)]" />
                          ) : isVerifiedSafe ? (
                            <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : isLit ? (
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 shadow-[0_0_6px_#67e8f9] shrink-0" />
                          ) : null}
                        </div>

                        {/* Simulated Contract Text Lines */}
                        <div className="mt-1 space-y-1">
                          {clause.lineWidths.map((w, lIdx) => (
                            <div
                              key={lIdx}
                              className={cn(
                                'h-0.5 rounded-full transition-colors duration-500',
                                w,
                                isCriticalRisk
                                  ? 'bg-rose-300/60'
                                  : isVerifiedSafe
                                  ? 'bg-emerald-300/50'
                                  : isLit
                                  ? 'bg-cyan-200/55'
                                  : 'bg-slate-600/40'
                              )}
                            />
                          ))}
                        </div>
                        {isLit && (
                          <div className="hidden sm:block mt-1 text-[7px] font-mono tracking-wide uppercase truncate text-slate-300/80">
                            {clause.meta}
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>

                {/* Vertical Glowing BLUE Scanning Beam (Active in Phase 1) */}
                <AnimatePresence>
                  {isBlueScanning && !prefersReducedMotion && (
                    <motion.div
                      key="blue-scan-beam"
                      aria-hidden="true"
                      initial={{ top: '-12%', opacity: 0 }}
                      animate={{ top: ['-10%', '96%', '2%'], opacity: [0, 1, 1, 0.85] }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 2.5, ease: [0.42, 0, 0.58, 1] }}
                      className="pointer-events-none absolute inset-x-0 z-30 h-16"
                    >
                      <div
                        className="absolute inset-x-0 top-0 h-12"
                        style={{
                          background:
                            'linear-gradient(180deg, rgba(14,165,233,0) 0%, rgba(56,189,248,0.22) 65%, rgba(125,211,252,0.52) 100%)',
                        }}
                      />
                      <div className="absolute inset-x-0 top-12 h-[2px] bg-gradient-to-r from-transparent via-cyan-200 to-transparent shadow-[0_0_16px_4px_rgba(56,189,248,0.95)]" />
                      <div className="absolute inset-x-0 top-12 h-6 bg-gradient-to-b from-sky-400/30 to-transparent" />
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Horizontal GREEN Scanning Lines (Active in Phase 4) */}
                <AnimatePresence>
                  {isGreenSweeping && !prefersReducedMotion && (
                    <motion.div
                      key="green-sweep-layer"
                      aria-hidden="true"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.35 }}
                      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
                    >
                      {/* Faint emerald verification matrix trace */}
                      <div
                        className="absolute inset-0 opacity-20"
                        style={{
                          backgroundImage:
                            'repeating-linear-gradient(90deg, rgba(52,211,153,0.45) 0px, rgba(52,211,153,0.45) 1px, transparent 1px, transparent 22px)',
                        }}
                      />
                      {[0, 0.38, 0.76].map((delay, i) => (
                        <motion.div
                          key={i}
                          initial={{ top: '-12%', opacity: 0 }}
                          animate={{ top: ['-10%', '102%'], opacity: [0, 1, 1, 0] }}
                          transition={{
                            duration: 1.4,
                            delay,
                            ease: 'easeInOut',
                            repeat: 1,
                          }}
                          className="absolute inset-x-0 h-10"
                        >
                          <div className="h-[1.5px] w-full bg-gradient-to-r from-transparent via-emerald-300 to-transparent shadow-[0_0_14px_3px_rgba(52,211,153,0.95)]" />
                          <div className="h-7 w-full bg-gradient-to-b from-emerald-400/24 to-transparent" />
                        </motion.div>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Final GREEN SHIELD Screened Overlay (Phase 5) */}
                <AnimatePresence>
                  {isShieldVisible && (
                    <motion.div
                      key="green-shield-overlay"
                      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.45 }}
                      className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#021712]/72 backdrop-blur-[3px] p-3 text-center"
                    >
                      <motion.div
                        initial={prefersReducedMotion ? { scale: 1 } : { scale: 0.72, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 220, damping: 18 }}
                        className="relative flex items-center justify-center mb-2.5"
                      >
                        {/* Pulsing Emerald Halo Ring */}
                        <motion.div
                          aria-hidden="true"
                          animate={
                            prefersReducedMotion
                              ? undefined
                              : { scale: [1, 1.38], opacity: [0.65, 0] }
                          }
                          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                          className="absolute w-16 h-16 sm:w-20 sm:h-20 rounded-full border border-emerald-400/70"
                        />
                        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-emerald-500/15 border border-emerald-400/55 shadow-[0_0_38px_rgba(16,185,129,0.65)] flex items-center justify-center">
                          <svg viewBox="0 0 64 64" className="w-10 h-10 sm:w-12 sm:h-12">
                            <motion.path
                              d="M32 6 L54 15 V31 C54 45 44 54 32 58 C20 54 10 45 10 31 V15 Z"
                              fill="rgba(16,185,129,0.2)"
                              stroke="#34d399"
                              strokeWidth="3"
                              strokeLinejoin="round"
                              initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                              animate={{ pathLength: 1 }}
                              transition={{ duration: 0.7, ease: 'easeOut' }}
                            />
                            <motion.path
                              d="M22 33 L29 40 L43 24"
                              fill="none"
                              stroke="#a7f3d0"
                              strokeWidth="3.6"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              initial={prefersReducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                              animate={{ pathLength: 1 }}
                              transition={{ duration: 0.45, delay: 0.45, ease: 'easeOut' }}
                            />
                          </svg>
                        </div>
                      </motion.div>

                      <p className="text-[11px] sm:text-xs font-extrabold tracking-wider uppercase text-emerald-200 drop-shadow-[0_0_12px_rgba(52,211,153,0.6)]">
                        Document Screened
                      </p>
                      <p className="mt-0.5 text-[8.5px] sm:text-[9.5px] font-mono text-emerald-300/85">
                        4 Clauses Audited · 1 Risk Flagged
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>

            {/* Floating Glowing RED Risk Detection Indicator Callout (Phase 3 prominent, compact in 4-5) */}
            <AnimatePresence>
              {(isRiskVisible || isRiskCompact) && (
                <motion.div
                  key="risk-indicator-callout"
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 10, scale: 0.9 }}
                  animate={{
                    opacity: isRiskCompact ? 0.9 : 1,
                    y: 0,
                    scale: isRiskCompact ? 0.92 : 1,
                  }}
                  exit={{ opacity: 0, y: 8, scale: 0.92 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                  className={cn(
                    'absolute -bottom-11 sm:-bottom-10 left-1 sm:left-3 z-30 flex items-center gap-2 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 border backdrop-blur-xl',
                    isRiskCompact
                      ? 'bg-[#190910]/85 border-rose-500/45 shadow-[0_12px_30px_-10px_rgba(244,63,94,0.45)]'
                      : 'bg-[#20070f]/92 border-rose-400/75 shadow-[0_0_28px_-4px_rgba(244,63,94,0.85)]'
                  )}
                >
                  <div className="relative flex items-center justify-center shrink-0">
                    {!prefersReducedMotion && phase === 3 && (
                      <motion.span
                        aria-hidden="true"
                        animate={{ scale: [1, 1.8], opacity: [0.8, 0] }}
                        transition={{ duration: 1.2, repeat: Infinity }}
                        className="absolute inset-0 rounded-full bg-rose-500/50"
                      />
                    )}
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-rose-500/25 border border-rose-400/60 flex items-center justify-center text-rose-300">
                      <AlertTriangle className="w-3.5 h-3.5 sm:w-4 sm:h-4 drop-shadow-[0_0_6px_rgba(251,113,133,0.95)]" />
                    </div>
                  </div>
                  <div className="min-w-0 leading-tight">
                    <p className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-rose-200 whitespace-nowrap">
                      Risk Detected
                    </p>
                    <p className="text-[8px] sm:text-[9px] font-mono text-rose-300/85 whitespace-nowrap">
                      Sec. 27 Non-Compete
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* LAYER 7: Minimal Futuristic HUD Corner Reticles & Top Micro Telemetry */}
          <div aria-hidden="true" className="pointer-events-none absolute top-3 left-3 w-4 h-4 border-t border-l border-cyan-400/50 rounded-tl" />
          <div aria-hidden="true" className="pointer-events-none absolute top-3 right-3 w-4 h-4 border-t border-r border-cyan-400/50 rounded-tr" />
          <div aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 w-4 h-4 border-b border-l border-cyan-400/40 rounded-bl" />
          <div aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 w-4 h-4 border-b border-r border-cyan-400/40 rounded-br" />

          <div className="relative z-30 flex items-center justify-between px-4 sm:px-5 pt-3.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/70 border border-cyan-400/25 backdrop-blur-md">
              <ScanLine className="w-3 h-3 text-cyan-300" />
              <span className="text-[9px] sm:text-[10px] font-mono font-semibold tracking-wider text-cyan-100 uppercase">
                {PHASES[phase]?.label}
              </span>
            </div>

            <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-950/65 border border-slate-700/70 backdrop-blur-md">
              <Lock className="w-2.5 h-2.5 text-emerald-400" />
              <span className="text-[9px] font-mono tracking-wider text-slate-300 uppercase">
                Local Engine
              </span>
            </div>
          </div>

          {/* Discreet Interactive Phase Scrubber / Playback Control Bar */}
          <div className="absolute bottom-3 left-4 z-30 flex items-center gap-2 px-2.5 py-1.5 rounded-full bg-slate-950/75 border border-slate-800/90 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              disabled={prefersReducedMotion}
              className="text-cyan-300 hover:text-white disabled:opacity-40 transition-colors"
              title={isPlaying ? 'Pause animation' : 'Play animation'}
              aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
            >
              {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>

            <div className="flex items-center gap-1.5 px-1">
              {PHASES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPhase(p.id)}
                  title={p.label}
                  aria-label={`Jump to ${p.label}`}
                  className={cn(
                    'h-1.5 rounded-full transition-all duration-300',
                    phase === p.id ? `w-4 ${p.dotClass} shadow-[0_0_8px_currentColor]` : 'w-1.5 bg-slate-600/80 hover:bg-slate-400'
                  )}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={handleReplay}
              disabled={prefersReducedMotion}
              className="text-slate-300 hover:text-cyan-300 disabled:opacity-40 transition-colors"
              title="Replay holographic scan"
              aria-label="Replay holographic scan"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
