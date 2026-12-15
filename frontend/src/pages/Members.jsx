import { useEffect, useState } from 'react';
import {
  Plus,
  Upload,
  Download,
  Search,
  Edit2,
  Trash2,
  MessageCircle,
  IndianRupee,
  FileText,
  Snowflake,
  X,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';

const todayISO = () => new Date().toISOString().split('T')[0];

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;

const addMonthsISO = (dateStr, months) => {
  const d = new Date(dateStr || todayISO());
  const day = d.getDate();
  d.setMonth(d.getMonth() + Number(months || 1));
  if (d.getDate() < day) d.setDate(0);
  return d.toISOString().split('T')[0];
};

const addDaysISO = (dateStr, days) => {
  const d = new Date(dateStr || todayISO());
  d.setDate(d.getDate() + Number(days || 0));
  return d.toISOString().split('T')[0];
};

const diffDaysInclusive = (startStr, endStr) => {
  if (!startStr || !endStr) return 0;
  const s = new Date(startStr);
  const e = new Date(endStr);
  const diff = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
  return diff > 0 ? diff : 0;
};

const emptyForm = () => ({
  name: '',
  phone: '',
  email: '',
  plan_months: 1,
  fees_amount: 1000,
  amount_paid: 1000,
  payment_mode: 'upi',
  join_date: todayISO(),
  expiry_date: addMonthsISO(todayISO(), 1),
});

const getStoredRole = () => {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return 'owner';
    const parsed = JSON.parse(raw);
    return parsed?.role || 'owner';
  } catch {
    return 'owner';
  }
};

function StatusBadge({ status }) {
  const normalized = String(status || 'active').toLowerCase();
  if (normalized === 'frozen') {
    return (
      <span className="px-2.5 py-1 rounded-full text-xs font-medium capitalize bg-sky-500/15 text-sky-300 shrink-0">
        Frozen
      </span>
    );
  }
  if (normalized === 'expired') {
    return (
      <span className="px-2.5 py-1 rounded-full text-xs font-medium capitalize bg-rose-500/15 text-rose-300 shrink-0">
        Expired
      </span>
    );
  }
  return (
    <span className="px-2.5 py-1 rounded-full text-xs font-medium capitalize bg-emerald-500/15 text-emerald-300 shrink-0">
      Active
    </span>
  );
}

