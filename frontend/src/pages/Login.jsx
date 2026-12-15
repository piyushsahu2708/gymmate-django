import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';
import { applyGymBranding } from '../utils/branding';
import { DumbbellBurstTransition } from '../components/DumbbellBurstTransition';

function ForgotPasswordModal({ isOpen, onClose, initialEmail = '' }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const resetModalState = () => {
    setStep('email');
    setOtp('');
    setNewPassword('');
    setConfirmPassword('');
    setMessage('');
    setError('');
    setLoading(false);
  };

  const handleClose = () => {
    resetModalState();
    onClose();
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password/', { email: email.trim() });
      setMessage(res.data?.message || 'OTP bhej diya gaya hai.');
      setStep('otp');
    } catch (err) {
      setError(err.response?.data?.error || 'OTP bhejne mein error aaya.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (newPassword !== confirmPassword) {
      setError('Dono passwords match nahi kar rahe.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password/', {
        email: email.trim(),
        otp: otp.trim(),
        new_password: newPassword,
      });
      setMessage(res.data?.message || 'Password reset ho gaya. Ab login karein.');
      setTimeout(() => {
        handleClose();
      }, 1400);
    } catch (err) {
      setError(err.response?.data?.error || 'Password reset nahi ho paya.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-white shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Forgot Password</h3>
          <button
            type="button"
            onClick={handleClose}
            className="text-sm text-slate-400 hover:text-white cursor-pointer"
          >
            Close
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/15 px-3 py-2 text-sm text-red-300">
            {error}
          </div>
        )}
        {message && (
          <div className="mb-3 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-2 text-sm text-emerald-300">
            {message}
          </div>
        )}

        {step === 'email' ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Registered Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@gmail.com"
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[42px] rounded-xl bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Sending OTP...' : 'Send OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">6-Digit OTP</label>
              <input
                type="text"
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">New Password</label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Naya password"
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Confirm Password</label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Password dubara dalein"
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
              />
            </div>
            <div className="flex items-center justify-between pt-1 text-xs">
              <button
                type="button"
                onClick={() => setStep('email')}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                Change Email
              </button>
              <button
                type="button"
                onClick={handleSendOtp}
                disabled={loading}
                className="text-emerald-400 hover:underline disabled:opacity-60 cursor-pointer"
              >
                Resend OTP
              </button>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[42px] rounded-xl bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Updating...' : 'Reset Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function CreateAccountModal({ isOpen, onClose, onSuccess }) {
  const [gymName, setGymName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const formatApiError = (errData) => {
    if (!errData) return 'Account create nahi ho paya.';
    if (typeof errData === 'string') return errData;
    if (errData.error) return errData.error;
    if (errData.detail) return errData.detail;
    const firstKey = Object.keys(errData)[0];
    if (firstKey) {
      const val = errData[firstKey];
      return Array.isArray(val) ? `${firstKey}: ${val[0]}` : String(val);
    }
    return 'Account create nahi ho paya.';
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/auth/signup/', {
        gym_name: gymName.trim(),
        name: ownerName.trim(),
        owner_name: ownerName.trim(),
        phone: phone.trim(),
        email: email.trim(),
        password,
      });

      const accessToken = res.data?.tokens?.access || res.data?.access;
      const refreshToken = res.data?.tokens?.refresh || res.data?.refresh;

      if (accessToken) {
        localStorage.setItem('access_token', accessToken);
      }
      if (refreshToken) {
        localStorage.setItem('refresh_token', refreshToken);
      }
      if (res.data?.user) {
        localStorage.setItem('user', JSON.stringify(res.data.user));
        applyGymBranding(res.data.user);
      }

      onSuccess?.();
    } catch (err) {
      setError(formatApiError(err.response?.data));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-white shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-emerald-400">Create Gym Account</h3>
            <p className="text-xs text-slate-400">15 din ka Free Trial shuru karein</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-slate-400 hover:text-white cursor-pointer"
          >
            Close
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-lg border border-red-500/30 bg-red-500/15 px-3 py-2 text-sm text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSignup} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-slate-400">Gym Name</label>
            <input
              type="text"
              required
              value={gymName}
              onChange={(e) => setGymName(e.target.value)}
              placeholder="Iron Fitness Club"
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Owner Name</label>
            <input
              type="text"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Aapka naam"
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Mobile Number</label>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile number"
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@gmail.com"
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-400">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Kam se kam 6 characters"
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-2 w-full min-h-[44px] rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [showSignupModal, setShowSignupModal] = useState(false);
  const [showBurst, setShowBurst] = useState(false);

  useEffect(() => {
    api.get('/health/').catch(() => {});
  }, []);

  const handleBurstComplete = useCallback(() => {
    navigate('/dashboard', { replace: true });
  }, [navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const trimmed = identifier.trim();
      const payload = trimmed.includes('@')
        ? { email: trimmed, password }
        : { phone: trimmed, password };

      const res = await api.post('/auth/login/', payload);

      const accessToken = res.data?.tokens?.access || res.data?.access;
      const refreshToken = res.data?.tokens?.refresh || res.data?.refresh;

      if (accessToken) {
        localStorage.setItem('access_token', accessToken);
      }
      if (refreshToken) {
        localStorage.setItem('refresh_token', refreshToken);
      }
      if (res.data?.user) {
        localStorage.setItem('user', JSON.stringify(res.data.user));
        applyGymBranding(res.data.user);
      }

      setShowBurst(true);
    } catch (err) {
      setError(err.response?.data?.error || err.response?.data?.detail || 'Login nahi ho paya.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-950 px-4 text-white">
      <DumbbellBurstTransition active={showBurst} onComplete={handleBurstComplete} />

      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-emerald-400">GymMate</h1>
          <p className="mt-1 text-sm text-slate-400">Apne gym dashboard mein login karein</p>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/15 px-3.5 py-2.5 text-sm text-red-300">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs text-slate-400">Mobile Number ya Email</label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="10-digit mobile ya email"
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="text-xs text-slate-400">Password</label>
              <button
                type="button"
                onClick={() => setShowForgotModal(true)}
                className="text-xs font-medium text-emerald-400 hover:underline cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading || showBurst}
            className="w-full min-h-[44px] rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Logging in...' : 'Login Karein'}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-800 pt-4 text-center text-sm text-slate-400">
          Naya gym account chahiye?{' '}
          <button
            type="button"
            onClick={() => setShowSignupModal(true)}
            className="font-semibold text-emerald-400 hover:underline cursor-pointer"
          >
            Create Account
          </button>
        </div>
      </div>

      <ForgotPasswordModal
        isOpen={showForgotModal}
        onClose={() => setShowForgotModal(false)}
        initialEmail={identifier.includes('@') ? identifier : ''}
      />

      <CreateAccountModal
        isOpen={showSignupModal}
        onClose={() => setShowSignupModal(false)}
        onSuccess={() => {
          setShowSignupModal(false);
          setShowBurst(true);
        }}
      />
    </div>
  );
}