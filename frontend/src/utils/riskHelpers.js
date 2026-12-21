import { AlertTriangle, AlertCircle, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';

export const RISK_LEVELS = {
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
};

export function getRiskLevelFromScore(score) {
  const num = Number(score) || 0;
  if (num > 60) return RISK_LEVELS.HIGH;
  if (num > 30) return RISK_LEVELS.MEDIUM;
  return RISK_LEVELS.LOW;
}

export function getRiskColorClasses(level, variant = 'badge') {
  const norm = (level || '').toLowerCase();
  
  if (variant === 'badge') {
    switch (norm) {
      case 'high':
        return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60';
      case 'medium':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60';
      case 'low':
      default:
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60';
    }
  }

  if (variant === 'text') {
    switch (norm) {
      case 'high':
        return 'text-rose-600 dark:text-rose-400';
      case 'medium':
        return 'text-amber-600 dark:text-amber-400';
      case 'low':
      default:
        return 'text-emerald-600 dark:text-emerald-400';
    }
  }

  if (variant === 'border') {
    switch (norm) {
      case 'high':
        return 'border-rose-300 dark:border-rose-800';
      case 'medium':
        return 'border-amber-300 dark:border-amber-800';
      case 'low':
      default:
        return 'border-emerald-300 dark:border-emerald-800';
    }
  }

  if (variant === 'card-glow') {
    switch (norm) {
      case 'high':
        return 'hover:border-rose-300 dark:hover:border-rose-800 hover:shadow-rose-500/5';
      case 'medium':
        return 'hover:border-amber-300 dark:hover:border-amber-800 hover:shadow-amber-500/5';
      case 'low':
      default:
        return 'hover:border-emerald-300 dark:hover:border-emerald-800 hover:shadow-emerald-500/5';
    }
  }

  return '';
}

export function getRiskIcon(level) {
  const norm = (level || '').toLowerCase();
  switch (norm) {
    case 'high':
      return ShieldAlert;
    case 'medium':
      return AlertTriangle;
    case 'low':
    default:
      return ShieldCheck;
  }
}

export function getRiskLabel(level) {
  const norm = (level || '').toLowerCase();
  switch (norm) {
    case 'high':
      return 'High Risk';
    case 'medium':
      return 'Medium Risk';
    case 'low':
    default:
      return 'Low Risk';
  }
}

export function getScoreCategory(score) {
  const num = Number(score) || 0;
  if (num > 60) {
    return {
      label: 'Potential Legal Risk (High)',
      desc: 'Significant exposure detected. Automated screening indicator highlights provisions that require legal review.',
    };
  }
  if (num > 30) {
    return {
      label: 'Requires Legal Review (Medium)',
      desc: 'Notable contractual asymmetries or ambiguities identified for closer counsel examination.',
    };
  }
  return {
    label: 'Standard & Balanced (Low)',
    desc: 'Provisions largely align with standard commercial drafting practices with low risk exposure.',
  };
}