export default function Members() {
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');

  const isOwner = getStoredRole() !== 'staff';

  // Add / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [saving, setSaving] = useState(false);

  // Bulk Add Modal
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState(null);

  // Payment History & Partial Payment Modal
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyData, setHistoryData] = useState(null);
  const [selectedMember, setSelectedMember] = useState(null);
  const [partialAmount, setPartialAmount] = useState('');
  const [partialMode, setPartialMode] = useState('upi');
  const [collecting, setCollecting] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);

  // Membership Freeze Modal
  const [freezeOpen, setFreezeOpen] = useState(false);
  const [freezeLoading, setFreezeLoading] = useState(false);
  const [freezeMember, setFreezeMember] = useState(null);
  const [freezeHistory, setFreezeHistory] = useState([]);
  const [freezeForm, setFreezeForm] = useState({
    start_date: todayISO(),
    end_date: addDaysISO(todayISO(), 6),
    reason: '',
  });
  const [freezing, setFreezing] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchMembers = async (q = search, st = statusFilter) => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (q.trim()) params.search = q.trim();
      if (st !== 'all') params.status = st;
      const res = await api.get('/members/', { params });
      setMembers(Array.isArray(res.data) ? res.data : res.data?.results || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load members. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMembers(search, statusFilter);
  }, [statusFilter]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchMembers(search, statusFilter);
  };

  const downloadMembersCsvFallback = (list) => {
    const headers = [
      'ID', 'Name', 'Phone', 'Email', 'PlanMonths',
      'JoinDate', 'ExpiryDate', 'Fees', 'Paid', 'PendingDue', 'Status',
    ];
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escapeCsv).join(','),
      ...list.map((m) =>
        [
          m.id,
          m.name,
          m.phone,
          m.email || '',
          m.plan_months,
          m.join_date || '',
          m.expiry_date || '',
          m.fees_amount,
          m.amount_paid,
          m.pending_due,
          m.status,
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `GymMate_members_${todayISO()}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleExport = async (format) => {
    setExporting(format);
    setError('');
    try {
      const params = { format };
      if (search.trim()) params.search = search.trim();
      if (statusFilter !== 'all') params.status = statusFilter;

      let res;
      try {
        res = await api.get('/export-members/', { params, responseType: 'blob' });
      } catch (firstErr) {
        if (firstErr.response?.status === 404) {
          res = await api.get('/members/export/', { params, responseType: 'blob' });
        } else {
          throw firstErr;
        }
      }

      const disposition = res.headers?.['content-disposition'] || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const ext = format === 'csv' ? 'csv' : 'xlsx';
      const filename = match?.[1] || `GymMate_members_${todayISO()}.${ext}`;

      const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);

      showToast(`Members ${ext.toUpperCase()} downloaded.`);
    } catch (err) {
      if (err.response?.status === 404 && members.length > 0) {
        downloadMembersCsvFallback(members);
        showToast('Exported CSV from current list.');
      } else {
        setError('Export failed. Please try again.');
      }
    } finally {
      setExporting('');
    }
  };

  const openPaymentHistory = async (m) => {
    setSelectedMember(m);
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryData(null);
    setPartialAmount(Number(m.pending_due) > 0 ? String(m.pending_due) : '');
    setPartialMode('upi');
    setError('');

    try {
      const res = await api.get(`/members/${m.id}/payments/`);
      setHistoryData(res.data);
      const due = res.data?.summary?.pending_due || 0;
      setPartialAmount(due > 0 ? String(due) : '');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load payment history.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleCollectPartial = async (e) => {
    e.preventDefault();
    if (!selectedMember) return;

    const amt = Number(partialAmount);
    if (!amt || amt <= 0) {
      setError('Enter a valid payment amount.');
      return;
    }

    setCollecting(true);
    setError('');
    try {
      const res = await api.post('/payments/', {
        member_id: selectedMember.id,
        amount: amt,
        payment_mode: partialMode,
        renew_months: 0,
      });
      showToast(res.data.message || 'Payment recorded.');

      const histRes = await api.get(`/members/${selectedMember.id}/payments/`);
      setHistoryData(histRes.data);
      const nextDue = histRes.data?.summary?.pending_due || 0;
      setPartialAmount(nextDue > 0 ? String(nextDue) : '');
      fetchMembers(search, statusFilter);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not save payment.');
    } finally {
      setCollecting(false);
    }
  };

  const handleDownloadReceipt = async (payment) => {
    setDownloadingId(payment.id);
    setError('');
    try {
      const res = await api.get(`/payments/${payment.id}/invoice/`, {
        responseType: 'blob',
      });
      const blobUrl = window.URL.createObjectURL(
        new Blob([res.data], { type: 'application/pdf' })
      );
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', `${payment.invoice_number || `INV-${payment.id}`}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      setError('Could not download PDF receipt.');
    } finally {
      setDownloadingId(null);
    }
  };

  const openFreezeModal = async (m) => {
    setFreezeMember(m);
    setFreezeOpen(true);
    setFreezeLoading(true);
    setFreezeHistory([]);
    setFreezeForm({
      start_date: todayISO(),
      end_date: addDaysISO(todayISO(), 6),
      reason: '',
    });
    setError('');

    try {
      const res = await api.get(`/members/${m.id}/freeze/`);
      setFreezeMember(res.data?.member || m);
      setFreezeHistory(res.data?.freezes || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load freeze history.');
    } finally {
      setFreezeLoading(false);
    }
  };

  const handleFreezeSubmit = async (e) => {
    e.preventDefault();
    if (!freezeMember) return;

    setFreezing(true);
    setError('');
    try {
      const res = await api.post(`/members/${freezeMember.id}/freeze/`, {
        start_date: freezeForm.start_date,
        end_date: freezeForm.end_date,
        reason: freezeForm.reason.trim(),
      });
      showToast(res.data.message || 'Membership frozen.');

      const histRes = await api.get(`/members/${freezeMember.id}/freeze/`);
      setFreezeMember(histRes.data?.member || freezeMember);
      setFreezeHistory(histRes.data?.freezes || []);
      setFreezeForm({
        start_date: todayISO(),
        end_date: addDaysISO(todayISO(), 6),
        reason: '',
      });
      fetchMembers(search, statusFilter);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not freeze membership.');
    } finally {
      setFreezing(false);
    }
  };

  const openAddModal = () => {
    setEditingMember(null);
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEditModal = (m) => {
    setEditingMember(m);
    setForm({
      name: m.name || '',
      phone: m.phone || '',
      email: m.email || '',
      plan_months: m.plan_months || 1,
      fees_amount: m.fees_amount || 0,
      amount_paid: m.amount_paid || 0,
      payment_mode: 'upi',
      join_date: m.join_date || todayISO(),
      expiry_date: m.expiry_date || todayISO(),
    });
    setModalOpen(true);
  };

  const handleFormChange = (field, value) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (!editingMember && (field === 'plan_months' || field === 'join_date')) {
        next.expiry_date = addMonthsISO(next.join_date, next.plan_months);
      }
      return next;
    });
  };

  const handleSaveMember = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      plan_months: Number(form.plan_months),
      fees_amount: Number(form.fees_amount),
      amount_paid: Number(form.amount_paid),
      join_date: form.join_date,
      expiry_date: form.expiry_date,
    };

    try {
      if (editingMember) {
        const res = await api.patch(`/members/${editingMember.id}/`, payload);
        showToast(res.data.message || 'Member updated.');
      } else {
        payload.payment_mode = form.payment_mode;
        const res = await api.post('/members/', payload);
        showToast(res.data.message || 'Member added.');
      }
      setModalOpen(false);
      fetchMembers(search, statusFilter);
    } catch (err) {
      const d = err.response?.data;
      setError(
        typeof d === 'string'
          ? d
          : d?.error || JSON.stringify(d) || 'Error saving member.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (m) => {
    if (!window.confirm(`Delete "${m.name}"?`)) return;
    try {
      const res = await api.delete(`/members/${m.id}/`);
      showToast(res.data.message || 'Member moved to Recycle Bin.');
      fetchMembers(search, statusFilter);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not delete member.');
    }
  };

  const parseBulkLines = (rawText) => {
    const lines = String(rawText || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    return lines.map((line, idx) => {
      const lower = line.toLowerCase();
      if (idx === 0 && lower.startsWith('name') && lower.includes('phone')) {
        return { skipHeader: true, lineNumber: idx + 1 };
      }

      const parts = line.split(',').map((p) => p.trim());
      const name = parts[0] || '';
      const digits = (parts[1] || '').replace(/\D/g, '');
      const phone = digits.length >= 10 ? digits.slice(-10) : parts[1] || '';
      const planMonths = Number(parts[2] || 1);
      const feesAmount = Number(parts[3] ?? 1000);
      const amountPaid = Number(parts[4] ?? parts[3] ?? 1000);
      const email = parts[5] || '';

      const issues = [];
      if (!name) issues.push('Name missing');
      if (phone.length < 10) issues.push('10-digit phone required');
      if (!Number.isFinite(planMonths) || planMonths < 1) issues.push('Plan >= 1');
      if (!Number.isFinite(feesAmount) || feesAmount < 0) issues.push('Invalid fees');
      if (!Number.isFinite(amountPaid) || amountPaid < 0) issues.push('Invalid paid');

      return {
        lineNumber: idx + 1,
        name,
        phone,
        plan_months: Number.isFinite(planMonths) && planMonths >= 1 ? planMonths : 1,
        fees_amount: Number.isFinite(feesAmount) ? feesAmount : 0,
        amount_paid: Number.isFinite(amountPaid) ? amountPaid : 0,
        email,
        issues,
        valid: issues.length === 0,
      };
    });
  };

  const bulkPreviewRows = parseBulkLines(bulkText).filter((r) => !r.skipHeader);
  const validBulkCount = bulkPreviewRows.filter((r) => r.valid).length;
  const invalidBulkCount = bulkPreviewRows.length - validBulkCount;

  const handleDownloadSampleCsv = () => {
    const sample = [
      'Name,Phone,PlanMonths,Fees,Paid,Email',
      'Amit Sharma,9876543210,3,2500,2500,amit@gmail.com',
      'Rohit Patil,9123456789,1,1000,800,',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'GymMate_bulk_sample.csv');
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleBulkFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBulkFeedback(null);

    if (file.name.toLowerCase().endsWith('.csv') || file.name.toLowerCase().endsWith('.txt')) {
      const text = await file.text();
      setBulkText(text);
    } else {
      setError('Select a CSV or TXT file.');
    }
    e.target.value = '';
  };

  const handleBulkImport = async (e) => {
    e.preventDefault();
    const readyRows = bulkPreviewRows.filter((r) => r.valid);
    if (readyRows.length === 0) {
      setBulkFeedback({ type: 'error', text: 'At least one valid row is required.' });
      return;
    }

    const payloadMembers = readyRows.map(
      ({ name, phone, plan_months, fees_amount, amount_paid, email }) => ({
        name,
        phone,
        plan_months,
        fees_amount,
        amount_paid,
        email,
      })
    );

    setBulkSaving(true);
    setBulkFeedback(null);
    try {
      const res = await api.post('/members/bulk-add/', { members: payloadMembers });
      const created = res.data?.created_count ?? readyRows.length;
      const backendErrors = res.data?.errors || [];
      showToast(res.data?.message || `${created} members imported.`);

      if (backendErrors.length > 0) {
        setBulkFeedback({
          type: 'warn',
          text: `${created} added. Skipped: ${backendErrors.join(' | ')}`,
        });
      } else {
        setBulkText('');
        setBulkOpen(false);
      }
      fetchMembers(search, statusFilter);
    } catch (err) {
      setBulkFeedback({
        type: 'error',
        text: err.response?.data?.error || 'Bulk import failed.',
      });
    } finally {
      setBulkSaving(false);
    }
  };

  const openWhatsApp = (m) => {
    const digits = String(m.phone || '').replace(/\D/g, '').slice(-10);
    const msg =
      Number(m.pending_due) > 0
        ? `Hello ${m.name}, your ${formatINR(m.pending_due)} membership due is pending (Expiry: ${m.expiry_date}).`
        : `Hello ${m.name}, your membership is active until ${m.expiry_date}.`;
    window.open(`https://wa.me/91${digits}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const freezeDaysPreview = diffDaysInclusive(freezeForm.start_date, freezeForm.end_date);

  return (
    <Layout title="Members">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-6">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight tabular-nums">
            {loading ? 'Members' : `Members (${Number(members.length).toLocaleString('en-IN')})`}
          </h2>
          <p className="text-slate-400 text-xs sm:text-sm mt-0.5">
            Add members, search, track dues, and export records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isOwner && (
            <>
              <button
                type="button"
                onClick={() => handleExport('xlsx')}
                disabled={Boolean(exporting)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 disabled:opacity-60 text-emerald-400 text-xs sm:text-sm font-medium rounded-xl transition cursor-pointer"
              >
                {exporting === 'xlsx' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                Excel
              </button>
              <button
                type="button"
                onClick={() => handleExport('csv')}
                disabled={Boolean(exporting)}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 disabled:opacity-60 text-slate-200 text-xs sm:text-sm font-medium rounded-xl transition cursor-pointer"
              >
                {exporting === 'csv' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                CSV
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setBulkOpen(true)}
            className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-white text-xs sm:text-sm font-medium rounded-xl transition cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Bulk Add
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-semibold rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Member
          </button>
        </div>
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

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <form onSubmit={handleSearchSubmit} className="flex-1 flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or phone..."
              className="w-full min-h-[42px] pl-10 pr-4 py-2 bg-slate-900 border border-slate-800 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            className="min-h-[42px] px-4 py-2 bg-slate-800 hover:bg-slate-700 rounded-xl text-sm font-medium shrink-0 cursor-pointer"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
          {[
            { key: 'all', label: 'All' },
            { key: 'active', label: 'Active' },
            { key: 'frozen', label: 'Frozen' },
            { key: 'expired', label: 'Expired' },
            { key: 'due', label: 'Due' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Loading Skeleton / Empty / Mobile Cards + Desktop Table */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-24 rounded-2xl bg-slate-900 border border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : members.length === 0 ? (
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-10 text-center text-slate-400">
          <p className="mb-3 text-sm">No members found for this filter.</p>
          <button
            type="button"
            onClick={openAddModal}
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold rounded-xl cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add First Member
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Stacked Cards */}
          <div className="md:hidden space-y-3">
            {members.map((m) => (
              <div
                key={m.id}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{m.name}</p>
                    <p className="text-xs text-slate-400 truncate tabular-nums">
                      {m.phone} {m.email ? `• ${m.email}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={m.status} />
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs bg-slate-950/80 p-2.5 rounded-xl border border-slate-800/80 tabular-nums">
                  <div>
                    <p className="text-slate-500">Plan</p>
                    <p className="text-slate-200 font-medium">{m.plan_months}M</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Due</p>
                    <p
                      className={
                        Number(m.pending_due) > 0
                          ? 'text-amber-400 font-semibold'
                          : 'text-slate-400'
                      }
                    >
                      {formatINR(m.pending_due)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Expiry</p>
                    <p className="text-slate-200 font-medium">{m.expiry_date}</p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => openPaymentHistory(m)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <IndianRupee className="w-3.5 h-3.5" />
                    Pay
                  </button>
                  <button
                    type="button"
                    onClick={() => openFreezeModal(m)}
                    aria-label="Freeze membership"
                    className="w-9 h-9 flex items-center justify-center rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 cursor-pointer"
                  >
                    <Snowflake className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openWhatsApp(m)}
                    aria-label="Send WhatsApp"
                    className="w-9 h-9 flex items-center justify-center rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(m)}
                    aria-label="Edit member"
                    className="w-9 h-9 flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(m)}
                    aria-label="Delete member"
                    className="w-9 h-9 flex items-center justify-center rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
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
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Fees / Paid</th>
                    <th className="px-4 py-3">Due</th>
                    <th className="px-4 py-3">Expiry</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800 tabular-nums">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{m.name}</p>
                        <p className="text-xs text-slate-400">
                          {m.phone} {m.email ? `• ${m.email}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {m.plan_months} Month{m.plan_months > 1 ? 's' : ''}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {formatINR(m.fees_amount)} /{' '}
                        <span className="text-emerald-400">{formatINR(m.amount_paid)}</span>
                      </td>
                      <td className="px-4 py-3">
                        {Number(m.pending_due) > 0 ? (
                          <span className="text-amber-400 font-semibold">
                            {formatINR(m.pending_due)}
                          </span>
                        ) : (
                          <span className="text-slate-500">{formatINR(0)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                        {m.expiry_date}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={m.status} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPaymentHistory(m)}
                            title="Payments & Partial Pay"
                            className="p-2 rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 cursor-pointer"
                          >
                            <IndianRupee className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openFreezeModal(m)}
                            title="Freeze Membership"
                            className="p-2 rounded-lg bg-sky-500/15 text-sky-300 hover:bg-sky-500/25 cursor-pointer"
                          >
                            <Snowflake className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openWhatsApp(m)}
                            title="WhatsApp Reminder"
                            className="p-2 rounded-lg bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(m)}
                            title="Edit"
                            className="p-2 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(m)}
                            title="Delete"
                            className="p-2 rounded-lg bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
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

      {/* Membership Freeze Modal */}
      {freezeOpen && freezeMember && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold flex items-center gap-2">
                  <Snowflake className="w-5 h-5 text-sky-400" />
                  {freezeMember.name} — Membership Freeze
                </h3>
                <p className="text-xs text-slate-400 tabular-nums">
                  Expiry: <span className="text-white">{freezeMember.expiry_date}</span> • Status:{' '}
                  <span className="capitalize text-sky-400">{freezeMember.status}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFreezeOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isOwner ? (
              <form
                onSubmit={handleFreezeSubmit}
                className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 mb-5 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Start Date *</label>
                    <input
                      type="date"
                      required
                      value={freezeForm.start_date}
                      onChange={(e) =>
                        setFreezeForm((prev) => ({ ...prev, start_date: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">End Date *</label>
                    <input
                      type="date"
                      required
                      value={freezeForm.end_date}
                      onChange={(e) =>
                        setFreezeForm((prev) => ({ ...prev, end_date: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Reason *</label>
                  <input
                    type="text"
                    required
                    value={freezeForm.reason}
                    onChange={(e) =>
                      setFreezeForm((prev) => ({ ...prev, reason: e.target.value }))
                    }
                    placeholder="e.g. Travel or medical rest"
                    className="w-full min-h-[42px] px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white"
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                  <span>
                    Duration: <strong className="text-sky-400">{freezeDaysPreview} days</strong>
                  </span>
                  <button
                    type="submit"
                    disabled={freezing || freezeDaysPreview <= 0}
                    className="min-h-[42px] px-4 py-2 bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 text-sm font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
                  >
                    {freezing && <Loader2 className="w-4 h-4 animate-spin" />}
                    Freeze Membership
                  </button>
                </div>
              </form>
            ) : (
              <div className="mb-4 p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400">
                Only the gym owner can freeze memberships.
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2.5">
                Freeze History ({freezeHistory.length})
              </p>
              {freezeLoading ? (
                <div className="py-6 text-center text-slate-400 text-sm">Loading...</div>
              ) : freezeHistory.length === 0 ? (
                <div className="p-5 text-center text-slate-500 text-sm bg-slate-950/50 rounded-xl border border-slate-800">
                  No freeze records yet.
                </div>
              ) : (
                <div className="space-y-2 tabular-nums">
                  {freezeHistory.map((f) => (
                    <div
                      key={f.id}
                      className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-semibold text-sky-400">
                          {f.start_date} → {f.end_date} ({f.duration_days} days)
                        </span>
                        <span className="text-slate-500">{f.created_at}</span>
                      </div>
                      <p className="text-slate-300">Reason: {f.reason}</p>
                      <p className="text-slate-400 mt-0.5">
                        Expiry: {f.previous_expiry_date} →{' '}
                        <span className="text-emerald-400 font-medium">{f.new_expiry_date}</span>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Payment History & Partial Payment Modal */}
      {historyOpen && selectedMember && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold">{selectedMember.name} — Payments</h3>
                <p className="text-xs text-slate-400 tabular-nums">{selectedMember.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {historyLoading ? (
              <div className="py-10 text-center text-slate-400 text-sm">Loading payments...</div>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-3 mb-5 tabular-nums">
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <p className="text-xs text-slate-400">Total Fees</p>
                    <p className="text-lg font-bold text-white">
                      {formatINR(historyData?.summary?.total_fees ?? selectedMember.fees_amount)}
                    </p>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <p className="text-xs text-slate-400">Paid</p>
                    <p className="text-lg font-bold text-emerald-400">
                      {formatINR(historyData?.summary?.total_paid ?? selectedMember.amount_paid)}
                    </p>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <p className="text-xs text-slate-400">Pending Due</p>
                    <p className="text-lg font-bold text-amber-400">
                      {formatINR(historyData?.summary?.pending_due ?? selectedMember.pending_due)}
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={handleCollectPartial}
                  className="bg-slate-950/80 border border-slate-800 rounded-xl p-4 mb-5"
                >
                  <p className="text-xs font-semibold text-slate-300 uppercase tracking-wide mb-3">
                    Collect Due Payment
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="number"
                      min="1"
                      step="any"
                      required
                      value={partialAmount}
                      onChange={(e) => setPartialAmount(e.target.value)}
                      placeholder="Amount (e.g. 500)"
                      className="flex-1 min-h-[42px] px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white"
                    />
                    <select
                      value={partialMode}
                      onChange={(e) => setPartialMode(e.target.value)}
                      className="min-h-[42px] px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-sm text-white uppercase"
                    >
                      <option value="upi">UPI</option>
                      <option value="cash">Cash</option>
                    </select>
                    <button
                      type="submit"
                      disabled={collecting}
                      className="min-h-[42px] px-4 py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-sm font-semibold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {collecting && <Loader2 className="w-4 h-4 animate-spin" />}
                      Save Payment & Generate Invoice
                    </button>
                  </div>
                </form>

                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2.5">
                    Transactions ({historyData?.payments?.length || 0})
                  </p>
                  {!historyData?.payments?.length ? (
                    <div className="p-6 text-center text-slate-500 text-sm bg-slate-950/50 rounded-xl border border-slate-800">
                      No payments recorded yet.
                    </div>
                  ) : (
                    <div className="space-y-2 tabular-nums">
                      {historyData.payments.map((p) => (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-3 bg-slate-950 border border-slate-800 rounded-xl"
                        >
                          <div>
                            <p className="text-sm font-semibold text-white">
                              {formatINR(p.amount)}{' '}
                              <span className="ml-1.5 px-2 py-0.5 text-[10px] uppercase rounded-full bg-slate-800 text-slate-300">
                                {p.payment_mode}
                              </span>
                            </p>
                            <p className="text-xs text-slate-400">
                              {p.invoice_number} • {p.payment_date} • {p.collected_by}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDownloadReceipt(p)}
                            disabled={downloadingId === p.id}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-medium cursor-pointer"
                          >
                            {downloadingId === p.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FileText className="w-3.5 h-3.5" />
                            )}
                            Receipt PDF
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Member Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {editingMember ? 'Edit Member' : 'Add New Member'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMember} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => handleFormChange('name', e.target.value)}
                    placeholder="e.g. Rahul Verma"
                    className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Phone *</label>
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => handleFormChange('phone', e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Email (Optional)</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => handleFormChange('email', e.target.value)}
                  placeholder="member@gmail.com"
                  className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Plan (Months)</label>
                  <select
                    value={form.plan_months}
                    onChange={(e) => handleFormChange('plan_months', e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  >
                    <option value={1}>1 Month</option>
                    <option value={3}>3 Months</option>
                    <option value={6}>6 Months</option>
                    <option value={12}>12 Months</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Total Fees (₹)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={form.fees_amount}
                    onChange={(e) => handleFormChange('fees_amount', e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Amount Paid (₹)</label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={form.amount_paid}
                    onChange={(e) => handleFormChange('amount_paid', e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Join Date</label>
                  <input
                    type="date"
                    value={form.join_date}
                    onChange={(e) => handleFormChange('join_date', e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Expiry Date</label>
                  <input
                    type="date"
                    value={form.expiry_date}
                    onChange={(e) => handleFormChange('expiry_date', e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  />
                </div>
              </div>

              {!editingMember && (
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Payment Mode</label>
                  <div className="flex gap-3">
                    {['upi', 'cash'].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => handleFormChange('payment_mode', mode)}
                        className={`flex-1 min-h-[42px] py-2 rounded-xl text-sm font-medium uppercase border cursor-pointer ${
                          form.payment_mode === mode
                            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                            : 'bg-slate-950 border-slate-700 text-slate-400'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[44px] py-2.5 mt-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {editingMember ? 'Save Changes' : 'Save Member & Generate Invoice'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Add Modal */}
      {bulkOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-lg font-bold">Bulk Import Members</h3>
                <p className="text-xs text-slate-400">
                  Upload CSV/TXT or paste one member per line
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBulkOpen(false);
                  setBulkFeedback(null);
                }}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
              <code className="text-emerald-400 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800">
                Name, Phone(10-digit), PlanMonths, Fees, Paid, Email(optional)
              </code>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="min-h-[36px] px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-medium cursor-pointer"
                >
                  Sample CSV
                </button>
                <label className="min-h-[36px] inline-flex items-center px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-emerald-400 rounded-lg font-medium cursor-pointer">
                  Upload CSV
                  <input
                    type="file"
                    accept=".csv,.txt"
                    onChange={handleBulkFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {bulkFeedback && (
              <div
                className={`mb-3 p-3 rounded-xl text-xs border ${
                  bulkFeedback.type === 'error'
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                    : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                }`}
              >
                {bulkFeedback.text}
              </div>
            )}

            <form onSubmit={handleBulkImport} className="space-y-3">
              <textarea
                rows={5}
                required
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder={`Amit Sharma, 9876543210, 3, 2500, 2500, amit@gmail.com\nRohit Patil, 9123456789, 1, 1000, 800`}
                className="w-full p-3 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white placeholder-slate-600 font-mono"
              />

              {bulkPreviewRows.length > 0 && (
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-300 font-medium">
                      Preview ({bulkPreviewRows.length} rows)
                    </span>
                    <div className="flex gap-3">
                      <span className="text-emerald-400 font-semibold">Valid: {validBulkCount}</span>
                      {invalidBulkCount > 0 && (
                        <span className="text-rose-400 font-semibold">
                          Fix Needed: {invalidBulkCount}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="max-h-36 overflow-y-auto space-y-1 text-xs">
                    {bulkPreviewRows.map((r) => (
                      <div
                        key={r.lineNumber}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg ${
                          r.valid
                            ? 'bg-emerald-500/5 text-slate-300'
                            : 'bg-rose-500/10 text-rose-300'
                        }`}
                      >
                        <span className="truncate">
                          Line {r.lineNumber}: {r.name || '(no name)'} • {r.phone || '(no phone)'}
                        </span>
                        <span className="shrink-0 font-medium">
                          {r.valid ? `${r.plan_months}M • ${formatINR(r.amount_paid)}` : r.issues.join(', ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setBulkText('');
                    setBulkFeedback(null);
                  }}
                  className="min-h-[42px] px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium rounded-xl cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="submit"
                  disabled={bulkSaving || validBulkCount === 0}
                  className="flex-1 min-h-[42px] py-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-sm font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  {bulkSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {validBulkCount > 0
                    ? `Import ${validBulkCount} Valid Members`
                    : 'Import Members'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}