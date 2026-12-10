export function applyGymBranding(gym) {
  if (!gym || !gym.id) return;

  const apiBase = (import.meta.env.VITE_API_URL || 'https://gymmate-django.onrender.com/api').replace(/\/$/, '');
  const gymId = gym.id;
  const gymName = gym.gym_name || 'GymMate';
  const version = gym.logo ? encodeURIComponent(gym.logo) : '1';

  // 1. Browser & PWA Title
  document.title = gymName;

  // 2. Dynamic Gym-Specific Manifest
  let manifestLink = document.querySelector('link[rel="manifest"]');
  if (!manifestLink) {
    manifestLink = document.createElement('link');
    manifestLink.rel = 'manifest';
    document.head.appendChild(manifestLink);
  }
  manifestLink.href = `${apiBase}/pwa/${gymId}/manifest.json?v=${version}`;

  // 3. Dynamic Apple Touch Icon (iPhone Add to Home Screen)
  let appleIcon = document.querySelector('link[rel="apple-touch-icon"]');
  if (!appleIcon) {
    appleIcon = document.createElement('link');
    appleIcon.rel = 'apple-touch-icon';
    document.head.appendChild(appleIcon);
  }
  appleIcon.href = `${apiBase}/pwa/${gymId}/icon/180.png?v=${version}`;

  // 4. Favicon
  let favicon = document.querySelector('link[rel="icon"]');
  if (!favicon) {
    favicon = document.createElement('link');
    favicon.rel = 'icon';
    document.head.appendChild(favicon);
  }
  favicon.href = `${apiBase}/pwa/${gymId}/icon/192.png?v=${version}`;
}