import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Dumbbell,
  LayoutDashboard,
  Users,
  CreditCard,
  QrCode,
  Wallet,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { clearAuth, getUser } from '../api';

export default function Layout({ children, title }) {
  const navigate = useNavigate();
  const user = getUser();
  const isOwner = (user?.role || '').toLowerCase() === 'owner';
  const [menuOpen, setMenuOpen] = useState(false);

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/members', label: 'Members', icon: Users },
    { to: '/payments', label: 'Payments & Invoices', icon: CreditCard },
    { to: '/attendance', label: 'QR Attendance', icon: QrCode },
    ...(isOwner ? [{ to: '/expenses', label: 'Expenses & Profit', icon: Wallet }] : []),
    { to: '/settings', label: 'Gym Settings', icon: Settings },
  ];

  const handleLogout = () => {
    clearAuth();
    navigate('/login');
  };

  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
      isActive
        ? 'bg-emerald-500 text-slate-950 font-semibold'
        : 'text-slate-300 hover:bg-slate-800 hover:text-white'
    }`;

  return (
    <div className="min-h-screen bg-slate-950 text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 bg-slate-900 border-r border-slate-800 flex-col justify-between p-4 sticky top-0 h-screen">
        <div>
          <div className="flex items-center gap-2.5 px-2 py-2 mb-6">
            <div className="bg-emerald-500 p-2 rounded-xl text-slate-950">
              <Dumbbell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-base truncate">
                {user?.gym_name || 'GymMate'}
              </h1>
              <p className="text-xs text-slate-400 truncate capitalize">
                {user?.name || 'User'} • {user?.role || 'owner'}
              </p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={linkClass}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm text-slate-300 hover:bg-red-500/15 hover:text-red-400 transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </aside>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-64 bg-slate-900 border-r border-slate-800 p-4 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-6 px-1">
                <div className="flex items-center gap-2">
                  <div className="bg-emerald-500 p-1.5 rounded-lg text-slate-950">
                    <Dumbbell className="w-4 h-4" />
                  </div>
                  <span className="font-bold">{user?.gym_name || 'GymMate'}</span>
                </div>
                <button onClick={() => setMenuOpen(false)} className="text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1.5">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMenuOpen(false)}
                    className={linkClass}
                  >
                    <item.icon className="w-4 h-4" />
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            </div>
            <button
              onClick={handleLogout}
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm text-red-400 bg-red-500/10"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          </div>
          <div className="flex-1 bg-black/60" onClick={() => setMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden bg-slate-900 border-b border-slate-800 px-4 py-3 flex items-center justify-between sticky top-0 z-30">
          <button
            onClick={() => setMenuOpen(true)}
            className="p-2 rounded-lg bg-slate-800 text-slate-200"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-semibold text-sm">{title || 'GymMate'}</span>
          <div className="w-9" />
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}