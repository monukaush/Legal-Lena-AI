import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../../utils/cn';
import { useReducedMotion } from '../../hooks/useReducedMotion';

/**
 * IntersectionObserver-driven reveal container.
 * Animates once when scrolled into view and respects prefers-reduced-motion.
 */
export function Reveal({
  children,
  className = '',
  delay = 0,
  direction = 'up',
  once = true,
}) {
  const ref = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const [visible, setVisible] = useState(prefersReducedMotion);

  useEffect(() => {
    if (prefersReducedMotion) {
      setVisible(true);
      return undefined;
    }

    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setVisible(true);
            if (once) observer.unobserve(entry.target);
          } else if (!once) {
            setVisible(false);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [once, prefersReducedMotion]);

  const hiddenTransform = {
    up: 'translate-y-4',
    down: '-translate-y-4',
    left: 'translate-x-4',
    right: '-translate-x-4',
    none: '',
  }[direction] || 'translate-y-4';

  return (
    <div
      ref={ref}
      style={{ transitionDelay: prefersReducedMotion ? '0ms' : `${delay}ms` }}
      className={cn(
        prefersReducedMotion
          ? 'opacity-100'
          : 'transition-[opacity,transform] duration-600 ease-out will-change-[opacity,transform]',
        visible ? 'opacity-100 translate-x-0 translate-y-0' : `opacity-0 ${hiddenTransform}`,
        className
      )}
    >
      {children}
    </div>
  );
}

/**
 * Smooth numeric count-up using requestAnimationFrame.
 * Displays the target value immediately when prefers-reduced-motion is enabled.
 */
export function AnimatedNumber({
  value = 0,
  duration = 900,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}) {
  const prefersReducedMotion = useReducedMotion();
  const target = Number(value) || 0;
  const [displayValue, setDisplayValue] = useState(prefersReducedMotion ? target : 0);
  const previousRef = useRef(prefersReducedMotion ? target : 0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayValue(target);
      previousRef.current = target;
      return undefined;
    }

    const startValue = previousRef.current;
    const delta = target - startValue;
    if (delta === 0) {
      setDisplayValue(target);
      return undefined;
    }

    let frameId = null;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Cubic ease-out for crisp SaaS deceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startValue + delta * eased;
      setDisplayValue(current);

      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        previousRef.current = target;
        setDisplayValue(target);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      if (frameId !== null) cancelAnimationFrame(frameId);
    };
  }, [target, duration, prefersReducedMotion]);

  const formatted =
    decimals > 0 ? displayValue.toFixed(decimals) : Math.round(displayValue).toLocaleString('en-IN');

  return (
    <span className={className}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Smooth height + opacity collapsible container powered by Motion for React.
 */
export function ExpandableContent({ isOpen, children, className = '' }) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return isOpen ? <div className={className}>{children}</div> : null;
  }

  return (
    <AnimatePresence initial={false}>
      {isOpen && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: 'auto', opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          className={cn('overflow-hidden', className)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Lightweight staggered fade-slide wrapper for cards and list findings.
 */
export function MotionFadeItem({ children, index = 0, className = '' }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.32,
        delay: Math.min(index, 8) * 0.045,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
