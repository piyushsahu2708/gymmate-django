import { useEffect, useState } from 'react';
import {
  TrendingUp,
  Users,
  Cake,
  Sliders,
  CheckCircle2,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

const currentMonthISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const getStoredRole = () => {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw)?.role || 'owner' : 'owner';
  } catch {
    return 'owner';
  }
};

export default function Phase3() {
  const isOwner = getStoredRole() !== 'staff';
  const [tab, setTab] = useState(isOwner ? 'analytics' : 'staff');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Analytics
  const [analytics, setAnalytics] = useState(null);

  // Staff Attendance & Salary
  const [staffAtt, setStaffAtt] = useState({ staff_list: [], records: [] });
  const [salaries, setSalaries] = useState([]);
  const [selStaff, setSelStaff] = useState('');
  const [salForm, setSalForm] = useState({
    month: currentMonthISO(),
    base_salary: '',
    deductions: '0',
    bonus: '0',
  });

  // Birthdays & Notifications
  const [notifData, setNotifData] = useState({ today_birthdays: [], logs: [] });
  const [wishMsg, setWishMsg] = useState('');

  // Custom Plans & Gym Settings
  const [plans, setPlans] = useState([]);
  const [planForm, setPlanForm] = useState({
    name: '',
    duration_months: 1,
    price: '',
    description: '',
  });
  const [gymCfg, setGymCfg] = useState({
    opening_time: '06:00',
    closing_time: '22:00',
    weekly_holiday: 'Sunday',
    invoice_prefix: 'INV',
    gst_number: '',
    gst_percentage: 0,
    language: 'hinglish',
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'analytics' && isOwner) {
        const res = await api.get('/analytics/business/');
        setAnalytics(res.data);
      } else if (tab === 'staff') {
        const res = await api.get('/staff/attendance/');
        const payload = res.data || { staff_list: [], records: [] };
        setStaffAtt(payload);
        if (payload.staff_list?.[0] && !selStaff) {
          setSelStaff(String(payload.staff_list[0].id));
        }
        if (isOwner) {
          const sRes = await api.get('/staff/salaries/');
          setSalaries(Array.isArray(sRes.data) ? sRes.data : sRes.data?.results || []);
        }
      } else if (tab === 'birthdays' && isOwner) {
        const res = await api.get('/notifications/birthdays/');
        setNotifData(res.data || { today_birthdays: [], logs: [] });
      } else if (tab === 'settings' && isOwner) {
        const [pRes, gRes] = await Promise.all([
          api.get('/plans/'),
          api.get('/gym/custom-settings/'),
        ]);
        setPlans(Array.isArray(pRes.data) ? pRes.data : pRes.data?.results || []);
        if (gRes.data) setGymCfg((prev) => ({ ...prev, ...gRes.data }));
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Data load nahi ho paya.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [tab]);

  const markStaffAction = async (action) => {
    setError('');
    try {
      const res = await api.post('/staff/attendance/', {
        staff_id: selStaff || undefined,
        action,
      });
      showToast(res.data.message || 'Attendance update ho gayi.');
      loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Action fail ho gaya.');
    }
  };

  const saveSalary = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await api.post('/staff/salaries/', {
        ...salForm,
        staff_id: selStaff,
      });
      showToast(res.data.message || 'Salary save ho gayi.');
      setSalForm((p) => ({ ...p, base_salary: '', deductions: '0', bonus: '0' }));
      loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Salary save nahi ho payi.');
    }
  };

  const sendBirthdayWish = async (m) => {
    setError('');
    try {
      const res = await api.post('/notifications/birthdays/', {
        member_id: m.id,
        category: 'birthday',
        channel: m.email ? 'email' : 'whatsapp',
        message: wishMsg.trim() || `Happy Birthday ${m.name}!`,
      });
      showToast(res.data.message || 'Wish bhej di gayi.');
      setWishMsg('');
      loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Wish send nahi ho payi.');
    }
  };

  const retryNotif = async (id) => {
    setError('');
    try {
      const res = await api.post(`/notifications/${id}/retry/`);
      showToast(res.data.message || 'Notification retry ho gaya.');
      loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Retry fail ho gaya.');
    }
  };

  const addCustomPlan = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await api.post('/plans/', planForm);
      showToast(res.data.message || 'Plan add ho gaya.');
      setPlanForm({ name: '', duration_months: 1, price: '', description: '' });
      loadData();
    } catch (err) {
      setError(err.response?.data?.error || 'Plan save nahi ho paya.');
    }
  };

  const saveGymSettings = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await api.patch('/gym/custom-settings/', gymCfg);
      showToast(res.data.message || 'Settings save ho gayi.');
    } catch (err) {
      setError(err.response?.data?.error || 'Settings save nahi ho payi.');
    }
  };

  const tabs = [
    ...(isOwner ? [{ key: 'analytics', label: 'Analytics', icon: TrendingUp }] : []),
    { key: 'staff', label: 'Staff & Salary', icon: Users },
    ...(isOwner ? [{ key: 'birthdays', label: 'Birthdays & Alerts', icon: Cake }] : []),
    ...(isOwner ? [{ key: 'settings', label: 'Plans & Settings', icon: Sliders }] : []),
  ];

  return (
    <Layout title="Insights & Settings">
      <div className="mb-5">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
          Business Insights & Customizations
        </h2>
        <p className="text-slate-400 text-xs sm:text-sm mt-0.5">
          Revenue comparison, staff attendance/salary, birthdays aur custom plans
        </p>
      </div>

      <div className="flex flex-wrap gap-2 mb-6 bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                tab === t.key
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {toast && (
        <div className="mb-4 p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
      {error && (
        <div className="mb-4 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span>Load ho raha hai...</span>
        </div>
      ) : (
        <>
          {tab === 'analytics' && analytics && (
            <div className="space-y-5 tabular-nums">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-slate-400 font-medium">Current Month Revenue</p>
                  <p className="text-2xl font-bold text-emerald-400 mt-1.5">
                    {formatINR(analytics.current_month_revenue)}
                  </p>
                </div>
                <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-slate-400 font-medium">Previous Month Revenue</p>
                  <p className="text-2xl font-bold text-white mt-1.5">
                    {formatINR(analytics.previous_month_revenue)}
                  </p>
                </div>
                <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 sm:p-5">
                  <p className="text-xs text-slate-400 font-medium">Month-over-Month Growth</p>
                  <p
                    className={`text-2xl font-bold mt-1.5 ${
                      Number(analytics.growth_percentage || 0) >= 0
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {Number(analytics.growth_percentage || 0)}%
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
                  <h3 className="text-sm font-bold text-white mb-3">6-Month Revenue Trend</h3>
                  <div className="space-y-2">
                    {(analytics.monthly_series || []).map((m) => (
                      <div
                        key={m.month}
                        className="flex justify-between items-center text-sm bg-slate-950 border border-slate-800/80 px-3.5 py-2.5 rounded-xl"
                      >
                        <span className="text-slate-300">{m.label}</span>
                        <span className="font-bold text-emerald-400">{formatINR(m.revenue)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
                  <h3 className="text-sm font-bold text-white mb-3">Plan Performance</h3>
                  <div className="space-y-2">
                    {(analytics.plan_performance || []).map((p) => (
                      <div
                        key={p.plan_months}
                        className="flex justify-between items-center text-sm bg-slate-950 border border-slate-800/80 px-3.5 py-2.5 rounded-xl"
                      >
                        <span className="text-slate-300">{p.label}</span>
                        <span className="font-bold text-sky-400">
                          {Number(p.members_count || 0).toLocaleString('en-IN')} members
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'staff' && (
            <div className="space-y-5 tabular-nums">
              <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center gap-3">
                <select
                  value={selStaff}
                  onChange={(e) => setSelStaff(e.target.value)}
                  className="min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                >
                  {(staffAtt.staff_list || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.role})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => markStaffAction('checkin')}
                  className="min-h-[42px] px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-semibold rounded-xl transition cursor-pointer"
                >
                  Staff Check-In
                </button>
                <button
                  type="button"
                  onClick={() => markStaffAction('checkout')}
                  className="min-h-[42px] px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs sm:text-sm font-semibold rounded-xl transition cursor-pointer"
                >
                  Staff Check-Out
                </button>
              </div>

              <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
                <h3 className="text-sm font-bold text-white mb-3">Recent Staff Attendance</h3>
                <div className="space-y-2">
                  {(staffAtt.records || []).map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap justify-between gap-2 text-xs bg-slate-950 border border-slate-800/80 px-3.5 py-2.5 rounded-xl"
                    >
                      <span className="font-medium text-white">
                        {r.staff_name} • {r.date}
                      </span>
                      <span className="text-slate-300">
                        In: {r.check_in} {r.check_out ? `• Out: ${r.check_out}` : ''}{' '}
                        {r.is_late ? '• LATE' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {isOwner && (
                <form
                  onSubmit={saveSalary}
                  className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5 space-y-3"
                >
                  <h3 className="text-sm font-bold text-white">Record Staff Salary</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <input
                      type="month"
                      value={salForm.month}
                      onChange={(e) => setSalForm((p) => ({ ...p, month: e.target.value }))}
                      className="min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                    <input
                      type="number"
                      required
                      placeholder="Base Salary (₹)"
                      value={salForm.base_salary}
                      onChange={(e) =>
                        setSalForm((p) => ({ ...p, base_salary: e.target.value }))
                      }
                      className="min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                    <input
                      type="number"
                      placeholder="Deductions (₹)"
                      value={salForm.deductions}
                      onChange={(e) =>
                        setSalForm((p) => ({ ...p, deductions: e.target.value }))
                      }
                      className="min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                    <input
                      type="number"
                      placeholder="Bonus (₹)"
                      value={salForm.bonus}
                      onChange={(e) => setSalForm((p) => ({ ...p, bonus: e.target.value }))}
                      className="min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-semibold rounded-xl transition cursor-pointer"
                  >
                    Save Salary
                  </button>
                  {salaries.length > 0 && (
                    <div className="pt-2 space-y-1.5">
                      {salaries.map((s) => (
                        <div
                          key={s.id}
                          className="flex justify-between text-xs bg-slate-950 border border-slate-800/80 px-3.5 py-2.5 rounded-xl"
                        >
                          <span>
                            {s.staff_name} ({s.month})
                          </span>
                          <span className="text-emerald-400 font-semibold">
                            Net Paid: {formatINR(s.net_paid)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </form>
              )}
            </div>
          )}

          {tab === 'birthdays' && isOwner && (
            <div className="space-y-5 tabular-nums">
              <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-white">
                  Today's Birthdays ({notifData.today_birthdays?.length || 0})
                </h3>
                <input
                  type="text"
                  value={wishMsg}
                  onChange={(e) => setWishMsg(e.target.value)}
                  placeholder="Optional custom wish message..."
                  className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                />
                {!notifData.today_birthdays?.length ? (
                  <p className="text-xs text-slate-500">Aaj kisi member ka birthday nahi hai.</p>
                ) : (
                  (notifData.today_birthdays || []).map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 bg-slate-950 border border-slate-800/80 px-3.5 py-2.5 rounded-xl text-sm"
                    >
                      <span className="truncate">
                        {m.name} ({m.phone})
                      </span>
                      <button
                        type="button"
                        onClick={() => sendBirthdayWish(m)}
                        className="min-h-[38px] shrink-0 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold rounded-xl transition cursor-pointer"
                      >
                        Send Wish
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
                <h3 className="text-sm font-bold text-white mb-3">Notification History</h3>
                <div className="space-y-2">
                  {(notifData.logs || []).map((l) => (
                    <div
                      key={l.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-slate-950 border border-slate-800/80 px-3.5 py-2.5 rounded-xl text-xs"
                    >
                      <div className="min-w-0">
                        <p className="text-white font-medium truncate">
                          {l.category.toUpperCase()} → {l.recipient}
                        </p>
                        <p className="text-slate-400">
                          {l.message} • {l.sent_at}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => retryNotif(l.id)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-emerald-400 rounded-lg cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Retry ({l.retry_count})</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'settings' && isOwner && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 tabular-nums">
              <form
                onSubmit={saveGymSettings}
                className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5 space-y-3"
              >
                <h3 className="text-sm font-bold text-white">Gym Timings, Holiday & GST</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Opening Time</label>
                    <input
                      type="text"
                      value={gymCfg.opening_time || ''}
                      onChange={(e) =>
                        setGymCfg((p) => ({ ...p, opening_time: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Closing Time</label>
                    <input
                      type="text"
                      value={gymCfg.closing_time || ''}
                      onChange={(e) =>
                        setGymCfg((p) => ({ ...p, closing_time: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Weekly Holiday</label>
                    <input
                      type="text"
                      value={gymCfg.weekly_holiday || ''}
                      onChange={(e) =>
                        setGymCfg((p) => ({ ...p, weekly_holiday: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Invoice Prefix</label>
                    <input
                      type="text"
                      value={gymCfg.invoice_prefix || ''}
                      onChange={(e) =>
                        setGymCfg((p) => ({ ...p, invoice_prefix: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">GSTIN</label>
                    <input
                      type="text"
                      value={gymCfg.gst_number || ''}
                      onChange={(e) =>
                        setGymCfg((p) => ({ ...p, gst_number: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">GST %</label>
                    <input
                      type="number"
                      step="0.01"
                      value={gymCfg.gst_percentage ?? 0}
                      onChange={(e) =>
                        setGymCfg((p) => ({ ...p, gst_percentage: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-semibold rounded-xl transition cursor-pointer"
                >
                  Save Settings
                </button>
              </form>

              <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-white">Custom Membership Plans</h3>
                <form onSubmit={addCustomPlan} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Plan Name (e.g. Strength + Cardio)"
                    value={planForm.name}
                    onChange={(e) => setPlanForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="number"
                      min="1"
                      required
                      placeholder="Months"
                      value={planForm.duration_months}
                      onChange={(e) =>
                        setPlanForm((p) => ({ ...p, duration_months: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                    <input
                      type="number"
                      min="1"
                      required
                      placeholder="Price (₹)"
                      value={planForm.price}
                      onChange={(e) => setPlanForm((p) => ({ ...p, price: e.target.value }))}
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-semibold rounded-xl transition cursor-pointer"
                  >
                    Add Plan
                  </button>
                </form>
                <div className="space-y-1.5 pt-2">
                  {plans.map((p) => (
                    <div
                      key={p.id}
                      className="flex justify-between text-xs bg-slate-950 border border-slate-800/80 px-3.5 py-2.5 rounded-xl"
                    >
                      <span>
                        {p.name} ({p.duration_months}M)
                      </span>
                      <span className="text-emerald-400 font-bold">{formatINR(p.price)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </Layout>
  );
}