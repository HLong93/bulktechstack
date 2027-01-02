const root = document.documentElement;
const toggle = document.getElementById('resource-theme')!;
function applyTheme(theme: 'obsidian' | 'daylight') {
  const isLight = theme === 'daylight';
  root.dataset.theme = theme;
  root.style.colorScheme = isLight ? 'light' : 'dark';
  root.style.backgroundColor = isLight ? '#EFEFED' : '#090A0C';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', isLight ? '#EFEFED' : '#090A0C');
}
try {
  if (localStorage.getItem('bts_theme') === 'daylight') applyTheme('daylight');
} catch { /* Storage may be disabled. The toggle works in memory. */ }
toggle.hidden = false;
toggle.addEventListener('click', () => {
  const next = root.dataset.theme === 'daylight' ? 'obsidian' : 'daylight';
  applyTheme(next);
  try {
    localStorage.setItem('bts_theme', next);
  } catch { /* ignore storage errors */ }
});
