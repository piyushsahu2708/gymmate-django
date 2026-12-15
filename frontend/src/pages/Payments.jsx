import { useEffect, useState } from 'react';
import {
  Plus,
  Download,
  Edit2,
  X,
  Loader2,
  CheckCircle2,
  Search,
  FileText,
  IndianRupee,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

export default function Payments() {
  const [payments, setPayments] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);

  // Collect / Renew Modal State
  const [collectOpen, setCollectOpen] = useState(false);
  const [paymentType, setPaymentType] = useState('due'); // 'due' or 'renew'
  const [collectForm, setCollectForm] = useState({
    member_id: '',
    amount: '',
    plan_fees: '',
    renew_months: 1,
    payment_mode: 'upi',
  });
  const [saving, setSaving] = useState(false);

  // Edit Payment Modal State
  const [editPayment, setEditPayment] = useState(null);
  const [editForm, setEditForm] = useState({ amount: '', payment_mode: 'upi' });
  const [editSaving, setEditSaving] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      const [payRes, memRes] = await Promise.all([
        api.get('/payments/'),
        api.get('/members/'),
      ]);
      setPayments(Array.isArray(payRes.data) ? payRes.data : payRes.data?.results || []);
      setMembers(Array.isArray(memRes.data) ? memRes.data : memRes.data?.results || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Payments load nahi ho paye.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const memberMap = {};
  members.forEach((m) => {
    memberMap[m.id] = m;
  });

  const getMemberName = (p) =>
    p.member_name || memberMap[p.member]?.name || `Member #${p.member}`;

  const getMemberPhone = (p) =>
    p.member_phone || memberMap[p.member]?.phone || '';

  const openCollectModal = () => {
    setPaymentType('due');
    setCollectForm({
      member_id: '',
      amount: '',
      plan_fees: '',
      renew_months: 1,
      payment_mode: 'upi',
    });
    setCollectOpen(true);
  };

  const handleMemberSelect = (memberId) => {
    const selected = memberMap[Number(memberId)];
    if (!selected) {
      setCollectForm((prev) => ({ ...prev, member_id: memberId }));
      return;
    }

    if (paymentType === 'due') {
      setCollectForm((prev) => ({
        ...prev,
        member_id: memberId,
        amount: Number(selected.pending_due) > 0 ? String(selected.pending_due) : '',
      }));
    } else {
      setCollectForm((prev) => ({
        ...prev,
        member_id: memberId,
        plan_fees: String(selected.fees_amount || 1000),
        amount: String(selected.fees_amount || 1000),
      }));
    }
  };

  const handleTypeSwitch = (type) => {
    setPaymentType(type);
    const selected = memberMap[Number(collectForm.member_id)];
    if (!selected) return;

    if (type === 'due') {
      setCollectForm((prev) => ({
        ...prev,
        amount: Number(selected.pending_due) > 0 ? String(selected.pending_due) : '',
      }));
    } else {
      setCollectForm((prev) => ({
        ...prev,
        plan_fees: String(selected.fees_amount || 1000),
        amount: String(selected.fees_amount || 1000),
      }));
    }
  };

  const handleCollectSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    const payload = {
      member_id: Number(collectForm.member_id),
      amount: Number(collectForm.amount),
      payment_mode: collectForm.payment_mode,
      renew_months: paymentType === 'renew' ? Number(collectForm.renew_months) : 0,
    };

    if (paymentType === 'renew') {
      payload.plan_fees = Number(collectForm.plan_fees || collectForm.amount);
    }

    try {
      const res = await api.post('/payments/', payload);
      showToast(res.data.message || 'Payment save ho gayi aur invoice bhej diya gaya!');
      setCollectOpen(false);
      fetchData();
    } catch (err) {
      setError(err.response?.data?.error || 'Payment save nahi ho payi.');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (p) => {
    setEditPayment(p);
    setEditForm({
      amount: String(p.amount),
      payment_mode: p.payment_mode || 'cash',
    });
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editPayment) return;
    setEditSaving(true);
    setError('');

    try {
      const res = await api.patch(`/payments/${editPayment.id}/`, {
        amount: Number(editForm.amount),
        payment_mode: editForm.payment_mode,
      });
      showToast(res.data.message || 'Payment update ho gayi!');
      setEditPayment(null);
      fetchData();
    } catch (err) {
      setError(err.response?.data?.error || 'Payment edit nahi ho payi.');
    } finally {
      setEditSaving(false);
    }
  };

  const handleDownloadInvoice = async (p) => {
    setDownloadingId(p.id);
    setError('');
    try {
      const res = await api.get(`/payments/${p.id}/invoice/`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${p.invoice_number || `INV-${p.id}`}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError('PDF Invoice download nahi ho paya. Dobara try karein.');
    } finally {
      setDownloadingId(null);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try {
      return new Date(dateStr).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateStr;
    }
  };

  const filteredPayments = payments.filter((p) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      getMemberName(p).toLowerCase().includes(q) ||
      getMemberPhone(p).toLowerCase().includes(q) ||
      String(p.invoice_number || '').toLowerCase().includes(q)
    );
  });

  const totalCollected = filteredPayments.reduce(
    (sum, p) => sum + Number(p.amount || 0),
    0
  );
  const upiTotal = filteredPayments
    .filter((p) => p.payment_mode === 'upi')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const cashTotal = filteredPayments
    .filter((p) => p.payment_mode === 'cash')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  return (
    <Layout title="Payments & Invoices">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Payments & Invoices</h2>
          <p className="text-slate-400 text-xs sm:text-sm mt-0.5">
            Fees collect karein, plans renew karein aur PDF invoices download karein
          </p>
        </div>

        <button
          type="button"
          onClick={openCollectModal}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold rounded-xl transition shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Collect Fees / Renew</span>
        </button>
      </div>

      {/* Toast & Error */}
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

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5 tabular-nums">
        <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-1.5">
            <span className="font-medium">Total Collected</span>
            <span className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <IndianRupee className="w-4 h-4 text-emerald-400" />
            </span>
          </div>
          <p className="text-2xl font-bold text-white">{formatINR(totalCollected)}</p>
        </div>

        <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4">
          <p className="text-slate-400 text-xs font-medium mb-1.5">UPI Collection</p>
          <p className="text-2xl font-bold text-sky-400">{formatINR(upiTotal)}</p>
        </div>

        <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4">
          <p className="text-slate-400 text-xs font-medium mb-1.5">Cash Collection</p>
          <p className="text-2xl font-bold text-amber-400">{formatINR(cashTotal)}</p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative mb-5">
        <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Member naam, phone ya invoice number search karein..."
          className="w-full min-h-[42px] pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
        />
      </div>

      {/* Payments Mobile Cards & Desktop Table */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-20 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filteredPayments.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-400 text-sm">
          Abhi koi payment record nahi mila.
        </div>
      ) : (
        <>
          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3 tabular-nums">
            {filteredPayments.map((p) => (
              <div
                key={p.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{getMemberName(p)}</p>
                    <p className="text-xs text-slate-400 font-mono truncate mt-0.5">
                      {p.invoice_number || `INV-${p.id}`} • {formatDate(p.payment_date)}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-medium uppercase shrink-0 ${
                      p.payment_mode === 'upi'
                        ? 'bg-sky-500/15 text-sky-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    {p.payment_mode}
                  </span>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-slate-800/80">
                  <p className="text-lg font-bold text-white">{formatINR(p.amount)}</p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadInvoice(p)}
                      disabled={downloadingId === p.id}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-medium cursor-pointer disabled:opacity-60"
                    >
                      {downloadingId === p.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(p)}
                      aria-label="Edit payment"
                      className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950/70 border-b border-slate-800 text-slate-400 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-3">Invoice</th>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 tabular-nums">
                  {filteredPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-xs text-emerald-400 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5" />
                          {p.invoice_number || `INV-${p.id}`}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{getMemberName(p)}</p>
                        {getMemberPhone(p) && (
                          <p className="text-xs text-slate-400">{getMemberPhone(p)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-white">
                        {formatINR(p.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-medium uppercase ${
                            p.payment_mode === 'upi'
                              ? 'bg-sky-500/15 text-sky-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {p.payment_mode}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400 text-xs whitespace-nowrap">
                        {formatDate(p.payment_date)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDownloadInvoice(p)}
                            disabled={downloadingId === p.id}
                            title="Download PDF Invoice"
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 text-xs font-medium cursor-pointer disabled:opacity-60"
                          >
                            {downloadingId === p.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(p)}
                            title="Edit Payment"
                            className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Collect Due / Renew Modal */}
      {collectOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Fees Collect / Plan Renew</h3>
              <button
                type="button"
                onClick={() => setCollectOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Type Toggle */}
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800 mb-4">
              <button
                type="button"
                onClick={() => handleTypeSwitch('due')}
                className={`min-h-[38px] py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  paymentType === 'due'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Pending Due Clear
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('renew')}
                className={`min-h-[38px] py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  paymentType === 'renew'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Plan Renew Karein
              </button>
            </div>

            <form onSubmit={handleCollectSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Member Select Karein *</label>
                <select
                  required
                  value={collectForm.member_id}
                  onChange={(e) => handleMemberSelect(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="">-- Member chunein --</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.phone}) — Due: {formatINR(m.pending_due)} | {m.status}
                    </option>
                  ))}
                </select>
              </div>

              {paymentType === 'renew' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Renew Duration</label>
                    <select
                      value={collectForm.renew_months}
                      onChange={(e) =>
                        setCollectForm({ ...collectForm, renew_months: e.target.value })
                      }
                      className="w-full min-h-[42px] px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                    >
                      <option value={1}>1 Month</option>
                      <option value={3}>3 Months</option>
                      <option value={6}>6 Months</option>
                      <option value={12}>12 Months</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Total Plan Fees (₹)</label>
                    <input
                      type="number"
                      required
                      min="1"
                      value={collectForm.plan_fees}
                      onChange={(e) =>
                        setCollectForm({ ...collectForm, plan_fees: e.target.value })
                      }
                      placeholder="1000"
                      className="w-full min-h-[42px] px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  {paymentType === 'renew' ? 'Abhi Kitna Paid Hua (₹) *' : 'Received Amount (₹) *'}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={collectForm.amount}
                  onChange={(e) =>
                    setCollectForm({ ...collectForm, amount: e.target.value })
                  }
                  placeholder="e.g. 500"
                  className="w-full min-h-[42px] px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Payment Mode</label>
                <div className="flex gap-3">
                  {['upi', 'cash'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        setCollectForm({ ...collectForm, payment_mode: mode })
                      }
                      className={`flex-1 min-h-[42px] py-2 rounded-xl text-sm font-medium uppercase border cursor-pointer ${
                        collectForm.payment_mode === mode
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] py-2.5 mt-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Payment Save & Invoice Bhejein
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Payment Modal */}
      {editPayment && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm p-6">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold">Payment Edit Karein</h3>
              <button
                type="button"
                onClick={() => setEditPayment(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-amber-400 mb-4">
              Note: Har payment edit Owner ke Security Log mein record hoga.
            </p>

            <form onSubmit={handleEditSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Amount (₹)</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={editForm.amount}
                  onChange={(e) => setEditForm({ ...editForm, amount: e.target.value })}
                  className="w-full min-h-[42px] px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Payment Mode</label>
                <div className="flex gap-3">
                  {['upi', 'cash'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setEditForm({ ...editForm, payment_mode: mode })}
                      className={`flex-1 min-h-[42px] py-2 rounded-xl text-sm font-medium uppercase border cursor-pointer ${
                        editForm.payment_mode === mode
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={editSaving}
                className="w-full min-h-[44px] py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                {editSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                Update Save Karein
              </button>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}