import { useEffect, useState } from 'react';
import {
  Building2,
  Users,
  ShieldAlert,
  BellRing,
  Save,
  UserPlus,
  Loader2,
  CheckCircle2,
  RefreshCw,
  Calendar,
  Mail,
  MessageSquare,
  Lock,
} from 'lucide-react';
import api, { getUser } from '../api';
import Layout from '../components/Layout';

export default function Settings() {
  const [activeTab, setActiveTab] = useState('profile');
  const [user, setUser] = useState(getUser());
  const [gym, setGym] = useState(null);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  // Gym Profile & Integration Form
  const [profileForm, setProfileForm] = useState({
    gym_name: '',
    phone: '',
    address: '',
    upi_id: '',
    smtp_email: '',
    smtp_app_password: '',
    whatsapp_phone_id: '',
    whatsapp_token: '',
  });
  const [logoFile, setLogoFile] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Staff State
  const [staffList, setStaffList] = useState([]);
  const [staffForm, setStaffForm] = useState({ name: '', phone: '', password: '' });
  const [addingStaff, setAddingStaff] = useState(false);

  // Security Logs State
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Manual Reminder Trigger State
  const [triggering, setTriggering] = useState(false);
  const [reminderResult, setReminderResult] = useState(null);

  const isOwner = (user?.role || '').toLowerCase() === 'owner';

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 4500);
  };

  const fetchProfileAndOwnerData = async () => {
    setLoading(true);
    setError('');
    try {
      const profileRes = await api.get('/gym/profile/');
      const fetchedUser = profileRes.data.user;
      const fetchedGym = profileRes.data.gym;
      setUser(fetchedUser);
      setGym(fetchedGym);

      // LocalStorage mein gym_name sync karein taaki sidebar mein sahi naam dikhe
      const savedUser = getUser();
      if (savedUser && fetchedGym?.gym_name && savedUser.gym_name !== fetchedGym.gym_name) {
        localStorage.setItem(
          'user',
          JSON.stringify({ ...savedUser, gym_name: fetchedGym.gym_name })
        );
      }

      setProfileForm({
        gym_name: fetchedGym.gym_name || '',
        phone: fetchedGym.phone || '',
        address: fetchedGym.address || '',
        upi_id: fetchedGym.upi_id || '',
        smtp_email: fetchedGym.smtp_email || '',
        smtp_app_password: fetchedGym.smtp_app_password || '',
        whatsapp_phone_id: fetchedGym.whatsapp_phone_id || '',
        whatsapp_token: fetchedGym.whatsapp_token || '',
      });

      if (fetchedUser?.role === 'owner') {
        const [staffRes, logsRes] = await Promise.all([
          api.get('/gym/staff/'),
          api.get('/activity-logs/'),
        ]);
        setStaffList(staffRes.data || []);
        setLogs(logsRes.data || []);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Settings load nahi ho payi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfileAndOwnerData();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setError('');

    try {
      let res;
      if (logoFile) {
        const formData = new FormData();
        Object.entries(profileForm).forEach(([key, val]) => {
          if (val !== undefined && val !== null) {
            formData.append(key, val);
          }
        });
        formData.append('logo', logoFile);
        res = await api.patch('/gym/profile/', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
      } else {
        res = await api.patch('/gym/profile/', profileForm);
      }

      const updatedGym = res.data.gym;
      setGym(updatedGym);
      setLogoFile(null);

      const savedUser = getUser();
      if (savedUser && updatedGym?.gym_name) {
        localStorage.setItem(
          'user',
          JSON.stringify({ ...savedUser, gym_name: updatedGym.gym_name })
        );
      }

      showToast(res.data.message || 'Gym settings save ho gayi!');
    } catch (err) {
      const d = err.response?.data;
      setError(d?.error || (d ? JSON.stringify(d) : 'Profile update nahi ho payi.'));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    setAddingStaff(true);
    setError('');

    try {
      const res = await api.post('/gym/staff/', {
        name: staffForm.name.trim(),
        phone: staffForm.phone.trim(),
        password: staffForm.password,
      });
      setStaffList((prev) => [...prev, res.data.staff]);
      setStaffForm({ name: '', phone: '', password: '' });
      showToast(res.data.message || 'Reception staff account ban gaya!');
    } catch (err) {
      const d = err.response?.data;
      setError(
        d?.error ||
          (d
            ? Object.entries(d)
                .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
                .join(' | ')
            : 'Staff account nahi ban paya.')
      );
    } finally {
      setAddingStaff(false);
    }
  };

  const refreshLogs = async () => {
    setLoadingLogs(true);
    try {
      const res = await api.get('/activity-logs/');
      setLogs(res.data || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Logs refresh nahi ho paye.');
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleTriggerReminders = async () => {
    setTriggering(true);
    setError('');
    setReminderResult(null);
    try {
      const res = await api.post('/reminders/trigger/');
      setReminderResult(res.data);
      showToast(res.data.message || 'Auto-reminders chal gaye!');
    } catch (err) {
      setError(err.response?.data?.error || 'Reminders trigger nahi ho paye.');
    } finally {
      setTriggering(false);
    }
  };

  const formatTimestamp = (ts) => {
    if (!ts) return '-';
    try {
      return new Date(ts).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return ts;
    }
  };

  const badgeStyle = (action) => {
    if (action === 'DELETE_MEMBER') return 'bg-rose-500/15 text-rose-400';
    if (action === 'EDIT_PAYMENT') return 'bg-amber-500/15 text-amber-400';
    return 'bg-sky-500/15 text-sky-400';
  };

  return (
    <Layout title="Gym Settings">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-2xl font-bold">Gym Settings</h2>
          <p className="text-slate-400 text-sm">
            Profile, Email/WhatsApp setup, reception staff aur security logs manage karein
          </p>
        </div>

        {gym && (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <Calendar className="w-4 h-4 text-emerald-400" />
            <span className="text-slate-400">Plan:</span>
            <span className="font-semibold uppercase text-emerald-400">
              {gym.subscription_status || 'trial'}
            </span>
            {gym.subscription_expiry && (
              <span className="text-slate-400">• Valid till {gym.subscription_expiry}</span>
            )}
          </div>
        )}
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

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mb-6 border-b border-slate-800 pb-3">
        <button
          onClick={() => setActiveTab('profile')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
            activeTab === 'profile'
              ? 'bg-emerald-500 text-slate-950'
              : 'bg-slate-900 text-slate-400 hover:text-white'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Gym Profile & Messaging
        </button>

        {isOwner && (
          <>
            <button
              onClick={() => setActiveTab('staff')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                activeTab === 'staff'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" />
              Staff ({staffList.length})
            </button>

            <button
              onClick={() => setActiveTab('logs')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                activeTab === 'logs'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              Security Logs ({logs.length})
            </button>

            <button
              onClick={() => setActiveTab('reminders')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                activeTab === 'reminders'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900 text-slate-400 hover:text-white'
              }`}
            >
              <BellRing className="w-4 h-4" />
              Auto-Reminders
            </button>
          </>
        )}
      </div>

      {loading ? (
        <div className="p-8 text-center text-slate-400 text-sm">Settings load ho rahi hain...</div>
      ) : (
        <>
          {/* TAB 1: GYM PROFILE & EMAIL/WHATSAPP CREDENTIALS */}
          {activeTab === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              autoComplete="off"
              className="space-y-6 max-w-3xl"
            >
              {!isOwner && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  Aap staff account se logged in hain. Sirf Gym Owner hi settings change kar sakta hai.
                </div>
              )}

              {/* Basic Gym Info */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                <h3 className="font-semibold text-base flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-emerald-400" />
                  Basic Gym Details
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Gym Name</label>
                    <input
                      type="text"
                      required
                      disabled={!isOwner}
                      name="gym_name_field"
                      autoComplete="off"
                      value={profileForm.gym_name}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, gym_name: e.target.value })
                      }
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Gym Contact Phone</label>
                    <input
                      type="tel"
                      disabled={!isOwner}
                      name="gym_contact_phone"
                      autoComplete="off"
                      value={profileForm.phone}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, phone: e.target.value })
                      }
                      placeholder="10-digit number"
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">
                      Gym Address (Invoice par dikhega)
                    </label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      name="gym_address_field"
                      autoComplete="off"
                      value={profileForm.address}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, address: e.target.value })
                      }
                      placeholder="Shop No, Area, City"
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">UPI ID (Optional)</label>
                    <input
                      type="text"
                      disabled={!isOwner}
                      name="gym_upi_field"
                      autoComplete="off"
                      value={profileForm.upi_id}
                      onChange={(e) =>
                        setProfileForm({ ...profileForm, upi_id: e.target.value })
                      }
                      placeholder="yourgym@upi"
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {isOwner && (
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Gym Logo (Optional)</label>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setLogoFile(e.target.files?.[0] || null)}
                      className="block w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border-0 file:bg-slate-800 file:text-white hover:file:bg-slate-700"
                    />
                  </div>
                )}
              </div>

              {/* Own Gmail SMTP Setup */}
              {isOwner && (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                  <div>
                    <h3 className="font-semibold text-base flex items-center gap-2">
                      <Mail className="w-4 h-4 text-sky-400" />
                      Custom Gmail SMTP (Apne Email se Invoice Bhejne ke Liye)
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Khali chhodne par default server email use hoga. Apne Gmail ke liye Google Account se 16-digit App Password dalein.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Gmail Address</label>
                      <input
                        type="text"
                        inputMode="email"
                        name="gym_smtp_user"
                        autoComplete="off"
                        value={profileForm.smtp_email}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, smtp_email: e.target.value })
                        }
                        placeholder="yourgym@gmail.com"
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Gmail App Password</label>
                      <input
                        type="password"
                        name="gym_smtp_pass"
                        autoComplete="new-password"
                        value={profileForm.smtp_app_password}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            smtp_app_password: e.target.value,
                          })
                        }
                        placeholder="16-character app password"
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* WhatsApp Cloud API Setup */}
              {isOwner && (
                <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
                  <div>
                    <h3 className="font-semibold text-base flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-emerald-400" />
                      WhatsApp Cloud API (Optional Automatic WhatsApp)
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Meta WhatsApp Business API ka Phone Number ID aur Permanent Token daalne par invoices/reminders automatic WhatsApp par jayenge.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">WhatsApp Phone ID</label>
                      <input
                        type="text"
                        name="gym_wa_phone_id"
                        autoComplete="off"
                        value={profileForm.whatsapp_phone_id}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            whatsapp_phone_id: e.target.value,
                          })
                        }
                        placeholder="e.g. 123456789012345"
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">WhatsApp API Token</label>
                      <input
                        type="password"
                        name="gym_wa_token"
                        autoComplete="new-password"
                        value={profileForm.whatsapp_token}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            whatsapp_token: e.target.value,
                          })
                        }
                        placeholder="EAAG..."
                        className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {isOwner && (
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm rounded-xl cursor-pointer"
                >
                  {savingProfile ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Settings Save Karein
                </button>
              )}
            </form>
          )}

          {/* TAB 2: RECEPTION STAFF ACCOUNTS */}
          {activeTab === 'staff' && isOwner && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Create Staff Form */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <h3 className="font-semibold text-base flex items-center gap-2 mb-1">
                  <UserPlus className="w-4 h-4 text-emerald-400" />
                  Naya Staff Account Banayein
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  Staff members add aur fees collect kar sakta hai, par unhe monthly revenue ya security logs nahi dikhenge.
                </p>

                <form onSubmit={handleCreateStaff} autoComplete="off" className="space-y-3.5">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Staff Name *</label>
                    <input
                      type="text"
                      required
                      name="new_staff_name"
                      autoComplete="off"
                      value={staffForm.name}
                      onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                      placeholder="e.g. Suresh Reception"
                      className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Mobile Number (Login ID) *</label>
                    <input
                      type="tel"
                      required
                      name="new_staff_phone"
                      autoComplete="off"
                      value={staffForm.phone}
                      onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                      placeholder="10-digit mobile"
                      className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Password *</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      name="new_staff_password"
                      autoComplete="new-password"
                      value={staffForm.password}
                      onChange={(e) =>
                        setStaffForm({ ...staffForm, password: e.target.value })
                      }
                      placeholder="Kam se kam 6 characters"
                      className="w-full px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={addingStaff}
                    className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {addingStaff && <Loader2 className="w-4 h-4 animate-spin" />}
                    Staff Account Create Karein
                  </button>
                </form>
              </div>

              {/* Staff List */}
              <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl p-6">
                <h3 className="font-semibold text-base mb-4">
                  Active Reception Staff ({staffList.length})
                </h3>

                {staffList.length === 0 ? (
                  <p className="text-slate-500 text-sm py-6">
                    Abhi koi reception staff account nahi bana hai.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {staffList.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between p-4 rounded-xl bg-slate-950 border border-slate-800"
                      >
                        <div>
                          <p className="font-medium text-sm text-white">{s.name}</p>
                          <p className="text-xs text-slate-400">Login Phone: {s.phone}</p>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-sky-500/15 text-sky-400 text-xs font-medium capitalize">
                          {s.role}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: OWNER SECURITY ACTIVITY LOGS */}
          {activeTab === 'logs' && isOwner && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-semibold text-base">Owner Security Activity Logs</h3>
                  <p className="text-xs text-slate-400">
                    Har member edit/delete aur payment update yahan automatically record hota hai
                  </p>
                </div>
                <button
                  onClick={refreshLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              {logs.length === 0 ? (
                <p className="text-slate-500 text-sm py-8 text-center">
                  Abhi tak koi sensitive edit ya delete activity record nahi hui hai.
                </p>
              ) : (
                <div className="space-y-3">
                  {logs.map((log) => (
                    <div
                      key={log.id}
                      className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${badgeStyle(
                              log.action_type
                            )}`}
                          >
                            {log.action_type}
                          </span>
                          <span className="text-xs font-medium text-slate-300">
                            by {log.performed_by}
                          </span>
                        </div>
                        <span className="text-xs text-slate-500">
                          {formatTimestamp(log.timestamp)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-200">{log.details}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: AUTO-REMINDERS */}
          {activeTab === 'reminders' && isOwner && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 max-w-2xl space-y-5">
              <div>
                <h3 className="font-semibold text-base flex items-center gap-2 mb-1">
                  <BellRing className="w-4 h-4 text-emerald-400" />
                  Daily Auto-Reminder Scheduler
                </h3>
                <p className="text-sm text-slate-400">
                  Aapka backend har roz subah <strong>9:00 AM IST</strong> par automatically un members ko Email / WhatsApp reminder bhejta hai jinki membership expire hone wali hai, expire ho chuki hai, ya jo 7 din se gym nahi aaye.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-medium text-sm text-white">Manual Reminder Test</p>
                  <p className="text-xs text-slate-400">
                    Abhi turant saare due aur expiry reminders chala kar test karein
                  </p>
                </div>

                <button
                  onClick={handleTriggerReminders}
                  disabled={triggering}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-semibold text-sm rounded-xl cursor-pointer"
                >
                  {triggering ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <BellRing className="w-4 h-4" />
                  )}
                  {triggering ? 'Bhej rahe hain...' : 'Run Reminders Now'}
                </button>
              </div>

              {reminderResult && (
                <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                  <p className="text-sm font-semibold text-emerald-400">
                    {reminderResult.message}
                  </p>
                  {reminderResult.stats && (
                    <pre className="text-xs text-slate-300 bg-slate-950 p-3 rounded-lg overflow-x-auto">
                      {JSON.stringify(reminderResult.stats, null, 2)}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Layout>
  );
}