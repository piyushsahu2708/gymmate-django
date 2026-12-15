import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  CreditCard,
  QrCode,
  Receipt,
  BarChart3,
  Settings,
  LogOut,
  X,
  Briefcase,
} from 'lucide-react';
import api from '../api';
import { applyGymBranding, getStoredBranding, resolveLogoUrl } from '../utils/branding';
import { TopBrandHeader } from './TopBrandHeader';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/members', label: 'Members', icon: Users },
  { to: '/payments', label: 'Payments & Invoices', icon: CreditCard },
  { to: '/attendance', label: 'QR Attendance', icon: QrCode },
  { to: '/expenses', label: 'Expenses', icon: Receipt },
  { to: '/reports', label: 'Reports & Management', icon: BarChart3 },
  { to: '/insights', label: 'Insights & Customizations', icon: Briefcase },
  { to: '/settings', label: 'Settings & Branding', icon: Settings },
];

function withCacheBust(url) {
  const clean = String(url || '').trim();
  if (!clean || clean.startsWith('data:') || clean.startsWith('blob:')) return clean;
  const sep = clean.includes('?') ? '&' : '?';
  return `${clean}${sep}t=${Date.now()}`;
}

export default function Layout({ title, children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [branding, setBranding] = useState(() => getStoredBranding() || {});

  let user = null;
  try {
    user = JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    user = null;
  }

  const syncBrandingFromServer = useCallback((bustCache = false) => {
    let active = true;
    api
      .get('/gym/profile/')
      .then((res) => {
        if (!active) return;
        const gym = res.data?.gym;
        if (gym) {
          applyGymBranding(gym);
          const baseLogo = resolveLogoUrl(gym) || gym.logo_url || gym.logo || '';
          const finalLogo = bustCache && baseLogo ? withCacheBust(baseLogo) : baseLogo;
          setBranding({
            ...(getStoredBranding() || {}),
            gym_id: gym.id,
            gym_name: gym.gym_name,
            logo_url: finalLogo,
            logo: finalLogo,
          });
        }
      })
      .catch(() => {
        if (!active) return;
        setBranding(getStoredBranding() || {});
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (title) {
      document.title = branding?.gym_name ? `${title} — ${branding.gym_name}` : `${title} — GymMate`;
    }
  }, [title, branding]);

  useEffect(() => {
    const cleanup = syncBrandingFromServer(false);

    const handleStorageOrBrandingChange = () => {
      const latest = getStoredBranding() || {};
      const latestLogo = latest.logo_url || latest.logo || '';
      setBranding({
        ...latest,
        logo_url: latestLogo ? withCacheBust(latestLogo) : '',
      });
      syncBrandingFromServer(true);
    };

    window.addEventListener('storage', handleStorageOrBrandingChange);
    window.addEventListener('gymmate:branding-updated', handleStorageOrBrandingChange);

    return () => {
      if (typeof cleanup === 'function') cleanup();
      window.removeEventListener('storage', handleStorageOrBrandingChange);
      window.removeEventListener('gymmate:branding-updated', handleStorageOrBrandingChange);
    };
  }, [location.pathname, syncBrandingFromServer]);

  const handleLogout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  const gymName = branding?.gym_name || user?.gym_name || user?.gym?.gym_name || 'GymMate';
  const logoSrc =
    resolveLogoUrl(branding) ||
    branding?.logo_url ||
    branding?.logo ||
    resolveLogoUrl(user) ||
    user?.logo_url ||
    user?.logo ||
    user?.gym?.logo_url ||
    user?.gym?.logo ||
    '';

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-950 text-white flex flex-col lg:flex-row">
      {/* Top Mobile Header via TopBrandHeader */}
      <div className="lg:hidden sticky top-0 z-30">
        <TopBrandHeader
          onOpenSidebar={() => setDrawerOpen(true)}
          gymName={gymName}
          logoUrl={logoSrc}
          subtitle={title || 'Workspace'}
          sticky={true}
          rightContent={
            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-300 hover:text-red-300 text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          }
        />
      </div>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] bg-slate-900 border-r border-slate-800 h-full flex flex-col justify-between p-4 z-10">
            <div>
              <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-slate-800">
                <div className="min-w-0 flex-1">
                  <TopBrandHeader gymName={gymName} logoUrl={logoSrc} subtitle="" sticky={false} />
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = location.pathname === item.to;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setDrawerOpen(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                        active
                          ? 'bg-emerald-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-slate-800">
              <p className="text-xs text-slate-400 truncate mb-2">
                {user?.name || 'User'} • <span className="capitalize">{user?.role || 'owner'}</span>
              </p>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-red-500/20 text-slate-200 hover:text-red-300 text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 bg-slate-900 border-r border-slate-800 flex-col justify-between p-4">
        <div>
          <div className="mb-5">
            <TopBrandHeader
              gymName={gymName}
              logoUrl={logoSrc}
              subtitle={`${user?.name || 'Gym Workspace'} (${user?.role || 'owner'})`}
              sticky={false}
            />
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                    active
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-red-500/20 text-slate-300 hover:text-red-300 text-sm font-medium flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">{children}</main>
    </div>
  );
}