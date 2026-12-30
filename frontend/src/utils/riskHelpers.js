import { AlertTriangle, ShieldAlert, ShieldCheck, Info } from 'lucide-react';

export const RISK_LEVELS = {
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
  NOT_APPLICABLE: 'not_applicable',
  UNSCORED: 'unscored',
};

export function getRiskLevelFromScore(score) {
  if (score === null || score === undefined || score === '') return RISK_LEVELS.NOT_APPLICABLE;
  const num = Number(score);
  if (!Number.isFinite(num)) return RISK_LEVELS.NOT_APPLICABLE;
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
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60';
      case 'not_applicable':
      case 'unscored':
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700';
    }
  }

  if (variant === 'text') {
    switch (norm) {
      case 'high':
        return 'text-rose-600 dark:text-rose-400';
      case 'medium':
        return 'text-amber-600 dark:text-amber-400';
      case 'low':
        return 'text-emerald-600 dark:text-emerald-400';
      case 'not_applicable':
      case 'unscored':
      default:
        return 'text-slate-600 dark:text-slate-400';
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
      return ShieldCheck;
    case 'not_applicable':
    case 'unscored':
    default:
      return Info;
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
      return 'Low Risk';
    case 'not_applicable':
      return 'Not Applicable';
    case 'unscored':
    default:
      return 'Unscored';
  }
}

export function getScoreCategory(score) {
  if (score === null || score === undefined || score === '') {
    return {
      label: 'Risk Score Not Applicable',
      desc: 'No contractual risk score was computed for this document.',
    };
  }
  const num = Number(score);
  if (!Number.isFinite(num)) {
    return {
      label: 'Risk Score Not Applicable',
      desc: 'No contractual risk score was computed for this document.',
    };
  }
  if (num > 60) {
    return {
      label: 'High Screening Risk',
      desc: 'Significant potential contractual exposure signals flagged. Consider review by qualified legal counsel.',
    };
  }
  if (num > 30) {
    return {
      label: 'Medium Screening Risk',
      desc: 'Notable potential risks, ambiguities, or missing protections flagged for closer legal review.',
    };
  }
  return {
    label: 'Low Screening Risk',
    desc: 'Few potential risk signals detected during automated screening. Preliminary review only — not legal advice.',
  };
}
