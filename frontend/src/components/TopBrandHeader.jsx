import { useEffect, useState } from 'react';
import { Dumbbell, Menu } from 'lucide-react';
import { getStoredBranding } from '../utils/branding';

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

  const displayGymName = String(gymName || stored.gym_name || 'GymMate').trim() || 'GymMate';
  const displayLogo = String(logoUrl || stored.logo_url || '').trim();
  const showLogoImage = Boolean(displayLogo) && !imgFailed;

  useEffect(() => {
    setImgFailed(false);
  }, [displayLogo]);

  return (
    <header
      className={`${
        sticky ? 'sticky top-0 z-30 bg-slate-950/95 backdrop-blur border-b border-slate-800/80' : 'bg-transparent'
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

        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
          {showLogoImage ? (
            <img
              src={displayLogo}
              alt={displayGymName}
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <Dumbbell className="h-4 w-4" />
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