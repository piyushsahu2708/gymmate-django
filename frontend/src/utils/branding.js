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
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.gym_name || parsed.gym_id)) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }

  try {
    const userRaw = localStorage.getItem('user');
    if (userRaw) {
      const u = JSON.parse(userRaw);
      if (u && (u.gym_id || u.gym_name)) {
        return {
          gym_id: u.gym_id ?? '',
          gym_name: u.gym_name || '',
          slug: slugifyGymName(u.gym_name || ''),
          logo_url: u.logo_url || null,
        };
      }
    }
  } catch {
    // ignore
  }

  return null;
}

function setHeadLink(rel, href, attrs = {}) {
  if (typeof document === 'undefined' || !href) return;
  let link = document.querySelector(`link[rel="${rel}"]`);
  if (!link) {
    link = document.createElement('link');
    link.rel = rel;
    document.head.appendChild(link);
  }
  link.href = href;
  Object.entries(attrs).forEach(([key, val]) => {
    link.setAttribute(key, val);
  });
}

function setMetaTag(name, content) {
  if (typeof document === 'undefined' || !content) return;
  let meta = document.querySelector(`meta[name="${name}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = name;
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', content);
}

export function applyGymBranding(gymData) {
  if (!gymData || typeof document === 'undefined') return;

  const gymId = gymData.gym_id ?? gymData.id ?? '';
  const gymName = String(gymData.gym_name || gymData.name || '').trim();
  const logoUrl = resolveLogoUrl(gymData);
  const slug = slugifyGymName(gymName);
  const version = encodeURIComponent(
    `${gymId || '0'}-${gymName}-${String(logoUrl || 'default').slice(-20)}`.replace(/\s+/g, '_')
  );

  const stored = {
    gym_id: gymId,
    gym_name: gymName,
    slug,
    logo_url: logoUrl,
    version,
    updated_at: Date.now(),
  };

  try {
    localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(stored));
    const userRaw = localStorage.getItem('user');
    if (userRaw) {
      const u = JSON.parse(userRaw);
      localStorage.setItem(
        'user',
        JSON.stringify({
          ...u,
          gym_id: gymId || u.gym_id,
          gym_name: gymName || u.gym_name,
          logo_url: logoUrl,
        })
      );
    }
  } catch {
    // ignore
  }

  if (gymName) {
    document.title = gymName;
    setMetaTag('apple-mobile-web-app-title', gymName);
    setMetaTag('application-name', gymName);
  }

  const rawBase = (api.defaults?.baseURL || '').replace(/\/+$/, '');
  const apiBase = rawBase.endsWith('/api') ? rawBase : `${rawBase}/api`;

  if (gymId && apiBase) {
    setHeadLink('manifest', `${apiBase}/pwa/${gymId}/manifest.json?v=${version}`);
    setHeadLink('apple-touch-icon', `${apiBase}/pwa/${gymId}/icon/180.png?v=${version}`, {
      sizes: '180x180',
    });
    setHeadLink('icon', `${apiBase}/pwa/${gymId}/icon/192.png?v=${version}`, {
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

  const host = window.location.hostname || '';
  const parts = host.split('.');
  let subSlug = '';
  if (parts.length >= 3 && !['www', 'app', 'gymmate-django'].includes(parts[0].toLowerCase())) {
    subSlug = parts[0].toLowerCase();
  }

  const pathMatch = window.location.pathname.match(/^\/gym\/([^/]+)/i);
  const pathSlug = pathMatch?.[1] ? pathMatch[1].toLowerCase() : '';

  const targetSlug = qSlug || pathSlug || subSlug;

  if (!qGymId && !targetSlug) {
    const existing = getStoredBranding();
    if (existing) {
      applyGymBranding(existing);
    }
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
    // ignore
  }

  return getStoredBranding();
}