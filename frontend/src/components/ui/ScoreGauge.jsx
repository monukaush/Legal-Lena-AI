import React from 'react';
import { motion } from 'motion/react';
import { cn } from '../../utils/cn';
import { getRiskLevelFromScore, getScoreCategory } from '../../utils/riskHelpers';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { AnimatedNumber } from '../motion/MotionPrimitives';

export default function ScoreGauge({ score = 0, size = 180, strokeWidth = 14, className = '', showCategory = true }) {
  const prefersReducedMotion = useReducedMotion();
  const clampedScore = Math.min(100, Math.max(0, Number(score) || 0));
  const level = getRiskLevelFromScore(clampedScore);
  const category = getScoreCategory(clampedScore);

  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  // Semi-circle arc or 270 degree gauge: let's use a 240 degree gauge or full circle
  // A 240-degree arc feels very professional for legal risk meters!
  const strokeDashoffset = circumference - (clampedScore / 100) * circumference;

  let colorStroke = '#10b981'; // emerald
  let colorGlow = 'rgba(16, 185, 129, 0.2)';
  let textColor = 'text-emerald-600 dark:text-emerald-400';

  if (clampedScore > 60) {
    colorStroke = '#f43f5e'; // rose red
    colorGlow = 'rgba(244, 63, 94, 0.25)';
    textColor = 'text-rose-600 dark:text-rose-400';
  } else if (clampedScore > 30) {
    colorStroke = '#f59e0b'; // amber
    colorGlow = 'rgba(245, 158, 11, 0.25)';
    textColor = 'text-amber-600 dark:text-amber-400';
  }

  return (
    <div className={cn('flex flex-col items-center justify-center text-center', className)}>
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        {/* Subtle severity ambient aura */}
        <div
          aria-hidden="true"
          className="absolute inset-3 rounded-full blur-xl pointer-events-none opacity-60"
          style={{ background: colorGlow }}
        />

        <svg width={size} height={size} className="relative rotate-[-90deg]">
          {/* Background Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={strokeWidth}
            className="stroke-slate-200 dark:stroke-slate-800"
            fill="none"
          />
          {/* Animated Score Stroke */}
          <motion.circle
            key={clampedScore}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={strokeWidth}
            stroke={colorStroke}
            fill="none"
            strokeDasharray={circumference}
            initial={prefersReducedMotion ? { strokeDashoffset } : { strokeDashoffset: circumference }}
            animate={{ strokeDashoffset }}
            transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 6px ${colorGlow})`,
            }}
          />
        </svg>

        {/* Center content */}
        <div className="absolute flex flex-col items-center justify-center">
          <span className={cn('text-4xl font-extrabold tracking-tight font-mono', textColor)}>
            <AnimatedNumber value={clampedScore} duration={850} />
          </span>
          <span className="text-xs font-semibold text-slate-400 uppercase tracking-widest mt-0.5">
            / 100 Risk
          </span>
        </div>
      </div>

      {showCategory && (
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.15 }}
          className="mt-3 max-w-[240px]"
        >
          <span
            className={cn(
              'inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide mb-1',
              level === 'high'
                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                : level === 'medium'
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
            )}
          >
            {category.label}
          </span>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {category.desc}
          </p>
        </motion.div>
      )}
    </div>
  );
}
