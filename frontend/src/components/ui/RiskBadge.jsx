import React from 'react';
import { motion } from 'motion/react';
import { getRiskColorClasses, getRiskIcon, getRiskLabel } from '../../utils/riskHelpers';
import { cn } from '../../utils/cn';

export default function RiskBadge({ level = 'low', size = 'md', className = '', showIcon = true }) {
  const norm = (level || 'low').toLowerCase();
  const Icon = getRiskIcon(norm);
  const label = getRiskLabel(norm);
  const colorClasses = getRiskColorClasses(norm, 'badge');

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-1 gap-1.5 font-medium',
    lg: 'text-sm px-3 py-1.5 gap-2 font-semibold',
  }[size] || 'text-xs px-2.5 py-1 gap-1.5 font-medium';

  const iconSize = {
    sm: 'w-3 h-3',
    md: 'w-3.5 h-3.5',
    lg: 'w-4 h-4',
  }[size] || 'w-3.5 h-3.5';

  return (
    <motion.span
      initial={{ opacity: 0.75, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className={cn(
        'inline-flex items-center rounded-full border transition-colors select-none',
        colorClasses,
        sizeClasses,
        className
      )}
      role="status"
      aria-label={`Risk Level: ${label}`}
    >
      {showIcon && <Icon className={cn(iconSize, 'shrink-0')} aria-hidden="true" />}
      <span>{label}</span>
    </motion.span>
  );
}
