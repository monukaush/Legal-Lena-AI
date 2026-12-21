/**
 * Authentication & Profile Service (Demo Mode + Future JWT / Django REST Interface)
 */

import { API_CONFIG, STORAGE_KEYS } from './apiConfig';

const DEFAULT_DEMO_USER = {
  id: 'usr-advocate-01',
  name: 'Adv. Priya Deshmukh',
  email: 'priya.legal@mumbai-bar.in',
  organization: 'Deshmukh & Associates Legal LLP',
  role: 'Advocate & Corporate Counsel',
  barId: 'MAH/4821/2018',
  initials: 'PD',
  avatarBg: 'bg-indigo-600',
};

export function computeInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'LL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getSavedUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.authUser);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        organization: 'Legal Practice',
        ...parsed,
      };
    }
  } catch (err) {
    console.warn('Failed to parse auth user:', err);
  }
  return DEFAULT_DEMO_USER;
}

export function persistUser(user) {
  try {
    if (user) {
      localStorage.setItem(STORAGE_KEYS.authUser, JSON.stringify(user));
    } else {
      localStorage.removeItem(STORAGE_KEYS.authUser);
    }
  } catch (err) {
    console.warn('LocalStorage error saving auth state:', err);
  }
}

export async function loginDemo(email, password) {
  await new Promise((res) => setTimeout(res, 400));
  if (!email || !password) {
    throw new Error('Please provide both email and password.');
  }

  const userName = email.split('@')[0];
  const formattedName = userName.charAt(0).toUpperCase() + userName.slice(1);
  const name = formattedName.toLowerCase().includes('priya')
    ? 'Adv. Priya Deshmukh'
    : `${formattedName} (Legal)`;

  const loggedUser = {
    id: 'usr-' + Date.now(),
    name,
    email,
    organization: 'Independent Legal Practice',
    role: 'Corporate Legal Advisor',
    barId: '',
    initials: computeInitials(name),
    avatarBg: 'bg-indigo-600',
  };

  persistUser(loggedUser);
  return loggedUser;
}

export async function signupDemo({ name, email, password, role = 'Founder / Business Lead', organization = 'Independent Practice' }) {
  await new Promise((res) => setTimeout(res, 450));
  if (!name || !email || !password) {
    throw new Error('Please fill in all mandatory fields.');
  }

  const newUser = {
    id: 'usr-' + Date.now(),
    name: name.trim(),
    email: email.trim(),
    organization: organization.trim() || 'Independent Practice',
    role,
    barId: '',
    initials: computeInitials(name),
    avatarBg: 'bg-amber-600',
  };

  persistUser(newUser);
  return newUser;
}

export function getDemoPersona(persona = 'Advocate') {
  if (persona === 'Advocate') {
    return {
      id: 'usr-adv-demo',
      name: 'Adv. Priya Deshmukh',
      email: 'priya.legal@mumbai-bar.in',
      organization: 'Deshmukh & Associates Legal LLP',
      role: 'Advocate & High Court Practitioner',
      barId: 'MAH/4821/2018',
      initials: 'PD',
      avatarBg: 'bg-indigo-700',
    };
  }
  return {
    id: 'usr-founder-demo',
    name: 'Rohit Kulkarni',
    email: 'rohit@techcraft.in',
    organization: 'TechCraft Technologies Pvt. Ltd.',
    role: 'Startup Founder & CEO',
    barId: '',
    initials: 'RK',
    avatarBg: 'bg-amber-600',
  };
}

export async function requestPasswordResetDemo(email) {
  await new Promise((res) => setTimeout(res, 500));
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || !emailRegex.test(email.trim())) {
    throw new Error('Please enter a valid registered email address.');
  }
  return {
    success: true,
    email: email.trim(),
    isDemo: true,
    message:
      'Demo password reset confirmation generated. In production with Django REST Framework, a reset link will be sent to your inbox.',
  };
}

export function updateProfileDemo(currentUser, updates) {
  const updated = {
    ...currentUser,
    ...updates,
    initials: computeInitials(updates.name ?? currentUser?.name ?? 'LL'),
  };
  persistUser(updated);
  return updated;
}

/**
 * Future JWT / Django REST Framework Authentication Interface
 */
export const futureJwtAuthProvider = {
  isConfigured() {
    return !API_CONFIG.isDemoMode;
  },
  async loginWithJwt(email, password) {
    if (API_CONFIG.isDemoMode) {
      throw new Error('Backend JWT endpoint not configured.');
    }
    const res = await fetch(`${API_CONFIG.baseUrl}${API_CONFIG.endpoints.auth.login}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) throw new Error('Invalid credentials');
    return res.json();
  },
};
