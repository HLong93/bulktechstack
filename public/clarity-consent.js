// Optional GA4 and Microsoft Clarity on public pages only. Never load in preview builds.
(() => {
  const tag = document.currentScript;
  // v2 did not disclose checkout counts. Keep prior refusals, never upgrade a yes.
  const key = 'analytics-choice-v3';
  const publicPages = new Set(['/', '/es/', '/de/', '/fr/', '/ja/', '/pt/', '/dns-stack-decoder/',
    '/csv-tech-stack-checker/', '/compare/', '/builtwith-vs-wappalyzer/', '/vs-builtwith/', '/mxtoolbox-alternative/',
    '/wappalyzer-alternative/', '/vs-runsonwhat/', '/pricing/', '/about/', '/methodology/',
    '/contact/', '/help/', '/for-outbound-sdrs/', '/privacy/', '/terms/', '/refunds/', '/cookies/']);
  const blocked = () => location.origin !== 'https://bulktechstack.com' || location.hostname !== 'bulktechstack.com' ||
    location.search || location.hash || !publicPages.has(location.pathname) ||
    navigator.globalPrivacyControl || [navigator.doNotTrack, window.doNotTrack, navigator.msDoNotTrack].some(v => /^(1|yes)$/i.test(v)) ||
    window.__SHIPSITE_ANALYTICS_CONSENT__ === false || window.__shipsiteAnalyticsConsent === false;
  if (blocked() || window.clarity || !tag) return;
  let active = false;
  // The template is inert. Read its stream ID and load the tag only through
  // our first-party gateway after consent. Older cached pages use data-ga4.
  const source = document.getElementById('analytics-google-tag')?.content?.querySelector('script[src]');
  const id = source ? new URL(source.src).searchParams.get('id') : tag.dataset.ga4;
  function enableGoogle() {
    if (!/^G-[0-9A-Z]{10}$/.test(id) || window.gtag) return;
    const layer = window.dataLayer ||= [];
    function push() { layer.push(arguments); }
    // Only forward known milestones. No form values, page titles, query strings or referrers.
    const safe = {page_location: location.origin + '/', page_title: location.hostname, page_referrer: ''};
    const events = new Set(['task_start', 'task_complete', 'task_error', 'export', 'tool_job']);
    window.gtag = (command, name) => {
      if (active && !blocked() && command === 'event' && events.has(name))
        push('event', name, {...safe, send_to: id});
    };
    push('consent', 'default', {analytics_storage:'granted', ad_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'});
    push('js', new Date());
    push('config', id, {...safe, allow_google_signals:false, allow_ad_personalization_signals:false, allow_enhanced_conversions:false, send_page_view:true});
    // The gateway already sends the initial view. Do not send a second one.
    loadTag(0);
  }
  function loadTag(attempt) {
    if (!active || blocked()) return;
    const loader = document.createElement('script');
    loader.async = true;
    loader.referrerPolicy = 'origin';
    loader.src = '/metrics/';
    if (attempt === 0) loader.onerror = () => window.setTimeout(() => loadTag(1), 1800);
    document.head.append(loader);
  }
  const copy = {
    es: {
      label: 'Análisis opcional', settings: 'Configurar el análisis', allow: 'Permitir', decline: 'Rechazar', details: 'Detalles',
      short: 'Cookies opcionales de análisis (GA4 y Clarity).',
      prompt: '¿Permites que Google Analytics cuente las visitas y el uso de las herramientas y que Microsoft Clarity registre las interacciones con los datos enmascarados para crear mapas de calor y reproducir sesiones? Ambos usan cookies de análisis. Puedes cambiar tu elección aquí en cualquier momento.',
    },
    de: {
      label: 'Optionale Analyse', settings: 'Analyseeinstellungen', allow: 'Erlauben', decline: 'Ablehnen', details: 'Details',
      short: 'Optionale Analyse-Cookies (GA4 & Clarity).',
      prompt: 'Darf Google Analytics Besuche und die Nutzung der Tools zählen? Darf Microsoft Clarity Interaktionen mit maskierten Daten für Heatmaps und Sitzungswiedergaben aufzeichnen? Beide Dienste verwenden Analyse-Cookies. Sie können Ihre Auswahl hier jederzeit ändern.',
    },
    fr: {
      label: 'Analyse facultative', settings: 'Paramètres d’analyse', allow: 'Accepter', decline: 'Refuser', details: 'Détails',
      short: 'Cookies d’analyse facultatifs (GA4 et Clarity).',
      prompt: 'Autorisez-vous Google Analytics à compter les visites et les utilisations de l’outil, et Microsoft Clarity à enregistrer les interactions masquées pour les cartes de chaleur et la relecture des sessions ? Ces deux services utilisent des cookies d’analyse. Vous pouvez modifier votre choix ici à tout moment.',
    },
    ja: {
      label: '任意のアクセス解析', settings: 'アクセス解析の設定', allow: '許可する', decline: '拒否する', details: '詳細',
      short: '任意の解析 Cookie（GA4・Clarity）。',
      prompt: 'Google Analyticsによる訪問数・ツール利用回数の集計と、Microsoft Clarityによるヒートマップ作成・セッション再生用の操作記録（入力内容はマスク）を許可しますか？ どちらも解析用Cookieを使用します。設定はここでいつでも変更できます。',
    },
    pt: {
      label: 'Análise opcional', settings: 'Configurações de análise', allow: 'Aceitar', decline: 'Recusar', details: 'Detalhes',
      short: 'Cookies opcionais de análise (GA4 e Clarity).',
      prompt: 'Permite que o Google Analytics conte as visitas e o uso da ferramenta e que o Microsoft Clarity registre as interações com dados mascarados para mapas de calor e reprodução de sessões? Os dois usam cookies de análise. Você pode mudar sua escolha aqui a qualquer momento.',
    },
  }[document.documentElement.lang] ?? {
    label: 'Optional analytics', settings: 'Analytics settings', allow: 'Allow', decline: 'Decline', details: 'Details',
    short: 'Optional analytics: daily usage & checkout counts, Plausible, GA4 & Clarity cookies.',
    prompt: 'Allow daily counts of sample use, pricing and checkout steps, Plausible for traffic, Google Analytics for visits and tool use, and Microsoft Clarity for masked heatmaps and replay? Google and Microsoft use analytics cookies. You can change this here anytime.',
  };
  const panel = document.createElement('aside');
  panel.className = 'analytics-choice';
  panel.setAttribute('data-analytics-choice', '');
  panel.setAttribute('aria-label', copy.label);
  const baseStyle = 'width:fit-content;margin:10px auto;max-width:min(640px,calc(100vw - 24px));box-sizing:border-box;background:var(--bts-bg-elevated,#161920);color:var(--bts-ink-primary,#f3f2ee);border:1px solid var(--bts-border-strong,rgba(243,242,238,0.30));border-radius:6px;font:13px/1.5 system-ui;box-shadow:var(--bts-shadow-hud,0 8px 24px rgba(0,0,0,0.48))';
  const promptStyle = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:60;width:min(440px,calc(100vw - 24px));margin:0 auto;padding:10px 12px;box-sizing:border-box;background:var(--bts-bg-elevated,#161920);color:var(--bts-ink-primary,#f3f2ee);border:1px solid var(--bts-border-strong,rgba(243,242,238,0.30));border-radius:6px;font:13px/1.45 system-ui;box-shadow:var(--bts-shadow-hud,0 8px 24px rgba(0,0,0,0.48))';
  panel.style.cssText = baseStyle;
  function button(label, action, container = panel) {
    const el = document.createElement('button');
    el.type = 'button';
    el.style.cssText = 'font:inherit;font-weight:600;color:var(--bts-ink-primary,#f3f2ee);background:var(--bts-bg-base,#0f1115);border:1px solid var(--bts-border-strong,rgba(243,242,238,0.30));border-radius:3px;min-height:44px;padding:6px 12px;cursor:pointer';
    el.textContent = label;
    el.onclick = action;
    container.append(el);
  }
  function clearAnalyticsCookies() {
    try {
      for (const part of document.cookie.split(';')) {
        const name = part.split('=')[0].trim();
        if (!/^(?:_ga(?:_[A-Z0-9]+)?|_gid|_gat(?:_[A-Za-z0-9_]+)?|_clck|_clsk)$/.test(name)) continue;
        const expire = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
        document.cookie = expire;
        document.cookie = expire + '; Domain=' + location.hostname;
      }
    } catch { /* The browser may disable site storage. */ }
  }
  function choose(allow) {
    try {
      localStorage.setItem(key, allow ? 'yes' : 'no');
      if (!allow) localStorage.setItem('analytics-choice-v2', 'no');
    } catch { /* A failed write must not override a refusal in this tab. */ }
    window.__btsAnalyticsChoice = allow;
    window.dispatchEvent?.(new CustomEvent('bts:analytics-choice', { detail: allow }));
    panel.replaceChildren();
    panel.className = 'analytics-choice';
    panel.style.cssText = baseStyle;
    panel.style.padding = '0';
    document.body.append(panel);
    if (!allow) clearAnalyticsCookies();
    if (allow && !blocked() && !active && !window.clarity) {
      active = true;
      enableGoogle();
      document.body.setAttribute('data-clarity-mask', 'true');
      const queue = window.clarity = function () { (queue.q ||= []).push(arguments); };
      queue('consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' });
      // The app reports page_view once per route. If it ran before consent,
      // mark only the current view now. Do not replay prior actions or send paths.
      const views = window.__shipsiteEvents;
      const probe = navigator.webdriver === true || window.__shipsiteProbe === true ||
        window.__shipsiteProbe === 1 || /HeadlessChrome|Playwright|Puppeteer/i.test(navigator.userAgent || '');
      if (!probe && Array.isArray(views) && views.some(e => e?.name === 'page_view' && e.path === location.pathname)) {
        const name = 'page_view';
        window.clarity?.('event', name);
        window.clarity?.('set', 'funnel_step', name);
      }
      const script = document.createElement('script');
      script.async = true;
      script.referrerPolicy = 'origin';
      script.src = tag.dataset.clarity;
      document.head.append(script);
    } else if (!allow && active) {
      active = false;
      window['ga-disable-' + id] = true;
      window.clarity('consentv2', { analytics_Storage: 'denied', ad_Storage: 'denied' });
      window.clarity('stop');
      clearAnalyticsCookies();
      location.reload();
      return;
    }
    button(copy.settings, () => {
      promptChoice();
      panel.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      panel.querySelector('button')?.focus({ preventScroll: true });
    });
  }
  function promptChoice() {
    panel.className = 'analytics-choice is-prompt';
    panel.style.cssText = promptStyle;
    const p = document.createElement('p');
    p.style.cssText = 'margin:0 0 4px;color:inherit;font-size:12px;line-height:1.35';
    p.textContent = copy.short;
    const details = document.createElement('details');
    details.style.cssText = 'margin:0 0 6px;font-size:12px;color:var(--bts-ink-secondary,#c9c8c2)';
    const summary = document.createElement('summary');
    summary.style.cssText = 'cursor:pointer;color:var(--bts-signal-bright,#67dceb);text-decoration:underline;width:fit-content';
    summary.textContent = copy.details;
    const full = document.createElement('p');
    full.style.cssText = 'margin:6px 0 0;color:inherit;font:inherit';
    full.textContent = copy.prompt;
    details.append(summary, full);
    const actions = document.createElement('div');
    actions.className = 'analytics-choice-actions';
    actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center';
    button(copy.allow, () => choose(true), actions);
    button(copy.decline, () => choose(false), actions);
    panel.replaceChildren(p, details, actions);
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  if (saved === 'yes' || saved === 'no') choose(saved === 'yes');
  else if (localStorageSafeDecline()) choose(false);
  else {
    // Keep the first-visit prompt out of document flow (0 CLS) and the settings link below the app.
    document.body.append(panel);
    promptChoice();
  }
  function localStorageSafeDecline() {
    try {
      return localStorage.getItem('analytics-choice-v2') === 'no' || localStorage.getItem('clarity-choice-v1') === 'no';
    } catch { return false; }
  }
  addEventListener('shipsite:analytics-consent', e => { if (e.detail === false) choose(false); });
  addEventListener('storage', e => {
    if (active && (e.key === null || (e.key === key && e.newValue !== 'yes') ||
        (e.key === 'analytics-choice-v2' && e.newValue === 'no'))) choose(false);
  });
})();