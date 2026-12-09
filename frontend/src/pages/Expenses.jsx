import { useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  IndianRupee,
  TrendingUp,
  TrendingDown,
  Wallet,
  X,
  Loader2,
  CheckCircle2,
  Calendar,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';

const currentMonthStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const todayISO = () => new Date().toISOString().split('T')[0];

const CATEGORIES = [
  { value: 'rent', label: 'Gym Rent', color: 'bg-purple-500/15 text-purple-400' },
  { value: 'electricity', label: 'Electricity / Water', color: 'bg-amber-500/15 text-amber-400' },
  { value: 'salary', label: 'Trainer / Staff Salary', color: 'bg-sky-500/15 text-sky-400' },
  { value: 'equipment', label: 'Equipment / Repair', color: 'bg-rose-500/15 text-rose-400' },
  { value: 'marketing', label: 'Marketing / Ads', color: 'bg-pink-500/15 text-pink-400' },
  { value: 'other', label: 'Other', color: 'bg-slate-700/60 text-slate-300' },
];

export default function Expenses() {
  const [month, setMonth] = useState(currentMonthStr());
  const [data, setData] = useState({
    total_revenue: 0,
    total_expenses: 0,
    net_profit: 0,
    expenses: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Add Expense Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'rent',
    amount: '',
    expense_date: todayISO(),
    notes: '',
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const fetchExpenses = async (selectedMonth = month) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/expenses/', { params: { month: selectedMonth } });
      setData(res.data);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          err.response?.data?.detail ||
          'Expenses load nahi ho paye (Sirf Gym Owner hi dekh sakta hai).'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchExpenses(month);
  }, [month]);

  const handleAddExpense = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await api.post('/expenses/', {
        title: form.title.trim(),
        category: form.category,
        amount: Number(form.amount),
        expense_date: form.expense_date,
        notes: form.notes.trim(),
      });
      showToast(res.data.message || 'Kharcha save ho gaya!');
      setModalOpen(false);
      setForm({
        title: '',
        category: 'rent',
        amount: '',
        expense_date: todayISO(),
        notes: '',
      });
      fetchExpenses(month);
    } catch (err) {
      setError(err.response?.data?.error || 'Kharcha save nahi ho paya.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (exp) => {
    if (!window.confirm(`Kya aap "${exp.title}" (₹${exp.amount}) delete karna chahte hain?`)) {
      return;
    }
    try {
      const res = await api.delete(`/expenses/${exp.id}/`);
      showToast(res.data.message || 'Kharcha delete ho gaya.');
      fetchExpenses(month);
    } catch (err) {
      setError(err.response?.data?.error || 'Delete nahi ho paya.');
    }
  };

  const getCategoryMeta = (val) =>
    CATEGORIES.find((c) => c.value === val) || CATEGORIES[CATEGORIES.length - 1];

  return (
    <Layout title="Expenses & Profit">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-2xl font-bold">Expenses & Net Profit</h2>
          <p className="text-slate-400 text-sm">
            Rent, bijli, salary aur mahine ka asli profit track karein (Owner Only)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex items-center">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="pl-9 pr-3 py-2 bg-slate-900 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Expense
          </button>
        </div>
      </div>

      {/* Toast & Error */}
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

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 text-sm mb-2">
            <span>Total Revenue</span>
            <IndianRupee className="w-5 h-5 text-sky-400" />
          </div>
          <p className="text-3xl font-bold text-sky-400">
            ₹{Number(data.total_revenue || 0).toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 text-sm mb-2">
            <span>Total Expenses</span>
            <Wallet className="w-5 h-5 text-rose-400" />
          </div>
          <p className="text-3xl font-bold text-rose-400">
            ₹{Number(data.total_expenses || 0).toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-slate-400 text-sm mb-2">
            <span>Net Profit</span>
            {Number(data.net_profit) >= 0 ? (
              <TrendingUp className="w-5 h-5 text-emerald-400" />
            ) : (
              <TrendingDown className="w-5 h-5 text-rose-400" />
            )}
          </div>
          <p
            className={`text-3xl font-bold ${
              Number(data.net_profit) >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            ₹{Number(data.net_profit || 0).toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Expenses List */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-slate-400 text-sm">
            Expenses load ho rahe hain...
          </div>
        ) : data.expenses?.length === 0 ? (
          <div className="p-10 text-center text-slate-400 text-sm">
            Is mahine ka koi kharcha record nahi hua hai.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/70 border-b border-slate-800 text-slate-400 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Title & Notes</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {data.expenses.map((exp) => {
                  const cat = getCategoryMeta(exp.category);
                  return (
                    <tr key={exp.id} className="hover:bg-slate-800/40">
                      <td className="px-4 py-3 text-slate-400 text-xs whitespace-nowrap">
                        {exp.expense_date}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{exp.title}</p>
                        {exp.notes && (
                          <p className="text-xs text-slate-400 mt-0.5">{exp.notes}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${cat.color}`}>
                          {cat.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-semibold text-rose-400">
                        ₹{Number(exp.amount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => handleDelete(exp)}
                          title="Delete Expense"
                          className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">Naya Kharcha Add Karein</h3>
              <button
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddExpense} className="space-y-3.5">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Title *</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g. December Bijli Bill"
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder="e.g. 4500"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Date</label>
                <input
                  type="date"
                  value={form.expense_date}
                  onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Koi extra detail..."
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 mt-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                Expense Save Karein
              </button>
            </form>
          </div>
        </div>
      )}
    </Layout>
  );
}