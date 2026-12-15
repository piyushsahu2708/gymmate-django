import { useEffect, useState } from 'react';
import {
  QrCode,
  Copy,
  Check,
  ExternalLink,
  Printer,
  RefreshCw,
  UserCheck,
  UserX,
  MessageCircle,
} from 'lucide-react';
import api from '../api';
import Layout from '../components/Layout';

export default function Attendance() {
  const [gym, setGym] = useState(null);
  const [todayData, setTodayData] = useState({ date: '', total_present: 0, attendances: [] });
  const [missingData, setMissingData] = useState({ count: 0, missing_members: [] });
  const [members, setMembers] = useState([]);
  const [activeTab, setActiveTab] = useState('today'); // 'today' | 'missing'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const fetchAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [profileRes, todayRes, missingRes, memRes] = await Promise.all([
        api.get('/gym/profile/'),
        api.get('/attendance/today/'),
        api.get('/members/missing/'),
        api.get('/members/'),
      ]);
      setGym(profileRes.data?.gym || null);
      setTodayData(todayRes.data || { date: '', total_present: 0, attendances: [] });
      setMissingData(missingRes.data || { count: 0, missing_members: [] });
      setMembers(Array.isArray(memRes.data) ? memRes.data : memRes.data?.results || []);
    } catch (err) {
      setError(err.response?.data?.error || 'Attendance data load nahi ho paya.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const memberMap = {};
  members.forEach((m) => {
    memberMap[m.id] = m;
  });

  const checkinUrl = gym?.id ? `${window.location.origin}/checkin/${gym.id}` : '';

  const qrImageUrl = checkinUrl
    ? `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=12&data=${encodeURIComponent(
        checkinUrl
      )}`
    : '';

  const handleCopyLink = () => {
    if (!checkinUrl) return;
    navigator.clipboard.writeText(checkinUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrintPoster = () => {
    if (!gym || !qrImageUrl) return;
    const win = window.open('', '_blank', 'width=600,height=750');
    if (!win) return;
    win.document.write(`
      <html>
        <head>
          <title>${gym.gym_name} - Gate Attendance QR</title>
          <style>
            body { font-family: Arial, sans-serif; text-align: center; padding: 40px; color: #0f172a; }
            .card { border: 3px solid #10b981; border-radius: 20px; padding: 36px; max-width: 420px; margin: 0 auto; }
            h1 { margin: 0 0 8px; font-size: 28px; }
            p.sub { color: #475569; margin: 0 0 24px; font-size: 15px; }
            img { width: 260px; height: 260px; border: 1px solid #e2e8f0; border-radius: 12px; }
            .steps { margin-top: 22px; font-size: 14px; color: #334155; line-height: 1.6; }
            .footer { margin-top: 20px; font-size: 12px; color: #64748b; }
          </style>
        </head>
        <body>
          <div class="card">
            <h1>${gym.gym_name}</h1>
            <p class="sub">Scan QR Code for Daily Attendance</p>
            <img src="${qrImageUrl}" alt="Gym QR Code" />
            <div class="steps">
              <strong>1.</strong> Phone camera ya scanner se QR scan karein<br/>
              <strong>2.</strong> Apna 10-digit mobile number daalein<br/>
              <strong>3.</strong> <strong>Mark My Attendance</strong> par tap karein
            </div>
            <div class="footer">Powered by GymMate</div>
          </div>
          <script>window.onload = () => { setTimeout(() => window.print(), 400); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  const openMissingWhatsApp = (m) => {
    const digits = String(m.phone || '').replace(/\D/g, '').slice(-10);
    const gymName = gym?.gym_name || 'GymMate';
    const msg = `Namaste ${m.name}! ${gymName} mein aapko pichle 7 din se miss kar rahe hain. Sab theek hai na? Kal workout ke liye zaroor aayein!`;
    window.open(`https://wa.me/91${digits}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const formatTime = (t) => {
    if (!t) return '-';
    return String(t).slice(0, 5);
  };

  return (
    <Layout title="QR Attendance">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="min-w-0">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">QR Gate Attendance</h2>
          <p className="text-slate-400 text-xs sm:text-sm mt-0.5">
            Gate QR print karein, aaj ki attendance dekhein aur missing members ko follow-up karein
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAll}
          disabled={loading}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-800 text-sm font-medium rounded-xl transition shrink-0 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Gym Gate QR Card */}
        <div className="bg-slate-900/95 border border-slate-800 rounded-2xl p-6 flex flex-col items-center text-center">
          <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold mb-3">
            <QrCode className="w-4 h-4" />
            <span>Gym Entry QR Code</span>
          </div>

          {qrImageUrl ? (
            <div className="bg-white p-3 rounded-2xl mb-4 shadow-sm">
              <img
                src={qrImageUrl}
                alt="Gym Gate Attendance QR"
                className="w-48 h-48 object-contain"
              />
            </div>
          ) : (
            <div className="w-48 h-48 rounded-2xl bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-500 text-xs mb-4 animate-pulse">
              QR load ho raha hai...
            </div>
          )}

          <p className="font-semibold text-base text-white mb-1">{gym?.gym_name || 'Your Gym'}</p>
          <p className="text-xs text-slate-400 mb-4 break-all">{checkinUrl}</p>

          <div className="w-full space-y-2">
            <button
              type="button"
              onClick={handlePrintPoster}
              disabled={!qrImageUrl}
              className="w-full min-h-[44px] py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Gate QR Poster</span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                disabled={!checkinUrl}
                className="min-h-[40px] py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-medium rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? 'Copied!' : 'Copy Link'}</span>
              </button>

              <a
                href={checkinUrl || '#'}
                target="_blank"
                rel="noreferrer"
                className="min-h-[40px] py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-medium rounded-xl flex items-center justify-center gap-1.5 transition"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Test Check-In</span>
              </a>
            </div>
          </div>
        </div>

        {/* Today's Attendance & Missing Members Tabs */}
        <div className="lg:col-span-2 bg-slate-900/95 border border-slate-800 rounded-2xl p-5 flex flex-col">
          {/* Tabs */}
          <div className="flex flex-wrap gap-2 mb-5 border-b border-slate-800 pb-3 tabular-nums">
            <button
              type="button"
              onClick={() => setActiveTab('today')}
              className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'today'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800/80'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>Aaj Present ({Number(todayData.total_present || 0).toLocaleString('en-IN')})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('missing')}
              className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                activeTab === 'missing'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800/80'
              }`}
            >
              <UserX className="w-4 h-4" />
              <span>7+ Din se Missing ({Number(missingData.count || 0).toLocaleString('en-IN')})</span>
            </button>
          </div>

          {loading ? (
            <div className="space-y-2.5 py-2">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-16 rounded-xl bg-slate-950 border border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : activeTab === 'today' ? (
            todayData.attendances?.length === 0 ? (
              <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 text-center py-10 px-4 text-slate-400 text-sm">
                <p className="mb-2">Aaj abhi tak kisi member ne check-in nahi kiya hai.</p>
                <p className="text-xs text-slate-500">
                  QR card mein <strong>Test Check-In</strong> par click karke khud test karke dekhein!
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 tabular-nums">
                {todayData.attendances.map((a) => {
                  const m = memberMap[a.member];
                  const name = a.member_name || m?.name || `Member #${a.member}`;
                  const phone = a.member_phone || m?.phone || '';
                  return (
                    <div
                      key={a.id}
                      className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-white truncate">{name}</p>
                        {phone && <p className="text-xs text-slate-400 truncate">{phone}</p>}
                      </div>
                      <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-medium shrink-0">
                        {formatTime(a.time)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )
          ) : missingData.missing_members?.length === 0 ? (
            <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 text-center py-10 px-4 text-slate-400 text-sm">
              Sabhi active members regular aa rahe hain! Koi 7 din se missing nahi hai.
            </div>
          ) : (
            <div className="space-y-2.5 tabular-nums">
              {missingData.missing_members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-950 border border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm text-white truncate">{m.name}</p>
                    <p className="text-xs text-slate-400 truncate mt-0.5">
                      {m.phone} • Last Visit:{' '}
                      <span className="text-amber-400 font-medium">
                        {m.last_attendance_date || 'Kabhi nahi aaye'}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openMissingWhatsApp(m)}
                    className="min-h-[38px] shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-medium transition cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Follow-Up</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}