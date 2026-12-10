import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Dumbbell, Phone, Lock, Loader2 } from 'lucide-react';
import api from '../api';
import {
  applyGymBranding,
  getStoredBranding,
  loadTenantBrandingFromUrl,
  resolveLogoUrl,
} from '../utils/branding';

export default function Login() {
  const navigate = useNavigate();
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [branding, setBranding] = useState(() => getStoredBranding());

  useEffect(() => {
    loadTenantBrandingFromUrl().then((b) => {
      if (b) setBranding(b);
    });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const raw = loginId.trim();
    const cleanedLogin = raw.includes('@') ? raw : raw.replace(/^0+/, '');

    try {
      const res = await api.post('/auth/login/', {
        phone: cleanedLogin,
        email: cleanedLogin,
        password,
      });

      const tokens = res.data?.tokens || {};
      const accessToken = tokens.access || res.data?.access;
      const refreshToken = tokens.refresh || res.data?.refresh;
      const userData = res.data?.user || {};

      if (accessToken) {
        localStorage.setItem('access_token', accessToken);
        localStorage.setItem('token', accessToken);
      }
      if (refreshToken) {
        localStorage.setItem('refresh_token', refreshToken);
      }
      if (userData && Object.keys(userData).length > 0) {
        localStorage.setItem('user', JSON.stringify(userData));
      }

      if (userData?.gym_id || userData?.gym_name) {
        applyGymBranding({
          id: userData.gym_id,
          gym_name: userData.gym_name,
          logo_url: userData.logo_url || null,
        });
      }
      navigate('/');
    } catch (err) {
      const data = err.response?.data;
      const backendMsg =
        typeof data === 'string'
          ? data
          : data?.error || data?.detail || data?.message;
      setError(backendMsg || 'Login nahi ho paya. Details dobara check karein.');
    } finally {
      setLoading(false);
    }
  };

  const displayName = branding?.gym_name || 'GymMate';
  const logoSrc = resolveLogoUrl(branding);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-xl">
        <div className="flex items-center justify-center gap-2.5 mb-2">
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={displayName}
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="w-11 h-11 rounded-xl object-contain bg-white p-1 border border-slate-700"
            />
          ) : (
            <div className="bg-emerald-500 p-2.5 rounded-xl text-slate-950">
              <Dumbbell className="w-6 h-6" />
            </div>
          )}
          <h1 className="text-2xl font-bold tracking-tight">{displayName}</h1>
        </div>
        <p className="text-center text-slate-400 text-sm mb-6">
          {branding?.gym_name
            ? `${branding.gym_name} dashboard mein login karein`
            : 'Apne gym dashboard mein login karein'}
        </p>

        {error && (
          <div className="mb-4 p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Mobile Number ya Email
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="text"
                required
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder="10-digit mobile ya email"
                className="w-full pl-10 pr-4 py-2.5 bg-amber-100 text-slate-950 placeholder-slate-500 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 bg-amber-100 text-slate-950 placeholder-slate-500 rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold rounded-xl text-sm flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? 'Login ho raha hai...' : 'Login Karein'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400 mt-6">
          Naya gym register karna hai?{' '}
          <Link to="/signup" className="text-emerald-400 hover:underline font-medium">
            Free Trial Shuru Karein
          </Link>
        </p>
      </div>
    </div>
  );
}