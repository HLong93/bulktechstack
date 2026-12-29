const root = document.documentElement;
const toggle = document.getElementById('resource-theme')!;
try {
  if (localStorage.getItem('bts_theme') === 'daylight') root.dataset.theme = 'daylight';
} catch { /* Storage may be disabled. The toggle works in memory. */ }
toggle.hidden = false;
toggle.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'daylight' ? 'obsidian' : 'daylight';
});
