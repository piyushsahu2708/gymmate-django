import api from '../api';

const BRANDING_STORAGE_KEY = 'gymmate_active_branding';

export function slugifyGymName(name = '') {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function resolveLogoUrl(gymOrObj) {
  if (!gymOrObj) return null;
  return (
    gymOrObj.logo_url ||
    gymOrObj.logo ||
    gymOrObj.gym?.logo_url ||
    gymOrObj.gym?.logo ||
    null
  );
}

export function getStoredBranding() {
  try {
    const raw = localStorage.getItem(BRANDING_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch {
    // ignore storage errors
  }

  try {
    const userRaw = localStorage.getItem('user');
    if (userRaw) {
      const u = JSON.parse(userRaw);
      if (u?.gym_id || u?.gym_name) {
        return {
          gym_id: u.gym_id,
          gym_name: u.gym_name,
          logo_url: u.logo_url || null,
        };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

function upsertLink(rel, href, extraAttrs = {}) {
  if (typeof document === 'undefined' || !href) return;
  let el = document.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
  Object.entries(extraAttrs).forEach(([k, v]) => el.setAttribute(k, v));
}

export function applyGymBranding(gymData) {
  if (!gymData || typeof document === 'undefined') return;

  const gymId = gymData.gym_id ?? gymData.id ?? '';
  const gymName = String(gymData.gym_name || gymData.name || '').trim();
  const logoUrl = resolveLogoUrl(gymData);
  const slug = slugifyGymName(gymName);

  const payload = {
    gym_id: gymId,
    gym_name: gymName,
    slug,
    logo_url: logoUrl,
    updated_at: Date.now(),
  };

  try {
    localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore
  }

  if (gymName) {
    document.title = `${gymName} — Gym Management`;
  }

  const baseUrl = (api.defaults?.baseURL || '').replace(/\/+$/, '');
  if (gymId && baseUrl) {
    const ver = encodeURIComponent(String(logoUrl || gymName || '1').slice(-24));
    upsertLink('manifest', `${baseUrl}/pwa/${gymId}/manifest.json?v=${ver}`);
    upsertLink('apple-touch-icon', `${baseUrl}/pwa/${gymId}/icon/180.png?v=${ver}`, {
      sizes: '180x180',
    });
    upsertLink('icon', `${baseUrl}/pwa/${gymId}/icon/192.png?v=${ver}`, {
      type: 'image/png',
      sizes: '192x192',
    });
  }
}

export async function loadTenantBrandingFromUrl() {
  if (typeof window === 'undefined') return null;

  const params = new URLSearchParams(window.location.search);
  const qGymId = params.get('gym_id');
  const qSlug = params.get('gym') || params.get('slug');

  // Subdomain support: e.g. ironfitness.gymmate.in
  const host = window.location.hostname || '';
  const parts = host.split('.');
  let subSlug = '';
  if (parts.length >= 3 && !['www', 'app', 'gymmate-django'].includes(parts[0])) {
    subSlug = parts[0].toLowerCase();
  }

  // Path support: e.g. /gym/iron-fitness
  let pathSlug = '';
  const pathMatch = window.location.pathname.match(/^\/gym\/([^/]+)/i);
  if (pathMatch?.[1]) {
    pathSlug = pathMatch[1].toLowerCase();
  }

  const targetSlug = qSlug || pathSlug || subSlug;
  if (!qGymId && !targetSlug) {
    const existing = getStoredBranding();
    if (existing) applyGymBranding(existing);
    return existing;
  }

  try {
    const res = await api.get('/gym/branding/', {
      params: qGymId ? { gym_id: qGymId } : { slug: targetSlug },
    });
    if (res.data?.gym_name) {
      applyGymBranding(res.data);
      return res.data;
    }
  } catch {
    // fallback safely without exposing another tenant
  }
  return getStoredBranding();
}