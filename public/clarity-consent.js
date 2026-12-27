// Optional Microsoft Clarity on public pages only. Never load in preview builds.
(() => {
  const tag = document.currentScript;
  const key = 'clarity-choice-v1';
  const blocked = () => location.hostname !== 'bulktechstack.com' || location.search || location.hash ||
    /\b(room|invite|report|checkout|profile|account|vault|payment|private|share)\b/i.test(location.pathname) ||
    navigator.globalPrivacyControl || [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack].some(v => /^(1|yes)$/i.test(v)) ||
    window.__SHIPSITE_ANALYTICS_CONSENT__ === false || window.__shipsiteAnalyticsConsent === false;
  if (blocked() || window.clarity || !tag) return;
  let active = false;
  const panel = document.createElement('aside');
  panel.setAttribute('aria-label', 'Optional analytics');
  panel.style.cssText = 'position:fixed;bottom:12px;left:12px;max-width:min(320px,calc(100vw - 24px));box-sizing:border-box;z-index:2147483646;background:#172029;color:#fff;border-radius:10px;font:13px/1.5 system-ui;box-shadow:0 2px 12px #0002';
  function button(label, action) {
    const el = document.createElement('button');
    el.type = 'button';
    el.style.cssText = 'font:inherit;color:inherit;background:transparent;border:1px solid #ffffff50;border-radius:9px;padding:6px 10px;cursor:pointer';
    el.textContent = label;
    el.onclick = action;
    panel.append(el);
  }
  function choose(allow) {
    try { localStorage.setItem(key, allow ? 'yes' : 'no'); } catch {}
    panel.replaceChildren();
    if (allow && !blocked() && !active && !window.clarity) {
      active = true;
      document.body.setAttribute('data-clarity-mask', 'true');
      const queue = window.clarity = function () { (queue.q ||= []).push(arguments); };
      queue('consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' });
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'origin';
      script.src = tag.dataset.clarity;
      document.head.append(script);
    } else if (!allow && active) {
      active = false;
      window.clarity('consentv2', { analytics_Storage: 'denied', ad_Storage: 'denied' });
      window.clarity('stop');
      location.reload();
      return;
    }
    button('Analytics settings', promptChoice);
  }
  function promptChoice() {
    const p = document.createElement('p');
    p.style.cssText = 'margin:12px;color:inherit;font:inherit';
    p.textContent = 'Allow Microsoft Clarity to use analytics cookies and record masked interactions for heatmaps and session replay? You can change this here anytime.';
    panel.replaceChildren(p);
    button('Allow', () => choose(true));
    button('Decline', () => choose(false));
  }
  document.body.append(panel);
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  if (saved === 'yes' || saved === 'no') choose(saved === 'yes');
  else promptChoice();
  addEventListener('shipsite:analytics-consent', e => { if (e.detail === false) choose(false); });
  addEventListener('storage', e => { if (e.key === key && e.newValue !== 'yes' && active) choose(false); });
})();