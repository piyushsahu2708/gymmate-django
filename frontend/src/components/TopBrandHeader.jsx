import { useEffect, useMemo, useState } from 'react';
import { Dumbbell, Menu } from 'lucide-react';
import api from '../api';
import { getStoredBranding } from '../utils/branding';

function extractRawLogo(source) {
  if (!source || typeof source !== 'object') return '';
  return (
    source.logo_url ||
    source.logo ||
    source.gym_logo ||
    source.gym?.logo_url ||
    source.gym?.logo ||
    ''
  );
}

function normalizeLogoSrc(rawUrl) {
  const val = String(rawUrl || '').trim();
  if (!val) return '';
  if (
    val.startsWith('http://') ||
    val.startsWith('https://') ||
    val.startsWith('data:') ||
    val.startsWith('blob:')
  ) {
    return val;
  }

  const apiBase = String(api?.defaults?.baseURL || '').trim().replace(/\/+$/, '');
  const originBase = apiBase.replace(/\/api$/i, '');
  const cleanPath = val.startsWith('/') ? val : `/${val}`;

  if (originBase) return `${originBase}${cleanPath}`;
  if (apiBase) return `${apiBase}${cleanPath}`;
  return cleanPath;
}

export function TopBrandHeader({
  onOpenSidebar,
  gymName = '',
  logoUrl = '',
  subtitle = 'Dashboard',
  rightContent = null,
  sticky = true,
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const stored = getStoredBranding() || {};

  let storedUser = null;
  try {
    storedUser = JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    storedUser = null;
  }

  const displayGymName =
    String(
      gymName ||
        stored.gym_name ||
        stored.name ||
        stored.gym?.gym_name ||
        storedUser?.gym_name ||
        storedUser?.gym?.gym_name ||
        'GymMate'
    ).trim() || 'GymMate';

  const rawLogo =
    logoUrl ||
    extractRawLogo(stored) ||
    extractRawLogo(storedUser) ||
    '';

  const displayLogo = useMemo(() => normalizeLogoSrc(rawLogo), [rawLogo]);
  const showLogoImage = Boolean(displayLogo) && !imgFailed;

  useEffect(() => {
    setImgFailed(false);
  }, [displayLogo]);

  return (
    <header
      className={`${
        sticky
          ? 'sticky top-0 z-30 bg-slate-950/95 backdrop-blur border-b border-slate-800/80'
          : 'bg-transparent'
      } flex items-center justify-between px-4 py-3 text-white`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {typeof onOpenSidebar === 'function' && (
          <button
            type="button"
            onClick={onOpenSidebar}
            aria-label="Open menu"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-200 transition hover:bg-slate-800 cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>
        )}

        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
          {showLogoImage ? (
            <img
              src={displayLogo}
              alt={displayGymName}
              onLoad={() => setImgFailed(false)}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <Dumbbell className="h-4 w-4 text-emerald-400" />
          )}
        </div>

        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-semibold text-white">{displayGymName}</div>
          {subtitle ? (
            <div className="truncate text-[11px] text-slate-400">{subtitle}</div>
          ) : null}
        </div>
      </div>

      {rightContent ? (
        <div className="flex shrink-0 items-center gap-2">{rightContent}</div>
      ) : null}
    </header>
  );
}

export default TopBrandHeader;