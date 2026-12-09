import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  IndianRupee,
  AlertCircle,
  Clock,
  MessageCircle,
  Plus,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/dashboard/')
      .then((res) => setData(res.data))
      .catch((err) => {
        setError(err.response?.data?.error || 'Dashboard load nahi ho paya.');
      })
      .finally(() => setLoading(false));
  }, []);

  const openWhatsApp = (member, type) => {
    const digits = String(member.phone || '').replace(/\D/g, '').slice(-10);
    const gymName = data?.gym_name || 'GymMate';
    const msg =
      type === 'expiring'
        ? `Namaste ${member.name}, aapki ${gymName} membership ${member.expiry_date} ko expire ho rahi hai. Kripya samay par renew kar lein!`
        : `Namaste ${member.name}, ${gymName} mein aapki ₹${member.pending_due || 0} fees due hai (Expiry: ${member.expiry_date}). Kripya clear/renew kar dein.`;
    window.open(`https://wa.me/91${digits}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <Layout title="Dashboard">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-2xl font-bold">
            {data?.gym_name ? `${data.gym_name} — Overview` : 'Aaj ka Overview'}
          </h2>
          <p className="text-slate-400 text-sm">
            Members, revenue aur due reminders ek jagah
          </p>
        </div>

        <Link
          to="/members"
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm rounded-xl transition"
        >
          <Plus className="w-4 h-4" />
          Naya Member Add Karein
        </Link>
      </div>

      {loading && <p className="text-slate-400">Dashboard load ho raha hai...</p>}

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400">
          {error}
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between text-slate-400 text-sm mb-2">
                <span>Active Members</span>
                <Users className="w-5 h-5 text-emerald-400" />
              </div>
              <p className="text-3xl font-bold">{data.total_active_members}</p>
            </div>

            {data.role === 'owner' && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-center justify-between text-slate-400 text-sm mb-2">
                  <span>Is Mahine ki Kamai</span>
                  <IndianRupee className="w-5 h-5 text-sky-400" />
                </div>
                <p className="text-3xl font-bold">
                  ₹{Number(data.monthly_revenue || 0).toLocaleString('en-IN')}
                </p>
              </div>
            )}

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between text-slate-400 text-sm mb-2">
                <span>Pending Dues</span>
                <AlertCircle className="w-5 h-5 text-amber-400" />
              </div>
              <p className="text-3xl font-bold text-amber-400">
                ₹{Number(data.pending_dues || 0).toLocaleString('en-IN')}
              </p>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between text-slate-400 text-sm mb-2">
                <span>Expiring Soon (3 Din)</span>
                <Clock className="w-5 h-5 text-rose-400" />
              </div>
              <p className="text-3xl font-bold text-rose-400">
                {data.expiring_soon_count}
              </p>
            </div>
          </div>

          {/* Two Lists: Expiring Soon & Due/Expired */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Expiring Soon */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-base">
                  Agle 3 Din Mein Expire Hone Wale ({data.expiring_soon_count})
                </h3>
              </div>

              {data.expiring_soon?.length === 0 ? (
                <p className="text-slate-500 text-sm py-4">
                  Koi bhi member agle 3 din mein expire nahi ho raha.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.expiring_soon.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{m.name}</p>
                        <p className="text-xs text-slate-400">
                          {m.phone} • Expiry: <span className="text-rose-400">{m.expiry_date}</span>
                        </p>
                      </div>
                      <button
                        onClick={() => openWhatsApp(m, 'expiring')}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 text-xs font-medium cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Remind
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Due & Expired List */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-base">
                  Pending Dues / Expired ({data.due_list_count})
                </h3>
              </div>

              {data.due_list?.length === 0 ? (
                <p className="text-slate-500 text-sm py-4">
                  Sabki fees clear hai! Koi pending due nahi.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.due_list.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{m.name}</p>
                        <p className="text-xs text-slate-400">
                          Due: <span className="text-amber-400 font-medium">₹{m.pending_due}</span> • Status:{' '}
                          <span className={m.status === 'expired' ? 'text-rose-400' : 'text-emerald-400'}>
                            {m.status}
                          </span>
                        </p>
                      </div>
                      <button
                        onClick={() => openWhatsApp(m, 'due')}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 text-xs font-medium cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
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