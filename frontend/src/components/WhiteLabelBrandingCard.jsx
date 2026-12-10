import { useEffect, useState } from 'react';
import {
  Upload,
  Trash2,
  Smartphone,
  LayoutDashboard,
  FileText,
  LogIn,
  CheckCircle2,
  Loader2,
  Share2,
  Copy,
} from 'lucide-react';
import api from '../api';
import { applyGymBranding, resolveLogoUrl, slugifyGymName } from '../utils/branding';

const MAX_LOGO_SIZE = 2 * 1024 * 1024;
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

export default function WhiteLabelBrandingCard({ gym, isOwner, onUpdated }) {
  const [gymName, setGymName] = useState(gym?.gym_name || '');
  const [phone, setPhone] = useState(gym?.phone || '');
  const [email, setEmail] = useState(gym?.email || '');
  const [address, setAddress] = useState(gym?.address || '');

  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(() => resolveLogoUrl(gym));
  const [removeLogoFlag, setRemoveLogoFlag] = useState(false);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    setGymName(gym?.gym_name || '');
    setPhone(gym?.phone || '');
    setEmail(gym?.email || '');
    setAddress(gym?.address || '');
    setLogoFile(null);
    setRemoveLogoFlag(false);
    setLogoPreview(resolveLogoUrl(gym));
  }, [gym]);

  useEffect(() => {
    return () => {
      if (logoPreview && logoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(logoPreview);
      }
    };
  }, [logoPreview]);

  const handleFilePick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrMsg('');
    setMessage('');

    if (!ALLOWED_TYPES.includes(file.type.toLowerCase())) {
      setErrMsg('Sirf PNG, JPG/JPEG ya WEBP format allowed hai.');
      return;
    }
    if (file.size > MAX_LOGO_SIZE) {
      setErrMsg('Logo file 2 MB ya usse kam honi chahiye.');
      return;
    }

    if (logoPreview && logoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreview);
    }
    setLogoFile(file);
    setRemoveLogoFlag(false);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleRemoveLogo = () => {
    setErrMsg('');
    if (logoPreview && logoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(logoPreview);
    }
    setLogoFile(null);
    setLogoPreview(null);
    setRemoveLogoFlag(true);
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!isOwner) {
      setErrMsg('Sirf Gym Owner hi branding settings update kar sakta hai.');
      return;
    }

    const cleanName = gymName.trim();
    if (!cleanName) {
      setErrMsg('Gym name khali nahi ho sakta.');
      return;
    }
    if (cleanName.length > 80) {
      setErrMsg('Gym name 80 characters ke andar rakhein.');
      return;
    }

    setSaving(true);
    setErrMsg('');
    setMessage('');

    try {
      const fd = new FormData();
      fd.append('gym_name', cleanName);
      fd.append('phone', phone.trim());
      fd.append('email', email.trim());
      fd.append('address', address.trim());
      if (removeLogoFlag && !logoFile) {
        fd.append('remove_logo', 'true');
      }
      if (logoFile) {
        fd.append('logo', logoFile);
      }

      const res = await api.patch('/gym/profile/', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const updatedGym = res.data?.gym || {
        ...gym,
        gym_name: cleanName,
      };

      applyGymBranding(updatedGym);
      setLogoFile(null);
      setRemoveLogoFlag(false);
      setLogoPreview(resolveLogoUrl(updatedGym));
      setMessage('White-label branding save & publish ho gayi! Manifest aur icons refresh kar diye gaye hain.');
      if (onUpdated) onUpdated(updatedGym);
    } catch (err) {
      const d = err.response?.data;
      setErrMsg(
        typeof d === 'string'
          ? d
          : d?.error || d?.gym_name?.[0] || d?.logo?.[0] || 'Branding update fail ho gayi.'
      );
    } finally {
      setSaving(false);
    }
  };

  const activeName = gymName.trim() || 'Your Gym';
  const tenantSlug = slugifyGymName(activeName) || 'gym';
  const installUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/login?gym=${encodeURIComponent(tenantSlug)}${
          gym?.id ? `&gym_id=${gym.id}` : ''
        }`
      : '';

  const handleCopyInstallUrl = () => {
    if (!installUrl || !navigator?.clipboard) return;
    navigator.clipboard.writeText(installUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2500);
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-white">Gym Profile & White-Label App Branding</h3>
          <p className="text-xs text-slate-400">
            Apne gym ka naam, logo, mobile home-screen identity aur invoice branding set karein
          </p>
        </div>
        {installUrl && (
          <button
            type="button"
            onClick={handleCopyInstallUrl}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-emerald-400 font-medium cursor-pointer"
          >
            {copiedUrl ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedUrl ? 'Install Link Copied' : 'Copy Member Install Link'}
          </button>
        )}
      </div>

      {message && (
        <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {message}
        </div>
      )}
      {errMsg && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-sm">
          {errMsg}
        </div>
      )}

      {!isOwner && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
          Staff accounts branding preview dekh sakte hain, lekin changes sirf Gym Owner save kar sakta hai.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Form */}
        <form onSubmit={handlePublish} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Gym / Business Name *</label>
            <input
              type="text"
              required
              maxLength={80}
              disabled={!isOwner}
              value={gymName}
              onChange={(e) => setGymName(e.target.value)}
              placeholder="e.g. Iron Fitness"
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Gym Logo (PNG, JPG/JPEG, WEBP • Max 2 MB)
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-semibold rounded-xl cursor-pointer">
                <Upload className="w-4 h-4" />
                {logoPreview ? 'Logo Replace Karein' : 'Logo Upload Karein'}
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                  disabled={!isOwner}
                  onChange={handleFilePick}
                  className="hidden"
                />
              </label>

              {logoPreview && (
                <button
                  type="button"
                  disabled={!isOwner}
                  onClick={handleRemoveLogo}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs font-medium rounded-xl cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove Logo
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Gym Phone</label>
              <input
                type="text"
                disabled={!isOwner}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Gym Email</label>
              <input
                type="email"
                disabled={!isOwner}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Gym Address (Invoice par dikhega)</label>
            <input
              type="text"
              disabled={!isOwner}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Area, City"
              className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white disabled:opacity-60 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !isOwner}
            className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {saving ? 'Publishing...' : 'Save & Publish White-Label Identity'}
          </button>
        </form>

        {/* Live Preview */}
        <div className="space-y-4">
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-4">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
              Live Branding Preview
            </p>

            {/* Mobile Home Screen Icon Preview */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-white p-1.5 flex items-center justify-center shadow-md shrink-0">
                  {logoPreview ? (
                    <img
                      src={logoPreview}
                      alt={activeName}
                      className="w-full h-full object-contain rounded-xl"
                    />
                  ) : (
                    <span className="text-base font-extrabold text-slate-900">
                      {activeName.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div>
                  <p className="text-xs text-slate-400 flex items-center gap-1">
                    <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                    Home-Screen App Icon & Label
                  </p>
                  <p className="text-sm font-bold text-white mt-0.5">{activeName}</p>
                  <p className="text-[11px] text-slate-500">
                    Android Chrome: Install App • iOS Safari: Share → Add to Home Screen
                  </p>
                </div>
              </div>
            </div>

            {/* Dashboard Header & Login Preview */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                <p className="text-[11px] text-slate-400 flex items-center gap-1 mb-2">
                  <LayoutDashboard className="w-3.5 h-3.5 text-emerald-400" />
                  Dashboard Header
                </p>
                <div className="flex items-center gap-2">
                  {logoPreview ? (
                    <img
                      src={logoPreview}
                      alt={activeName}
                      className="w-7 h-7 rounded-lg object-contain bg-white p-0.5"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 text-xs font-bold flex items-center justify-center">
                      {activeName.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <span className="text-xs font-semibold text-white truncate">{activeName}</span>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-xl p-3">
                <p className="text-[11px] text-slate-400 flex items-center gap-1 mb-2">
                  <LogIn className="w-3.5 h-3.5 text-emerald-400" />
                  Login & Invoice Header
                </p>
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-sky-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-200 truncate">
                    {activeName} {phone ? `• ${phone}` : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-400 flex items-start gap-2">
              <Share2 className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
              <span>
                Note: Agar kisi member ke phone par pehle se purana PWA install hai, toh naya icon/name dikhne
                ke liye us device par PWA ko remove karke dobara install karna pad sakta hai.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}