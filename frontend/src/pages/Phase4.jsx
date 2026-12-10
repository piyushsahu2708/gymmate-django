import { useEffect, useState } from 'react';
import {
  Dumbbell,
  Sparkles,
  Building2,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';

const getStoredRole = () => {
  try {
    const raw = localStorage.getItem('user');
    return raw ? JSON.parse(raw)?.role || 'owner' : 'owner';
  } catch {
    return 'owner';
  }
};

export default function Phase4() {
  const isOwner = getStoredRole() !== 'staff';
  const [tab, setTab] = useState('plans');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Trainer, Workout & Diet Plans
  const [trainerData, setTrainerData] = useState({ members: [], trainers: [] });
  const [workouts, setWorkouts] = useState([]);
  const [diets, setDiets] = useState([]);
  const [wForm, setWForm] = useState({ member_id: '', title: '', goal: 'Strength', schedule_text: '' });
  const [dForm, setDForm] = useState({ member_id: '', title: '', daily_calories: 2200, meals_text: '' });

  // AI Insights
  const [aiData, setAiData] = useState(null);

  // Multi-Branch
  const [branches, setBranches] = useState([]);
  const [bForm, setBForm] = useState({ branch_name: '', city: '', address: '', phone: '', manager_name: '' });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4000);
  };

  const loadTab = async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'plans') {
        const [tRes, wRes, dRes] = await Promise.all([
          api.get('/trainer/overview/'),
          api.get('/workout-plans/'),
          api.get('/diet-plans/'),
        ]);
        setTrainerData(tRes.data || { members: [], trainers: [] });
        setWorkouts(wRes.data || []);
        setDiets(dRes.data || []);
      } else if (tab === 'ai' && isOwner) {
        const res = await api.get('/ai/insights/');
        setAiData(res.data);
      } else if (tab === 'branches' && isOwner) {
        const res = await api.get('/gym/branches/');
        setBranches(res.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Data load nahi ho paya.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTab();
  }, [tab]);

  const createWorkout = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/workout-plans/', wForm);
      showToast(res.data.message);
      setWForm((p) => ({ ...p, title: '', schedule_text: '' }));
      loadTab();
    } catch (err) {
      setError(err.response?.data?.error || 'Workout plan save nahi ho paya.');
    }
  };

  const createDiet = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/diet-plans/', dForm);
      showToast(res.data.message);
      setDForm((p) => ({ ...p, title: '', meals_text: '' }));
      loadTab();
    } catch (err) {
      setError(err.response?.data?.error || 'Diet plan save nahi ho paya.');
    }
  };

  const addBranch = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/gym/branches/', bForm);
      showToast(res.data.message);
      setBForm({ branch_name: '', city: '', address: '', phone: '', manager_name: '' });
      loadTab();
    } catch (err) {
      setError(err.response?.data?.error || 'Branch add nahi ho payi.');
    }
  };

  const tabs = [
    { key: 'plans', label: 'Trainer & Plans', icon: Dumbbell },
    ...(isOwner ? [{ key: 'ai', label: 'Smart Insights', icon: Sparkles }] : []),
    ...(isOwner ? [{ key: 'branches', label: 'Branches', icon: Building2 }] : []),
  ];

  return (
    <Layout title="Trainer, Plans & Branches">
      <div className="mb-5">
        <h2 className="text-2xl font-bold">Trainer Portal, Plans & Expansion</h2>
        <p className="text-slate-400 text-sm">Workout/diet plans, business insights aur multi-branch setup</p>
      </div>

      <div className="flex flex-wrap gap-2 mb-6 bg-slate-900 p-1.5 rounded-2xl border border-slate-800">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
              tab === t.key ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <t.icon className="w-3.5 h-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {toast && (
        <div className="mb-4 p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {toast}
        </div>
      )}
      {error && (
        <div className="mb-4 p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm">{error}</div>
      )}

      {loading ? (
        <div className="p-8 text-center text-slate-400 text-sm flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Load ho raha hai...
        </div>
      ) : (
        <>
          {tab === 'plans' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <form onSubmit={createWorkout} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold">Create Workout Plan</h3>
                <select
                  required
                  value={wForm.member_id}
                  onChange={(e) => setWForm((p) => ({ ...p, member_id: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                >
                  <option value="">-- Member chunein --</option>
                  {(trainerData.members || []).map((m) => (
                    <option key={m.id} value={m.id}>{m.name} ({m.phone})</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Plan Title (e.g. Push Pull Legs)"
                  value={wForm.title}
                  onChange={(e) => setWForm((p) => ({ ...p, title: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                />
                <textarea
                  rows={3}
                  required
                  placeholder="Mon: Chest/Triceps, Tue: Back/Biceps..."
                  value={wForm.schedule_text}
                  onChange={(e) => setWForm((p) => ({ ...p, schedule_text: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                />
                <button type="submit" className="px-4 py-2 bg-emerald-500 text-slate-950 text-xs font-semibold rounded-xl cursor-pointer">
                  Save Workout Plan
                </button>
                <div className="space-y-2 pt-2">
                  {workouts.map((w) => (
                    <div key={w.id} className="bg-slate-950 p-3 rounded-xl text-xs">
                      <p className="font-semibold text-white">{w.title} — {w.member_name}</p>
                      <p className="text-slate-400 mt-0.5">{w.schedule_text}</p>
                    </div>
                  ))}
                </div>
              </form>

              <form onSubmit={createDiet} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold">Create Diet Plan</h3>
                <select
                  required
                  value={dForm.member_id}
                  onChange={(e) => setDForm((p) => ({ ...p, member_id: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                >
                  <option value="">-- Member chunein --</option>
                  {(trainerData.members || []).map((m) => (
                    <option key={m.id} value={m.id}>{m.name} ({m.phone})</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Diet Title (e.g. Lean Muscle)"
                    value={dForm.title}
                    onChange={(e) => setDForm((p) => ({ ...p, title: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  />
                  <input
                    type="number"
                    required
                    placeholder="Daily kcal"
                    value={dForm.daily_calories}
                    onChange={(e) => setDForm((p) => ({ ...p, daily_calories: e.target.value }))}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                  />
                </div>
                <textarea
                  rows={3}
                  required
                  placeholder="Breakfast, Lunch, Pre/Post workout meals..."
                  value={dForm.meals_text}
                  onChange={(e) => setDForm((p) => ({ ...p, meals_text: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                />
                <button type="submit" className="px-4 py-2 bg-emerald-500 text-slate-950 text-xs font-semibold rounded-xl cursor-pointer">
                  Save Diet Plan
                </button>
                <div className="space-y-2 pt-2">
                  {diets.map((d) => (
                    <div key={d.id} className="bg-slate-950 p-3 rounded-xl text-xs">
                      <p className="font-semibold text-white">{d.title} ({d.daily_calories} kcal) — {d.member_name}</p>
                      <p className="text-slate-400 mt-0.5">{d.meals_text}</p>
                    </div>
                  ))}
                </div>
              </form>
            </div>
          )}

          {tab === 'ai' && isOwner && aiData && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-bold">Business & Revenue Insights</h3>
              {(aiData.insights || []).map((tip, idx) => (
                <div key={idx} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-slate-200">
                  {tip}
                </div>
              ))}
            </div>
          )}

          {tab === 'branches' && isOwner && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <form onSubmit={addBranch} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold">Add New Branch</h3>
                <input
                  type="text"
                  required
                  placeholder="Branch Name (e.g. Kothrud Branch)"
                  value={bForm.branch_name}
                  onChange={(e) => setBForm((p) => ({ ...p, branch_name: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                />
                <input
                  type="text"
                  required
                  placeholder="City"
                  value={bForm.city}
                  onChange={(e) => setBForm((p) => ({ ...p, city: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="Manager Name"
                  value={bForm.manager_name}
                  onChange={(e) => setBForm((p) => ({ ...p, manager_name: e.target.value }))}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
                />
                <button type="submit" className="px-4 py-2 bg-emerald-500 text-slate-950 text-xs font-semibold rounded-xl cursor-pointer">
                  Add Branch
                </button>
              </form>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-2">
                <h3 className="text-sm font-bold mb-2">Branches ({branches.length})</h3>
                {branches.map((b) => (
                  <div key={b.id} className="p-3 bg-slate-950 rounded-xl text-xs">
                    <p className="font-semibold text-white">{b.branch_name} — {b.city}</p>
                    <p className="text-slate-400">Manager: {b.manager_name || '-'} • {b.phone || '-'}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </Layout>
  );
}