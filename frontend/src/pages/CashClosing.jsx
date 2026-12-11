import { useEffect, useState } from 'react';
import {
  IndianRupee,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Loader2,
  Calendar,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';

const todayISO = () => new Date().toISOString().split('T')[0];

const getStoredRole = () => {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw)?.role || 'owner' : 'owner';
  } catch {
    return 'owner';
  }
};

export default function CashClosing() {
  const [date, setDate] = useState(todayISO());
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [actualCash, setActualCash] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [verifyingId, setVerifyingId] = useState(null);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const isOwner = getStoredRole() !== 'staff';

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchClosing = async (targetDate = date) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/cash-closing/', { params: { date: targetDate } });
      setData(res.data);
      setActualCash('');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load cash closing data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClosing(date);
  }, [date]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (actualCash === '' || Number.isNaN(Number(actualCash)) || Number(actualCash) < 0) {
      setError('Enter a valid actual cash amount.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/cash-closing/', {
        closing_date: date,
        actual_cash: Number(actualCash),
        notes: notes.trim(),
      });
      showToast(res.data.message || 'Daily cash closing submitted.');
      setActualCash('');
      setNotes('');
      fetchClosing(date);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not submit cash closing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (id) => {
    setVerifyingId(id);
    setError('');
    try {
      const res = await api.patch(`/cash-closing/${id}/verify/`);
      showToast(res.data.message || 'Closing verified.');
      fetchClosing(date);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not verify closing.');
    } finally {
      setVerifyingId(null);
    }
  };

  const live = data?.live_summary || {};
  const todayClosing = data?.today_closing;
  const hasActualInput = actualCash !== '' && !Number.isNaN(Number(actualCash));
  const previewDiff = hasActualInput ? Number(actualCash) - Number(live.expected_cash || 0) : 0;

  return (
    <Layout title="Daily Cash Closing">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-2xl font-bold">Daily Cash Closing</h2>
          <p className="text-slate-400 text-sm">
            Expected Cash = Cash Collection − Today&apos;s Expenses
          </p>
        </div>
        <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2">
          <Calendar className="w-4 h-4 text-slate-400" />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="bg-transparent text-sm text-white focus:outline-none"
          />
        </div>
      </div>

      {toast && (
        <div className="mb-4 p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {toast}
        </div>
      )}
      {error && (
        <div className="mb-4 p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-20 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <>
          {/* Live Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Cash Collection</p>
              <p className="text-xl font-bold text-emerald-400 mt-1">
                ₹{live.cash_collection || 0}
              </p>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">UPI Collection</p>
              <p className="text-xl font-bold text-sky-400 mt-1">₹{live.upi_collection || 0}</p>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Today&apos;s Expenses</p>
              <p className="text-xl font-bold text-rose-400 mt-1">
                ₹{live.total_expenses || 0}
              </p>
            </div>
            <div className="bg-slate-900 border border-emerald-500/30 rounded-2xl p-4">
              <p className="text-xs text-slate-400">Expected Cash in Drawer</p>
              <p className="text-xl font-bold text-white mt-1">₹{live.expected_cash || 0}</p>
            </div>
          </div>

          {/* Submit Form or Already Submitted Banner */}
          {todayClosing ? (
            <div
              className={`mb-6 p-5 rounded-2xl border ${
                todayClosing.has_discrepancy
                  ? 'bg-amber-500/10 border-amber-500/30'
                  : 'bg-emerald-500/10 border-emerald-500/30'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-white flex items-center gap-2">
                    {todayClosing.has_discrepancy ? (
                      <AlertTriangle className="w-5 h-5 text-amber-400" />
                    ) : (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    )}
                    Closing Submitted for {date}
                  </p>
                  <p className="text-xs text-slate-300 mt-1">
                    Expected: ₹{todayClosing.expected_cash} • Actual: ₹{todayClosing.actual_cash} •
                    Difference:{' '}
                    <strong
                      className={
                        todayClosing.difference === 0 ? 'text-emerald-400' : 'text-amber-400'
                      }
                    >
                      ₹{todayClosing.difference}
                    </strong>{' '}
                    • By {todayClosing.submitted_by}
                  </p>
                  {todayClosing.notes && (
                    <p className="text-xs text-slate-400 mt-1">Note: {todayClosing.notes}</p>
                  )}
                </div>

                {todayClosing.is_verified ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-semibold">
                    <ShieldCheck className="w-4 h-4" />
                    Verified by {todayClosing.verified_by}
                  </span>
                ) : isOwner ? (
                  <button
                    type="button"
                    onClick={() => handleVerify(todayClosing.id)}
                    disabled={verifyingId === todayClosing.id}
                    className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold rounded-xl cursor-pointer"
                  >
                    {verifyingId === todayClosing.id ? 'Verifying...' : 'Verify Closing'}
                  </button>
                ) : (
                  <span className="text-xs text-amber-300">Owner verification pending</span>
                )}
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5 mb-6 space-y-4"
            >
              <h3 className="text-base font-bold flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-emerald-400" />
                Submit Cash Closing ({date})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Actual Cash Counted (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={actualCash}
                    onChange={(e) => setActualCash(e.target.value)}
                    placeholder="e.g. 1500"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Notes / Discrepancy Reason (Optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Change or petty cash note"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {hasActualInput && previewDiff !== 0 && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Discrepancy Alert: Difference is <strong>₹{previewDiff}</strong>. An alert will
                    be logged for the owner upon submission.
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-sm font-semibold rounded-xl flex items-center gap-2 cursor-pointer"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Submit Daily Closing
              </button>
            </form>
          )}

          {/* History Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800">
              <h3 className="text-sm font-bold">Recent Closings History</h3>
            </div>
            {!data?.history?.length ? (
              <div className="p-8 text-center text-slate-500 text-sm">
                No cash closings submitted yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-950/70 border-b border-slate-800 text-slate-400 text-xs uppercase">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Cash / UPI</th>
                      <th className="px-4 py-3">Expected</th>
                      <th className="px-4 py-3">Actual</th>
                      <th className="px-4 py-3">Diff</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {data.history.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-medium text-white whitespace-nowrap">
                          {c.closing_date}
                          <p className="text-[11px] text-slate-400">{c.submitted_by}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          ₹{c.cash_collection} /{' '}
                          <span className="text-sky-400">₹{c.upi_collection}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-300">₹{c.expected_cash}</td>
                        <td className="px-4 py-3 text-white font-medium">₹{c.actual_cash}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${
                              c.difference === 0 ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            ₹{c.difference}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {c.is_verified ? (
                            <span className="px-2.5 py-1 rounded-full text-xs bg-emerald-500/15 text-emerald-400">
                              Verified
                            </span>
                          ) : isOwner ? (
                            <button
                              type="button"
                              onClick={() => handleVerify(c.id)}
                              disabled={verifyingId === c.id}
                              className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 text-xs font-medium cursor-pointer"
                            >
                              Verify
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Pending</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </Layout>
  );
}