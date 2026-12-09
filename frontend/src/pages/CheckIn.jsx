import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import {
  Dumbbell,
  Phone,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Calendar,
  IndianRupee,
  ArrowLeft,
} from 'lucide-react';
import { isLoggedIn } from '../api';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api';

export default function CheckIn() {
  const { gymId } = useParams();
  const loggedIn = isLoggedIn();
  const [phone, setPhone] = useState(
    () => localStorage.getItem(`gym_checkin_phone_${gymId}`) || ''
  );
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleCheckIn = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);

    try {
      const res = await axios.post(`${API_BASE_URL}/attendance/checkin/${gymId}/`, {
        phone: phone.trim(),
      });
      localStorage.setItem(`gym_checkin_phone_${gymId}`, phone.trim());
      setResult(res.data);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          'Check-in nahi ho paya. Kripya apna number check karein.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl">
        {loggedIn && (
          <Link
            to="/attendance"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-emerald-400 mb-4 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Attendance
          </Link>
        )}

        {/* Branding */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="bg-emerald-500 p-3 rounded-2xl text-slate-950 mb-3">
            <Dumbbell className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Gym Gate Check-In</h1>
          <p className="text-slate-400 text-sm mt-1">
            Apna registered 10-digit mobile number daalkar aaj ki attendance lagayein
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleCheckIn} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-300 mb-1.5">
              Mobile Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
              <input
                type="tel"
                required
                maxLength={13}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full pl-10 pr-4 py-3 bg-slate-950 border border-slate-700 rounded-xl text-white text-base tracking-wide placeholder-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-bold text-base rounded-xl transition flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading && <Loader2 className="w-5 h-5 animate-spin" />}
            {loading ? 'Checking in...' : 'Mark My Attendance'}
          </button>
        </form>

        {/* Error Box */}
        {error && (
          <div className="mt-5 p-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-400" />
            <span>{error}</span>
          </div>
        )}

        {/* Success Result Card */}
        {result && (
          <div className="mt-6 p-5 rounded-2xl bg-slate-950 border border-emerald-500/40 space-y-3">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="font-bold text-emerald-400 text-base">
                  {result.already_checked_in
                    ? `Welcome back, ${result.member_name}!`
                    : result.message}
                </h2>
                {result.already_checked_in && (
                  <p className="text-xs text-slate-400 mt-0.5">
                    Aaj ki attendance pehle hi mark ho chuki hai.
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-800 text-xs">
              <div className="bg-slate-900 p-2.5 rounded-xl">
                <p className="text-slate-400 flex items-center gap-1 mb-0.5">
                  <Calendar className="w-3.5 h-3.5" /> Plan Expiry
                </p>
                <p
                  className={`font-semibold text-sm ${
                    result.status === 'expired' ? 'text-rose-400' : 'text-white'
                  }`}
                >
                  {result.expiry_date}
                </p>
              </div>

              <div className="bg-slate-900 p-2.5 rounded-xl">
                <p className="text-slate-400 flex items-center gap-1 mb-0.5">
                  <IndianRupee className="w-3.5 h-3.5" /> Pending Due
                </p>
                <p
                  className={`font-semibold text-sm ${
                    Number(result.pending_due) > 0
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  ₹{Number(result.pending_due || 0).toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {result.alert && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{result.alert}</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}