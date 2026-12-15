import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  IndianRupee,
  AlertCircle,
  Clock,
  MessageCircle,
  Plus,
  RefreshCw,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';

function formatINR(value) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

function StatusPill({ status }) {
  const normalized = String(status || 'active').toLowerCase();
  if (normalized === 'expired') {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300">
        Expired
      </span>
    );
  }
  if (normalized === 'frozen') {
    return (
      <span className="inline-flex items-center rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-300">
        Frozen
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
      Active
    </span>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3"
          >
            <div className="h-4 w-28 rounded bg-slate-800" />
            <div className="h-8 w-24 rounded bg-slate-800" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[1, 2].map((panel) => (
          <div
            key={panel}
            className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3"
          >
            <div className="h-5 w-44 rounded bg-slate-800" />
            <div className="h-14 rounded-xl bg-slate-950 border border-slate-800/80" />
            <div className="h-14 rounded-xl bg-slate-950 border border-slate-800/80" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = (isManualRefresh = false) => {
    if (isManualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');

    api
      .get('/dashboard/')
      .then((res) => setData(res.data))
      .catch((err) => {
        setError(err.response?.data?.error || 'Dashboard load nahi ho paya.');
      })
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  };

  useEffect(() => {
    loadDashboard(false);
  }, []);

  const openWhatsApp = (member, type) => {
    const digits = String(member.phone || '').replace(/\D/g, '').slice(-10);
    const gymName = data?.gym_name || 'GymMate';
    const msg =
      type === 'expiring'
        ? `Namaste ${member.name}, aapki ${gymName} membership ${member.expiry_date} ko expire ho rahi hai. Kripya samay par renew kar lein!`
        : `Namaste ${member.name}, ${gymName} mein aapki ${formatINR(member.pending_due)} fees due hai (Expiry: ${member.expiry_date}). Kripya clear/renew kar dein.`;
    window.open(`https://wa.me/91${digits}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <Layout title="Dashboard">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight truncate">
            {data?.gym_name ? `${data.gym_name} — Overview` : 'Aaj ka Overview'}
          </h2>
          <p className="text-slate-400 text-xs sm:text-sm mt-0.5">
            Members, revenue aur due reminders ek jagah
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadDashboard(true)}
            disabled={refreshing || loading}
            aria-label="Refresh dashboard"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs sm:text-sm font-medium rounded-xl transition disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <Link
            to="/members"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs sm:text-sm rounded-xl transition shadow-sm"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Naya Member Add Karein</span>
          </Link>
        </div>
      </div>

      {loading && <DashboardSkeleton />}

      {!loading && error && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm">{error}</span>
          <button
            type="button"
            onClick={() => loadDashboard(true)}
            className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-xs font-semibold text-rose-200 cursor-pointer"
          >
            Dobara Try Karein
          </button>
        </div>
      )}

      {!loading && data && (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between text-slate-400 text-sm mb-2.5">
                <span className="font-medium">Active Members</span>
                <span className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                  <Users className="w-4 h-4 text-emerald-400" />
                </span>
              </div>
              <p className="text-3xl font-bold tabular-nums text-white">
                {Number(data.total_active_members || 0).toLocaleString('en-IN')}
              </p>
            </div>

            {data.role === 'owner' && (
              <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-center justify-between text-slate-400 text-sm mb-2.5">
                  <span className="font-medium">Is Mahine ki Kamai</span>
                  <span className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center">
                    <IndianRupee className="w-4 h-4 text-sky-400" />
                  </span>
                </div>
                <p className="text-3xl font-bold tabular-nums text-white">
                  {formatINR(data.monthly_revenue)}
                </p>
              </div>
            )}

            <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between text-slate-400 text-sm mb-2.5">
                <span className="font-medium">Pending Dues</span>
                <span className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                  <AlertCircle className="w-4 h-4 text-amber-400" />
                </span>
              </div>
              <p className="text-3xl font-bold tabular-nums text-amber-400">
                {formatINR(data.pending_dues)}
              </p>
            </div>

            <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between text-slate-400 text-sm mb-2.5">
                <span className="font-medium">Expiring Soon (3 Din)</span>
                <span className="w-9 h-9 rounded-xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center">
                  <Clock className="w-4 h-4 text-rose-400" />
                </span>
              </div>
              <p className="text-3xl font-bold tabular-nums text-rose-400">
                {Number(data.expiring_soon_count || 0).toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {/* Two Lists: Expiring Soon & Due/Expired */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Expiring Soon */}
            <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="font-semibold text-base text-white">
                  Agle 3 Din Mein Expire Hone Wale ({data.expiring_soon_count ?? 0})
                </h3>
              </div>

              {data.expiring_soon?.length === 0 ? (
                <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 px-4 py-6 text-center">
                  <p className="text-slate-400 text-sm">
                    Koi bhi member agle 3 din mein expire nahi ho raha.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.expiring_soon.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-white truncate">{m.name}</p>
                        <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                          {m.phone} • Expiry:{' '}
                          <span className="text-rose-400 font-medium">{m.expiry_date}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openWhatsApp(m, 'expiring')}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 text-xs font-medium transition cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Remind</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Due & Expired List */}
            <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 mb-4">
                <h3 className="font-semibold text-base text-white">
                  Pending Dues / Expired ({data.due_list_count ?? 0})
                </h3>
              </div>

              {data.due_list?.length === 0 ? (
                <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 px-4 py-6 text-center">
                  <p className="text-slate-400 text-sm">
                    Sabki fees clear hai! Koi pending due nahi.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {data.due_list.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-medium text-sm text-white truncate">{m.name}</p>
                          <StatusPill status={m.status} />
                        </div>
                        <p className="text-xs text-slate-400 mt-1 tabular-nums">
                          Due:{' '}
                          <span className="text-amber-400 font-semibold">
                            {formatINR(m.pending_due)}
                          </span>{' '}
                          • Expiry: {m.expiry_date || '-'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openWhatsApp(m, 'due')}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-xs font-medium transition cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}