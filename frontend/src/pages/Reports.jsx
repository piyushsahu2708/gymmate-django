import { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Download,
  UserCheck,
  RotateCcw,
  Trash2,
  Shield,
  CheckCircle2,
  XCircle,
  Loader2,
  Share2,
  Clock,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

const formatNum = (val) => Number(val || 0).toLocaleString('en-IN');

const todayISO = () => new Date().toISOString().split('T')[0];

const getStoredRole = () => {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw)?.role || 'owner' : 'owner';
  } catch {
    return 'owner';
  }
};

export default function Reports() {
  const isOwner = getStoredRole() !== 'staff';
  const [activeTab, setActiveTab] = useState(isOwner ? 'summary' : 'attendance');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // 1. Daily Summary State
  const [summaryDate, setSummaryDate] = useState(todayISO());
  const [summary, setSummary] = useState(null);

  // 2. Attendance Reports State
  const [reportType, setReportType] = useState('monthly');
  const [attReport, setAttReport] = useState(null);
  const [exporting, setExporting] = useState('');

  // 3. Manual Attendance State
  const [members, setMembers] = useState([]);
  const [manualForm, setManualForm] = useState({
    member_id: '',
    date: todayISO(),
    time: new Date().toTimeString().slice(0, 5),
    reason: '',
  });
  const [marking, setMarking] = useState(false);

  // 4. Refunds State
  const [refunds, setRefunds] = useState([]);
  const [refundBusyId, setRefundBusyId] = useState(null);

  // 5. Recycle Bin State
  const [deletedMembers, setDeletedMembers] = useState([]);
  const [binBusyId, setBinBusyId] = useState(null);

  // 6. Staff Logins State
  const [loginLogs, setLoginLogs] = useState([]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadTabData = async () => {
    setLoading(true);
    setError('');
    try {
      if (activeTab === 'summary' && isOwner) {
        const res = await api.get('/reports/daily-summary/', {
          params: { date: summaryDate },
        });
        setSummary(res.data);
      } else if (activeTab === 'attendance') {
        const res = await api.get('/attendance/reports/', {
          params: { type: reportType },
        });
        setAttReport(res.data);
      } else if (activeTab === 'manual') {
        const res = await api.get('/members/');
        setMembers(Array.isArray(res.data) ? res.data : res.data?.results || []);
      } else if (activeTab === 'refunds') {
        const res = await api.get('/refunds/');
        setRefunds(Array.isArray(res.data) ? res.data : res.data?.results || []);
      } else if (activeTab === 'recycle' && isOwner) {
        const res = await api.get('/members/recycle-bin/');
        setDeletedMembers(res.data?.deleted_members || []);
      } else if (activeTab === 'logins' && isOwner) {
        const res = await api.get('/staff/login-history/');
        setLoginLogs(Array.isArray(res.data) ? res.data : res.data?.results || []);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Data load nahi ho paya.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTabData();
  }, [activeTab, summaryDate, reportType]);

  const handleExportAttendance = async (format) => {
    setExporting(format);
    setError('');
    try {
      const res = await api.get('/attendance/reports/', {
        params: { type: reportType, format },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `attendance_${reportType}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast(`Attendance ${format.toUpperCase()} download ho gayi!`);
    } catch {
      setError('Export fail ho gaya.');
    } finally {
      setExporting('');
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    setMarking(true);
    setError('');
    try {
      const res = await api.post('/attendance/manual/', manualForm);
      showToast(res.data.message || 'Manual attendance mark ho gayi!');
      setManualForm((prev) => ({ ...prev, member_id: '', reason: '' }));
    } catch (err) {
      setError(err.response?.data?.error || 'Attendance mark nahi ho payi.');
    } finally {
      setMarking(false);
    }
  };

  const handleRefundAction = async (id, action) => {
    setRefundBusyId(id);
    setError('');
    try {
      const res = await api.patch(`/refunds/${id}/action/`, { action });
      showToast(res.data.message || `Refund ${action} ho gaya!`);
      loadTabData();
    } catch (err) {
      setError(err.response?.data?.error || 'Action fail ho gaya.');
    } finally {
      setRefundBusyId(null);
    }
  };

  const handleRestore = async (id) => {
    setBinBusyId(id);
    setError('');
    try {
      const res = await api.post(`/members/${id}/restore/`);
      showToast(res.data.message || 'Member restore ho gaya!');
      loadTabData();
    } catch (err) {
      setError(err.response?.data?.error || 'Restore nahi ho paya.');
    } finally {
      setBinBusyId(null);
    }
  };

  const handlePermanentDelete = async (m) => {
    if (!window.confirm(`"${m.name}" ko permanently delete karna hai? Yeh wapas nahi aayega.`)) return;
    setBinBusyId(m.id);
    setError('');
    try {
      const res = await api.delete(`/members/${m.id}/permanent-delete/`);
      showToast(res.data.message || 'Permanently delete ho gaya.');
      loadTabData();
    } catch (err) {
      setError(err.response?.data?.error || 'Delete nahi ho paya.');
    } finally {
      setBinBusyId(null);
    }
  };

  const shareSummaryWhatsApp = () => {
    if (!summary) return;
    const text = `*${summary.gym_name} - DAILY REPORT*
Date: ${summary.date}
Total Members: ${formatNum(summary.total_members)}
Today's Attendance: ${formatNum(summary.todays_attendance)}
New Members: ${formatNum(summary.new_members)}

*TODAY'S COLLECTION*
Cash: ${formatINR(summary.cash_collection)}
UPI: ${formatINR(summary.upi_collection)}
Total: ${formatINR(summary.total_collection)}

Pending Payments: ${formatINR(summary.pending_payments)}
Expiring Soon: ${formatNum(summary.expiring_memberships)}
Inactive (7d+): ${formatNum(summary.inactive_members)}
Today's Expenses: ${formatINR(summary.todays_expenses)}
*NET CASH FLOW: ${formatINR(summary.net_daily_cash_flow)}*`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const tabs = [
    ...(isOwner ? [{ key: 'summary', label: 'Daily Summary', icon: BarChart3 }] : []),
    { key: 'attendance', label: 'Attendance Reports', icon: Calendar },
    { key: 'manual', label: 'Manual Attendance', icon: UserCheck },
    { key: 'refunds', label: 'Refunds', icon: RotateCcw },
    ...(isOwner ? [{ key: 'recycle', label: 'Recycle Bin', icon: Trash2 }] : []),
    ...(isOwner ? [{ key: 'logins', label: 'Staff Logins', icon: Shield }] : []),
  ];

  return (
    <Layout title="Reports & Management">
      <div className="mb-5">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Reports & Management</h2>
        <p className="text-slate-400 text-xs sm:text-sm mt-0.5">
          Daily summary, attendance reports, manual check-in, refunds aur recycle bin
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-6 bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === t.key
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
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

      {/* TAB 1: DAILY OWNER SUMMARY */}
      {activeTab === 'summary' && isOwner && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="date"
              value={summaryDate}
              onChange={(e) => setSummaryDate(e.target.value)}
              className="min-h-[42px] px-3.5 py-2 bg-slate-900 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
            />
            {summary && (
              <button
                type="button"
                onClick={shareSummaryWhatsApp}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold rounded-xl transition cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>Share on WhatsApp</span>
              </button>
            )}
          </div>

          {loading || !summary ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="h-24 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
              {[
                {
                  label: 'Total Members',
                  value: formatNum(summary.total_members),
                  color: 'text-white',
                },
                {
                  label: "Today's Attendance",
                  value: formatNum(summary.todays_attendance),
                  color: 'text-sky-400',
                },
                {
                  label: 'New Members Today',
                  value: formatNum(summary.new_members),
                  color: 'text-emerald-400',
                },
                {
                  label: 'Cash Collection',
                  value: formatINR(summary.cash_collection),
                  color: 'text-emerald-400',
                },
                {
                  label: 'UPI Collection',
                  value: formatINR(summary.upi_collection),
                  color: 'text-sky-400',
                },
                {
                  label: 'Total Collection',
                  value: formatINR(summary.total_collection),
                  color: 'text-emerald-300',
                },
                {
                  label: "Today's Expenses",
                  value: formatINR(summary.todays_expenses),
                  color: 'text-rose-400',
                },
                {
                  label: 'Net Daily Cash Flow',
                  value: formatINR(summary.net_daily_cash_flow),
                  color: 'text-emerald-400',
                },
                {
                  label: 'Pending Payments',
                  value: formatINR(summary.pending_payments),
                  color: 'text-amber-400',
                },
                {
                  label: 'Expiring Soon (3d)',
                  value: formatNum(summary.expiring_memberships),
                  color: 'text-amber-400',
                },
                {
                  label: 'Inactive (7d+)',
                  value: formatNum(summary.inactive_members),
                  color: 'text-rose-400',
                },
                {
                  label: 'Refunds Today',
                  value: formatINR(summary.refunds_today),
                  color: 'text-rose-300',
                },
              ].map((card) => (
                <div
                  key={card.label}
                  className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4"
                >
                  <p className="text-xs text-slate-400 font-medium">{card.label}</p>
                  <p className={`text-xl sm:text-2xl font-bold mt-1.5 ${card.color}`}>
                    {card.value}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ATTENDANCE REPORTS */}
      {activeTab === 'attendance' && (
        <div className="space-y-4 tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
              {['daily', 'weekly', 'monthly'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setReportType(t)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition cursor-pointer ${
                    reportType === t
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleExportAttendance('xlsx')}
                disabled={Boolean(exporting)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-emerald-400 text-xs font-medium rounded-xl transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportAttendance('csv')}
                disabled={Boolean(exporting)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-medium rounded-xl transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {loading || !attReport ? (
            <div className="p-8 text-center text-slate-400 text-sm">Report load ho rahi hai...</div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
                <h3 className="text-sm font-bold text-white mb-3 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-400" />
                  <span>Peak Hours (Total Check-ins: {formatNum(attReport.total_checkins)})</span>
                </h3>
                {!attReport.peak_hours?.length ? (
                  <p className="text-xs text-slate-500">Is period mein koi check-in nahi hai.</p>
                ) : (
                  <div className="space-y-2">
                    {attReport.peak_hours.map((p) => (
                      <div
                        key={p.hour}
                        className="flex items-center justify-between text-sm bg-slate-950 border border-slate-800/80 px-3.5 py-2.5 rounded-xl"
                      >
                        <span className="text-slate-300">{p.hour}</span>
                        <span className="font-bold text-emerald-400">
                          {formatNum(p.checkins)} check-ins
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5">
                <h3 className="text-sm font-bold text-white mb-3">Top Regular Members</h3>
                {!attReport.member_wise?.length ? (
                  <p className="text-xs text-slate-500">Koi data nahi mila.</p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto">
                    {attReport.member_wise.map((m) => (
                      <div
                        key={m.member_id}
                        className="flex items-center justify-between text-sm bg-slate-950 border border-slate-800/80 px-3.5 py-2.5 rounded-xl"
                      >
                        <div className="min-w-0">
                          <p className="text-white font-medium truncate">{m.name}</p>
                          <p className="text-xs text-slate-500 truncate">{m.phone}</p>
                        </div>
                        <span className="font-bold text-sky-400 shrink-0">
                          {formatNum(m.visits)} days
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MANUAL ATTENDANCE */}
      {activeTab === 'manual' && (
        <form
          onSubmit={handleManualSubmit}
          className="bg-slate-900/95 border border-slate-800 rounded-2xl p-5 sm:p-6 max-w-xl space-y-4"
        >
          <h3 className="text-base font-bold text-white">Manual Attendance Mark Karein</h3>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Select Member *</label>
            <select
              required
              value={manualForm.member_id}
              onChange={(e) => setManualForm((p) => ({ ...p, member_id: e.target.value }))}
              className="w-full min-h-[42px] px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="">-- Member chunein --</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.phone})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Date *</label>
              <input
                type="date"
                required
                value={manualForm.date}
                onChange={(e) => setManualForm((p) => ({ ...p, date: e.target.value }))}
                className="w-full min-h-[42px] px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Time *</label>
              <input
                type="time"
                required
                value={manualForm.time}
                onChange={(e) => setManualForm((p) => ({ ...p, time: e.target.value }))}
                className="w-full min-h-[42px] px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Reason *</label>
            <input
              type="text"
              required
              value={manualForm.reason}
              onChange={(e) => setManualForm((p) => ({ ...p, reason: e.target.value }))}
              placeholder="e.g. Phone battery dead / QR scan issue"
              className="w-full min-h-[42px] px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            disabled={marking}
            className="min-h-[44px] px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-sm font-semibold rounded-xl flex items-center gap-2 transition cursor-pointer"
          >
            {marking && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>Mark Manual Attendance</span>
          </button>
        </form>
      )}

      {/* TAB 4: REFUNDS */}
      {activeTab === 'refunds' && (
        <div className="bg-slate-900/95 border border-slate-800 rounded-2xl overflow-hidden tabular-nums">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Load ho raha hai...</div>
          ) : refunds.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">Abhi koi refund record nahi hai.</div>
          ) : (
            <div className="divide-y divide-slate-800">
              {refunds.map((r) => (
                <div
                  key={r.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white">
                      {r.member_name} —{' '}
                      <span className="text-rose-400">{formatINR(r.amount)}</span>
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {r.invoice_number} • Reason: {r.reason} • By {r.requested_by} ({r.created_at})
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {r.status === 'pending' && isOwner ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleRefundAction(r.id, 'approve')}
                          disabled={refundBusyId === r.id}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold transition cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRefundAction(r.id, 'reject')}
                          disabled={refundBusyId === r.id}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-semibold transition cursor-pointer"
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${
                          r.status === 'approved'
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : r.status === 'rejected'
                            ? 'bg-rose-500/15 text-rose-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {r.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: RECYCLE BIN */}
      {activeTab === 'recycle' && isOwner && (
        <div className="bg-slate-900/95 border border-slate-800 rounded-2xl overflow-hidden tabular-nums">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Load ho raha hai...</div>
          ) : deletedMembers.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">Recycle Bin khali hai.</div>
          ) : (
            <div className="divide-y divide-slate-800">
              {deletedMembers.map((m) => (
                <div
                  key={m.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">
                      {m.name} ({m.phone})
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Deleted: {m.deleted_at} by {m.deleted_by} • {formatNum(m.days_left)} days left to
                      restore
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRestore(m.id)}
                      disabled={binBusyId === m.id}
                      className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePermanentDelete(m)}
                      disabled={binBusyId === m.id}
                      className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold transition cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Delete Forever</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 6: STAFF LOGIN HISTORY */}
      {activeTab === 'logins' && isOwner && (
        <div className="bg-slate-900/95 border border-slate-800 rounded-2xl overflow-hidden tabular-nums">
          {loading ? (
            <div className="p-8 text-center text-slate-400 text-sm">Load ho raha hai...</div>
          ) : loginLogs.length === 0 ? (
            <div className="p-8 text-center text-slate-500 text-sm">
              Abhi koi login history nahi hai.
            </div>
          ) : (
            <>
              <div className="md:hidden divide-y divide-slate-800">
                {loginLogs.map((l) => (
                  <div key={l.id} className="p-4 space-y-1">
                    <p className="font-medium text-sm text-white">
                      {l.staff_name}{' '}
                      <span className="text-xs text-slate-400 capitalize">({l.role})</span>
                    </p>
                    <p className="text-xs text-slate-300">{l.login_time}</p>
                    <p className="text-xs text-slate-400">
                      {l.device_info} {l.ip_address ? `• ${l.ip_address}` : ''}
                    </p>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-950/70 border-b border-slate-800 text-slate-400 text-xs uppercase">
                    <tr>
                      <th className="px-4 py-3">Staff</th>
                      <th className="px-4 py-3">Login Time</th>
                      <th className="px-4 py-3">Device / IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {loginLogs.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-medium text-white">
                          {l.staff_name}{' '}
                          <span className="text-xs text-slate-400 capitalize">({l.role})</span>
                        </td>
                        <td className="px-4 py-3 text-slate-300">{l.login_time}</td>
                        <td className="px-4 py-3 text-xs text-slate-400">
                          {l.device_info} {l.ip_address ? `• ${l.ip_address}` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </Layout>
  );
}