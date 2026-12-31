export function render({site,landing,prices,client,nonce,route,challengeHash,sku}){
  const privacy=route==='privacy'
  const title=privacy?'Purchase privacy':sku?'Confirm your purchase':'Your purchases'
  const app=site==='audiobpmcalculator.com'?'LoopBatch':'Site Purchase Access'
  const kicker=privacy?'Privacy notice':sku?'Purchase checkout':'Account access'
  const brandMark=`<svg class="brand-mark" width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true" focusable="false"><rect x="0.75" y="0.75" width="24.5" height="24.5" rx="5.25" fill="#0F141D" stroke="#263244" stroke-width="1.2"/><path d="M13 3.5v19M3.5 13h19" stroke="#22D3EE" stroke-opacity=".16" stroke-width=".8"/><path d="M8 9.2 13 13l5.5-3.4M13 13l4.6 5.2M13 13 8.2 17.6" stroke="#94A3B8" stroke-opacity=".75" stroke-width="1.15" stroke-linecap="round"/><circle cx="13" cy="13" r="4.2" stroke="#22D3EE" stroke-width="1.35" stroke-dasharray="19 8" stroke-linecap="round"/><circle cx="13" cy="13" r="1.7" fill="#22D3EE"/><circle cx="8" cy="9.2" r="1.5" fill="#F1F5F9"/><circle cx="18.5" cy="9.6" r="1.5" fill="#F1F5F9"/><circle cx="17.6" cy="18.2" r="1.4" fill="#38BDF8"/><circle cx="8.2" cy="17.6" r="1.4" fill="#A78BFA"/></svg>`
  const observatoryArt=`<svg class="constellation" viewBox="0 0 880 680" fill="none" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="obs-core-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity=".13"/>
      <stop offset="48%" stop-color="#38BDF8" stop-opacity=".045"/>
      <stop offset="100%" stop-color="#070A0F" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="obs-hub-glow" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity=".28"/>
      <stop offset="60%" stop-color="#22D3EE" stop-opacity=".06"/>
      <stop offset="100%" stop-color="#22D3EE" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="obs-ring-grad" x1="160" y1="120" x2="720" y2="560" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity=".28"/>
      <stop offset="50%" stop-color="#475569" stop-opacity=".14"/>
      <stop offset="100%" stop-color="#22D3EE" stop-opacity=".24"/>
    </linearGradient>
    <linearGradient id="obs-beam-a" x1="440" y1="146" x2="442" y2="330" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity=".62"/>
      <stop offset="100%" stop-color="#38BDF8" stop-opacity=".18"/>
    </linearGradient>
    <linearGradient id="obs-beam-b" x1="626" y1="276" x2="442" y2="330" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity=".55"/>
      <stop offset="100%" stop-color="#A78BFA" stop-opacity=".18"/>
    </linearGradient>
    <linearGradient id="obs-beam-c" x1="254" y1="278" x2="558" y2="492" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#22D3EE" stop-opacity=".42"/>
      <stop offset="50%" stop-color="#94A3B8" stop-opacity=".22"/>
      <stop offset="100%" stop-color="#22D3EE" stop-opacity=".42"/>
    </linearGradient>
  </defs>

  <!-- Ambient optical depth -->
  <circle cx="440" cy="340" r="310" fill="url(#obs-core-glow)"/>

  <!-- Optical calibration axes & corner registration brackets -->
  <g stroke="#1E293B" stroke-width="1">
    <line x1="40" y1="340" x2="840" y2="340" stroke-opacity=".75"/>
    <line x1="440" y1="36" x2="440" y2="644" stroke-opacity=".75"/>
  </g>
  <g stroke="#334155" stroke-width="1" stroke-opacity=".65">
    <path d="M120 336v8M200 336v8M280 336v8M360 336v8M520 336v8M600 336v8M680 336v8M760 336v8"/>
    <path d="M436 100h8M436 180h8M436 260h8M436 420h8M436 500h8M436 580h8"/>
  </g>
  <g stroke="#22D3EE" stroke-width="1.2" stroke-opacity=".42" stroke-linecap="square">
    <path d="M36 56V36h20M844 56V36h-20M36 624v20h20M844 624v20h-20"/>
  </g>

  <!-- Concentric telemetry rings -->
  <circle cx="440" cy="340" r="106" stroke="#22D3EE" stroke-opacity=".16" stroke-width="1" stroke-dasharray="2 6"/>
  <circle cx="440" cy="340" r="196" stroke="url(#obs-ring-grad)" stroke-width="1"/>
  <circle class="orbit-ring" cx="440" cy="340" r="282" stroke="#334155" stroke-opacity=".5" stroke-width="1" stroke-dasharray="4 9"/>
  <g stroke="#38BDF8" stroke-opacity=".28" stroke-width="1">
    <path d="M440 53v10M440 617v10M153 340h10M717 340h10M240 140l7 7M640 140l-7 7M240 540l7-7M640 540l-7-7"/>
  </g>

  <!-- Remote resolver reference reticles -->
  <g stroke="#22D3EE" stroke-opacity=".35" stroke-width="1">
    <rect x="86" y="88" width="12" height="12" rx="1.5" fill="#070B10"/>
    <rect x="90" y="92" width="4" height="4" fill="#22D3EE" fill-opacity=".65" stroke="none"/>
    <rect x="782" y="88" width="12" height="12" rx="1.5" fill="#070B10"/>
    <rect x="786" y="92" width="4" height="4" fill="#22D3EE" fill-opacity=".65" stroke="none"/>
    <rect x="434" y="618" width="12" height="12" rx="1.5" fill="#070B10"/>
    <rect x="438" y="622" width="4" height="4" fill="#38BDF8" fill-opacity=".55" stroke="none"/>
  </g>
  <g stroke="#22D3EE" stroke-opacity=".11" stroke-width="1" stroke-dasharray="2 6">
    <path d="M98 94 254 278M782 94 626 276M440 618 440 492"/>
  </g>

  <!-- Pentagonal hub orbital chords -->
  <path d="M440 146 626 276 558 492 314 488 254 278Z" stroke="#22D3EE" stroke-opacity=".16" stroke-width="1" stroke-dasharray="3 6"/>

  <!-- Satellite vendor filaments -->
  <g stroke-width="1" stroke-opacity=".34">
    <path d="M440 146 382 72" stroke="#22D3EE"/>
    <path d="M440 146 446 62" stroke="#F59E0B"/>
    <path d="M440 146 524 84" stroke="#38BDF8"/>
    <path d="M440 146 344 122" stroke="#94A3B8"/>

    <path d="M626 276 704 186" stroke="#94A3B8"/>
    <path d="M626 276 736 272" stroke="#F59E0B"/>
    <path d="M626 276 714 358" stroke="#38BDF8"/>
    <path d="M626 276 664 148" stroke="#22D3EE" stroke-dasharray="3 4"/>

    <path d="M558 492 658 464" stroke="#38BDF8"/>
    <path d="M558 492 642 544" stroke="#22D3EE"/>
    <path d="M558 492 596 596" stroke="#F59E0B"/>
    <path d="M558 492 512 590" stroke="#94A3B8"/>

    <path d="M314 488 216 444" stroke="#F59E0B" stroke-dasharray="3 4"/>
    <path d="M314 488 212 526" stroke="#94A3B8"/>
    <path d="M314 488 264 592" stroke="#F59E0B"/>
    <path d="M314 488 358 588" stroke="#22D3EE"/>

    <path d="M254 278 176 174" stroke="#22D3EE"/>
    <path d="M254 278 142 266" stroke="#A78BFA"/>
    <path d="M254 278 164 348" stroke="#94A3B8"/>
    <path d="M254 278 216 142" stroke="#38BDF8"/>
  </g>

  <!-- Primary curved & direct core topology mesh -->
  <g stroke-width="1.05" stroke-opacity=".44">
    <path d="M440 146 Q442 206 440 264" stroke="url(#obs-beam-a)" stroke-width="1.35"/>
    <path d="M440 146 Q486 210 498 292" stroke="#38BDF8" stroke-opacity=".34"/>
    <path d="M440 146 Q408 212 390 292" stroke="#94A3B8" stroke-opacity=".34"/>
    <path d="M440 146 Q410 190 392 230" stroke="#F59E0B" stroke-opacity=".32"/>
    <path d="M440 146 Q492 240 532 330" stroke="#94A3B8" stroke-opacity=".24"/>

    <path d="M626 276 Q564 282 498 292" stroke="url(#obs-beam-b)" stroke-width="1.3"/>
    <path d="M626 276 Q576 306 532 330" stroke="#F59E0B" stroke-opacity=".35"/>
    <path d="M626 276 Q550 326 484 368" stroke="#94A3B8" stroke-opacity=".34"/>
    <path d="M626 276 Q532 252 440 264" stroke="#A78BFA" stroke-opacity=".28"/>
    <path d="M626 276 Q552 362 486 426" stroke="#22D3EE" stroke-opacity=".28" stroke-dasharray="3 4"/>

    <path d="M558 492 Q522 458 486 426" stroke="#22D3EE" stroke-opacity=".46" stroke-width="1.25"/>
    <path d="M558 492 Q518 428 484 368" stroke="#94A3B8" stroke-opacity=".36"/>
    <path d="M558 492 Q494 446 428 396" stroke="#94A3B8" stroke-opacity=".34"/>
    <path d="M558 492 Q548 412 532 330" stroke="#38BDF8" stroke-opacity=".26"/>
    <path d="M558 492 Q498 410 442 330" stroke="url(#obs-beam-c)" stroke-width="1.2"/>

    <path d="M314 488 Q336 448 356 412" stroke="#38BDF8" stroke-opacity=".46" stroke-width="1.25"/>
    <path d="M314 488 Q372 442 428 396" stroke="#94A3B8" stroke-opacity=".36"/>
    <path d="M314 488 Q344 420 378 356" stroke="#A78BFA" stroke-opacity=".34"/>
    <path d="M314 488 Q398 456 486 426" stroke="#22D3EE" stroke-opacity=".25" stroke-dasharray="3 4"/>
    <path d="M314 488 Q382 406 442 330" stroke="#94A3B8" stroke-opacity=".3"/>

    <path d="M254 278 Q322 284 390 292" stroke="#22D3EE" stroke-opacity=".46" stroke-width="1.3"/>
    <path d="M254 278 Q316 322 378 356" stroke="#A78BFA" stroke-opacity=".36"/>
    <path d="M254 278 Q324 252 392 230" stroke="#94A3B8" stroke-opacity=".3"/>
    <path d="M254 278 Q304 348 356 412" stroke="#38BDF8" stroke-opacity=".28"/>
    <path d="M254 278 Q348 306 442 330" stroke="url(#obs-beam-c)" stroke-width="1.2"/>

    <!-- Core nexus cross-links -->
    <path d="M440 264 442 330M498 292 442 330M484 368 442 330M428 396 442 330M378 356 442 330M390 292 442 330" stroke="#22D3EE" stroke-opacity=".26" stroke-width="1"/>
  </g>

  <!-- Shared interior concentric signal nodes (observatory target-ring motif) -->
  <g>
    <!-- Central nexus -->
    <circle cx="442" cy="330" r="14" fill="#22D3EE" fill-opacity=".11" stroke="#22D3EE" stroke-opacity=".55" stroke-width="1.2"/>
    <circle cx="442" cy="330" r="6" fill="#080C12" stroke="#22D3EE" stroke-width="1.4"/>
    <circle cx="442" cy="330" r="2.2" fill="#E6EDF3"/>

    <!-- Violet AI shared nodes -->
    <circle cx="440" cy="264" r="10.5" fill="#A78BFA" fill-opacity=".18" stroke="#A78BFA" stroke-opacity=".58" stroke-width="1.1"/>
    <circle cx="440" cy="264" r="3.4" fill="#080C12"/>
    <circle cx="378" cy="356" r="10.5" fill="#A78BFA" fill-opacity=".18" stroke="#A78BFA" stroke-opacity=".58" stroke-width="1.1"/>
    <circle cx="378" cy="356" r="3.4" fill="#080C12"/>

    <!-- Azure Cloud shared nodes -->
    <circle cx="498" cy="292" r="10.5" fill="#38BDF8" fill-opacity=".18" stroke="#38BDF8" stroke-opacity=".6" stroke-width="1.1"/>
    <circle cx="498" cy="292" r="3.4" fill="#080C12"/>
    <circle cx="356" cy="412" r="8.5" fill="#38BDF8" fill-opacity=".18" stroke="#38BDF8" stroke-opacity=".56" stroke-width="1"/>
    <circle cx="356" cy="412" r="2.8" fill="#080C12"/>

    <!-- Workspace neutral shared rings -->
    <circle cx="390" cy="292" r="11" fill="#94A3B8" fill-opacity=".16" stroke="#CBD5E1" stroke-opacity=".46" stroke-width="1.1"/>
    <circle cx="390" cy="292" r="3.6" fill="#080C12"/>
    <circle cx="484" cy="368" r="11" fill="#94A3B8" fill-opacity=".16" stroke="#CBD5E1" stroke-opacity=".46" stroke-width="1.1"/>
    <circle cx="484" cy="368" r="3.6" fill="#080C12"/>
    <circle cx="428" cy="396" r="10.5" fill="#94A3B8" fill-opacity=".16" stroke="#CBD5E1" stroke-opacity=".44" stroke-width="1.1"/>
    <circle cx="428" cy="396" r="3.4" fill="#080C12"/>

    <!-- CRM amber & Security cyan bridge nodes -->
    <circle cx="532" cy="330" r="8.5" fill="#F59E0B" fill-opacity=".18" stroke="#F59E0B" stroke-opacity=".62" stroke-width="1"/>
    <circle cx="532" cy="330" r="2.8" fill="#080C12"/>
    <circle cx="392" cy="230" r="8" fill="#F59E0B" fill-opacity=".17" stroke="#F59E0B" stroke-opacity=".58" stroke-width="1"/>
    <circle cx="392" cy="230" r="2.6" fill="#080C12"/>
    <circle cx="486" cy="426" r="9" fill="#22D3EE" fill-opacity=".18" stroke="#22D3EE" stroke-opacity=".65" stroke-width="1.1"/>
    <circle cx="486" cy="426" r="3" fill="#080C12"/>
  </g>

  <!-- Outer satellite vendor signal dots -->
  <g>
    <!-- Hub A satellites -->
    <circle cx="382" cy="72" r="8" fill="#22D3EE" fill-opacity=".12"/><circle cx="382" cy="72" r="4.2" fill="#22D3EE"/>
    <circle cx="446" cy="62" r="4" fill="#F59E0B"/>
    <circle cx="524" cy="84" r="8" fill="#38BDF8" fill-opacity=".12"/><circle cx="524" cy="84" r="4.2" fill="#38BDF8"/>
    <circle cx="344" cy="122" r="3.6" fill="#94A3B8"/>

    <!-- Hub B satellites -->
    <circle cx="704" cy="186" r="4" fill="#94A3B8"/>
    <circle cx="736" cy="272" r="8" fill="#F59E0B" fill-opacity=".12"/><circle cx="736" cy="272" r="4.2" fill="#F59E0B"/>
    <circle cx="714" cy="358" r="4" fill="#38BDF8"/>
    <circle cx="664" cy="148" r="3.6" fill="#22D3EE"/>

    <!-- Hub C satellites -->
    <circle cx="658" cy="464" r="8" fill="#38BDF8" fill-opacity=".12"/><circle cx="658" cy="464" r="4.2" fill="#38BDF8"/>
    <circle cx="642" cy="544" r="4" fill="#22D3EE"/>
    <circle cx="596" cy="596" r="4" fill="#F59E0B"/>
    <circle cx="512" cy="590" r="3.8" fill="#94A3B8"/>

    <!-- Hub D satellites -->
    <circle cx="216" cy="444" r="8" fill="#F59E0B" fill-opacity=".12"/><circle cx="216" cy="444" r="4.2" fill="#F59E0B"/>
    <circle cx="212" cy="526" r="3.8" fill="#94A3B8"/>
    <circle cx="264" cy="592" r="4" fill="#F59E0B"/>
    <circle cx="358" cy="588" r="4" fill="#22D3EE"/>

    <!-- Hub E satellites -->
    <circle cx="176" cy="174" r="8" fill="#22D3EE" fill-opacity=".12"/><circle cx="176" cy="174" r="4.2" fill="#22D3EE"/>
    <circle cx="142" cy="266" r="8" fill="#A78BFA" fill-opacity=".14"/><circle cx="142" cy="266" r="4.4" fill="#A78BFA"/>
    <circle cx="164" cy="348" r="3.8" fill="#94A3B8"/>
    <circle cx="216" cy="142" r="3.8" fill="#38BDF8"/>
  </g>

  <!-- 5 Signature cyan-arc target hub nodes (DNS record layers) -->
  <!-- Hub A: MX -->
  <g transform="translate(440,146)">
    <circle r="38" fill="url(#obs-hub-glow)"/>
    <circle r="22" stroke="#1E293B" stroke-width="1.2"/>
    <circle r="22" stroke="#22D3EE" stroke-width="2" stroke-dasharray="102 38" stroke-dashoffset="16" stroke-linecap="round"/>
    <circle r="15.5" fill="#080C12" stroke="#2B384B" stroke-width="1"/>
    <path d="M-4 0h8M0-4v8" stroke="#CBD5E1" stroke-width="1.15" stroke-linecap="round"/>
    <rect x="-18" y="27" width="36" height="17" rx="3.5" fill="#0A0F16" stroke="#1F2C3D" stroke-width="1"/>
    <text x="0" y="38.8" text-anchor="middle" fill="#CBD5E1" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="9.5" font-weight="600" letter-spacing=".06em">MX</text>
  </g>
  <!-- Hub B: TXT -->
  <g transform="translate(626,276)">
    <circle r="38" fill="url(#obs-hub-glow)"/>
    <circle r="22" stroke="#1E293B" stroke-width="1.2"/>
    <circle r="22" stroke="#22D3EE" stroke-width="2" stroke-dasharray="96 44" stroke-dashoffset="-24" stroke-linecap="round"/>
    <circle r="15.5" fill="#080C12" stroke="#2B384B" stroke-width="1"/>
    <path d="M-4 0h8M0-4v8" stroke="#CBD5E1" stroke-width="1.15" stroke-linecap="round"/>
    <rect x="-20" y="27" width="40" height="17" rx="3.5" fill="#0A0F16" stroke="#1F2C3D" stroke-width="1"/>
    <text x="0" y="38.8" text-anchor="middle" fill="#CBD5E1" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="9.5" font-weight="600" letter-spacing=".06em">TXT</text>
  </g>
  <!-- Hub C: CNAME -->
  <g transform="translate(558,492)">
    <circle r="38" fill="url(#obs-hub-glow)"/>
    <circle r="22" stroke="#1E293B" stroke-width="1.2"/>
    <circle r="22" stroke="#22D3EE" stroke-width="2" stroke-dasharray="108 32" stroke-dashoffset="48" stroke-linecap="round"/>
    <circle r="15.5" fill="#080C12" stroke="#2B384B" stroke-width="1"/>
    <path d="M-4 0h8M0-4v8" stroke="#CBD5E1" stroke-width="1.15" stroke-linecap="round"/>
    <rect x="-25" y="27" width="50" height="17" rx="3.5" fill="#0A0F16" stroke="#1F2C3D" stroke-width="1"/>
    <text x="0" y="38.8" text-anchor="middle" fill="#CBD5E1" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="9.5" font-weight="600" letter-spacing=".06em">CNAME</text>
  </g>
  <!-- Hub D: NS -->
  <g transform="translate(314,488)">
    <circle r="38" fill="url(#obs-hub-glow)"/>
    <circle r="22" stroke="#1E293B" stroke-width="1.2"/>
    <circle r="22" stroke="#22D3EE" stroke-width="2" stroke-dasharray="92 48" stroke-dashoffset="84" stroke-linecap="round"/>
    <circle r="15.5" fill="#080C12" stroke="#2B384B" stroke-width="1"/>
    <path d="M-4 0h8M0-4v8" stroke="#CBD5E1" stroke-width="1.15" stroke-linecap="round"/>
    <rect x="-18" y="27" width="36" height="17" rx="3.5" fill="#0A0F16" stroke="#1F2C3D" stroke-width="1"/>
    <text x="0" y="38.8" text-anchor="middle" fill="#CBD5E1" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="9.5" font-weight="600" letter-spacing=".06em">NS</text>
  </g>
  <!-- Hub E: DMARC -->
  <g transform="translate(254,278)">
    <circle r="38" fill="url(#obs-hub-glow)"/>
    <circle r="22" stroke="#1E293B" stroke-width="1.2"/>
    <circle r="22" stroke="#22D3EE" stroke-width="2" stroke-dasharray="100 40" stroke-dashoffset="-52" stroke-linecap="round"/>
    <circle r="15.5" fill="#080C12" stroke="#2B384B" stroke-width="1"/>
    <path d="M-4 0h8M0-4v8" stroke="#CBD5E1" stroke-width="1.15" stroke-linecap="round"/>
    <rect x="-25" y="27" width="50" height="17" rx="3.5" fill="#0A0F16" stroke="#1F2C3D" stroke-width="1"/>
    <text x="0" y="38.8" text-anchor="middle" fill="#CBD5E1" font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="9.5" font-weight="600" letter-spacing=".06em">DMARC</text>
  </g>
</svg>`

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="account-version" content="3"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | ${site}</title>
<style>
*,*::before,*::after{box-sizing:border-box}
:root{
  --bg:#06080C;
  --rail:#0A0D13;
  --surface:#0E131B;
  --line:#1B2432;
  --line-strong:#283548;
  --cyan:#22D3EE;
  --cyan-soft:rgba(34,211,238,.1);
  --cyan-edge:rgba(34,211,238,.36);
  --fg:#F8FAFC;
  --fg-body:#9AA6B8;
  --fg-muted:#7B889B;
  --sans:system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
  --mono:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono",monospace;
}
html,body{height:100%}
body{
  margin:0;min-height:100vh;min-height:100svh;
  display:flex;flex-direction:column;
  background:var(--bg);color:var(--fg);
  font:400 15px/1.6 var(--sans);
  -webkit-font-smoothing:antialiased;
  text-rendering:optimizeLegibility;
}
[hidden]{display:none!important}
a:focus-visible,button:focus-visible{outline:2px solid var(--cyan);outline-offset:2px}

/* Functional observatory instrument header */
.topbar{
  position:sticky;top:0;z-index:10;
  flex:none;height:54px;
  display:flex;align-items:center;justify-content:space-between;gap:12px;
  padding:0 clamp(14px,2.5vw,28px);
  background:rgba(10,13,19,.92);
  border-bottom:1px solid var(--line);
  backdrop-filter:blur(10px);
}
.brand{
  display:inline-flex;align-items:center;gap:10px;min-width:0;
  color:var(--fg);text-decoration:none;
  font:700 15.5px/1 var(--sans);letter-spacing:-.025em;
}
.brand-mark{flex:none;display:block}
.brand-name{white-space:nowrap}
.nav-return{
  display:inline-flex;align-items:center;gap:7px;flex:none;
  min-height:34px;padding:0 12px;
  color:var(--fg-body);text-decoration:none;
  font:500 12.5px/1 var(--mono);letter-spacing:-.01em;
  background:var(--surface);border:1px solid var(--line-strong);border-radius:5px;
  transition:border-color .16s ease,color .16s ease,background .16s ease;
}
.nav-return:hover{color:var(--fg);border-color:var(--cyan-edge);background:#111824}
.nav-return svg{flex:none;color:var(--cyan)}

/* Blueprint gridded observatory layout */
.stage{
  flex:1;display:grid;
  grid-template-columns:minmax(360px,460px) 1fr;
  min-height:0;
}
.rail{
  position:relative;z-index:2;
  display:flex;flex-direction:column;justify-content:space-between;
  padding:clamp(28px,4.5vw,56px) clamp(22px,3.8vw,48px) 24px;
  background:var(--rail);
  border-right:1px solid var(--line);
  min-width:0;overflow-wrap:anywhere;
}
.rail-core{
  margin:auto 0;
  padding:8px 0 28px;
}
.kicker{
  margin:0 0 12px;
  font:600 11px/1.2 var(--mono);letter-spacing:.13em;text-transform:uppercase;
  color:var(--cyan);
}
h1{
  margin:0;
  font:700 clamp(28px,3.4vw,36px)/1.1 var(--sans);
  letter-spacing:-.035em;color:var(--fg);
}
.sku-line{
  margin:18px 0 0;
  padding:10px 14px;
  background:var(--surface);
  border:1px solid var(--line-strong);
  border-left:2px solid var(--cyan);
  border-radius:4px;
  font:500 13px/1.45 var(--mono);font-variant-numeric:tabular-nums;
  color:#E2E8F0;
}
#intro{
  margin:14px 0 0;max-width:38ch;
  font:400 15px/1.6 var(--sans);color:var(--fg-body);
}
#msg{
  margin:22px 0 0;
  padding:11px 14px;
  background:var(--surface);
  border:1px solid var(--line);
  border-left:2px solid var(--cyan);
  border-radius:4px;
  font:400 13px/1.55 var(--mono);font-variant-numeric:tabular-nums;
  color:#DCE5F0;
}
p:empty,#google:empty{display:none!important}

.actions{
  margin-top:24px;
  display:flex;flex-direction:column;align-items:flex-start;gap:12px;
}
/* Single white surface snug around official unaltered Google button */
#google{
  display:inline-flex;align-items:center;justify-content:center;
  width:fit-content;max-width:100%;
  background:#FFFFFF;
  border-radius:6px;
  padding:3px;
  line-height:0;
  box-shadow:0 2px 10px rgba(0,0,0,.45);
  overflow:hidden;
}

button{
  cursor:pointer;
  display:inline-flex;align-items:center;justify-content:center;
  min-height:42px;padding:0 18px;
  font:600 14px/1.2 var(--sans);letter-spacing:-.01em;
  border-radius:5px;
  transition:background .16s ease,border-color .16s ease,color .16s ease,opacity .16s ease;
}
#pay{
  width:100%;max-width:360px;min-height:44px;
  background:var(--cyan);color:#06090F;
  border:1px solid var(--cyan);
  font-weight:700;
}
#pay:hover:not(:disabled){background:#44DEF4;border-color:#44DEF4}
#out{
  background:var(--surface);color:#CBD5E1;
  border:1px solid var(--line-strong);
}
#out:hover:not(:disabled){border-color:var(--cyan-edge);color:var(--fg);background:#121926}
button:disabled{opacity:.55;cursor:not-allowed}

/* Observatory blueprint canvas & hero artwork */
.observatory{
  position:relative;overflow:hidden;
  display:flex;align-items:center;justify-content:center;
  padding:clamp(16px,2.5vw,36px);
  background-color:var(--bg);
  background-image:
    linear-gradient(to right,rgba(34,211,238,.055) 1px,transparent 1px),
    linear-gradient(to bottom,rgba(34,211,238,.055) 1px,transparent 1px),
    linear-gradient(to right,rgba(148,163,184,.045) 1px,transparent 1px),
    linear-gradient(to bottom,rgba(148,163,184,.045) 1px,transparent 1px);
  background-size:128px 128px,128px 128px,32px 32px,32px 32px;
  background-position:center center;
}
.observatory::after{
  content:"";position:absolute;inset:0;pointer-events:none;
  background:radial-gradient(ellipse 75% 70% at 50% 50%,transparent 48%,rgba(6,8,12,.72) 100%);
}
.constellation{
  position:relative;z-index:1;
  width:100%;height:100%;max-width:920px;max-height:720px;
  display:block;
}
@media(prefers-reduced-motion:no-preference){
  .orbit-ring{transform-origin:440px 340px;animation:obs-drift 120s linear infinite}
  @keyframes obs-drift{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
}

/* Footer */
footer{
  display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;
  padding-top:18px;
  border-top:1px solid var(--line);
  font:500 12.5px/1.4 var(--mono);
}
footer a{color:var(--cyan);text-decoration:none;text-underline-offset:4px}
footer a:hover{text-decoration:underline}
footer a:last-child{color:var(--fg-muted)}
footer a:last-child:hover{color:var(--fg-body)}

/* Privacy route reading layout */
body.is-privacy{
  background-color:var(--bg);
  background-image:
    linear-gradient(to right,rgba(34,211,238,.045) 1px,transparent 1px),
    linear-gradient(to bottom,rgba(34,211,238,.045) 1px,transparent 1px),
    linear-gradient(to right,rgba(148,163,184,.038) 1px,transparent 1px),
    linear-gradient(to bottom,rgba(148,163,184,.038) 1px,transparent 1px);
  background-size:128px 128px,128px 128px,32px 32px,32px 32px;
  background-position:center top;
}
.stage-privacy{
  flex:1;display:grid;place-items:center;
  padding:clamp(20px,5vw,56px) clamp(14px,4vw,28px);
}
.privacy-sheet{
  width:min(660px,100%);min-width:0;
  padding:clamp(24px,4.5vw,44px);
  background:var(--rail);
  border:1px solid var(--line);
  border-radius:6px;
  box-shadow:0 24px 64px rgba(0,0,0,.55);
  overflow-wrap:anywhere;
}
.privacy-sheet p{
  margin:15px 0 0;max-width:60ch;
  color:#B8C4D4;font-size:14.5px;line-height:1.68;
}
.privacy-sheet p a{color:var(--cyan);text-underline-offset:4px}
.back-link{
  display:inline-flex;align-items:center;gap:8px;
  margin-top:24px;min-height:40px;padding:0 15px;
  color:var(--cyan);text-decoration:none;
  font:600 13.5px/1 var(--sans);
  background:var(--surface);border:1px solid var(--cyan-edge);border-radius:5px;
  transition:background .16s ease,border-color .16s ease;
}
.back-link:hover{background:var(--cyan-soft);border-color:var(--cyan)}
.privacy-sheet footer{margin-top:28px}

/* Responsive mobile & tablet adaptation */
@media(max-width:900px){
  .stage{
    grid-template-columns:1fr;
    grid-template-rows:auto 1fr;
  }
  .observatory{
    order:-1;
    height:clamp(148px,calc(38svh - 72px),252px);
    padding:0;
    border-bottom:1px solid var(--line);
  }
  .observatory::after{
    background:linear-gradient(to bottom,rgba(6,8,12,.14) 0%,transparent 35%,rgba(10,13,19,.86) 100%);
  }
  .constellation{
    position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
    width:clamp(460px,94vw,680px);height:auto;max-width:none;max-height:none;
  }
  .rail{
    border-right:0;
    padding:24px clamp(16px,5.5vw,36px) max(22px,env(safe-area-inset-bottom));
  }
  .rail-core{margin:auto 0;padding:0 0 clamp(22px,calc(20svh - 102px),80px)}
}
@media(max-width:480px){
  .topbar{height:48px;padding:0 12px}
  .brand{font-size:14.5px;gap:8px}
  .brand-mark{width:23px;height:23px}
  .nav-return{min-height:30px;padding:0 9px;font-size:11.5px;gap:5px}
  h1{font-size:26px}
  #intro{font-size:14.5px}
  #pay{max-width:none}
}
@media(max-width:900px) and (max-height:540px){
  .observatory{height:108px}
  .rail{padding-top:18px}
  .rail-core{margin:0;padding-bottom:20px}
}
</style></head>
<body class="${privacy?'is-privacy':'is-auth'}">
<header class="topbar">
  <a class="brand" href="${landing}">${brandMark}<span class="brand-name">BulkTechStack</span></a>
  <a class="nav-return" href="${landing}"><svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 3.5 5.5 8 10 12.5"/></svg><span>Observatory</span></a>
</header>
${privacy?`<main class="stage-privacy"><article class="privacy-sheet"><p class="kicker">${kicker}</p><h1 id="heading">${title}</h1>
<p>${app} provides Google sign-in for paid purchases on ${app==='LoopBatch'?site:'ArcanaPair, MapYourStars, BulkTechStack and CouchLobby'}. Free tools require no account.</p>
<p>Google receives a sign-in request when you visit the account page. We verify your Google ID token and use a separate identifier for each site to associate orders and restore paid access. We do not store the token, your full email or profile picture. A secure first-party cookie and a masked account label identify your session for up to 30 days. Sign out to end it.</p>
<p>We keep order references, the site-specific account identifier and payment status for access, refunds and accounting. Waffo processes payment separately. We do not send Google credentials to Waffo or use them for ads. Files and chart details stay on your device.</p>
<p>If you allow optional analytics on BulkTechStack, we count checkout steps once per order. References stay in the private order ledger, not in daily totals. You can change your choice in Analytics settings on the main site.</p>
<p>Contact <a href="mailto:qq1411919280@gmail.com">purchase support</a> for access or deletion requests. Records required for accounting or disputes may be retained.</p>
<a class="back-link" href="/api/pay/account">Back to account</a>
<footer><a href="${landing}">Return to site</a> <a href="/api/pay/privacy">Privacy</a></footer></article></main>`:`<div class="stage">
<main class="rail">
  <div class="rail-core">
    <p class="kicker">${kicker}</p>
    <h1 id="heading">${title}</h1>
    <p class="sku-line">${sku?sku.replaceAll('_',' ')+' · $'+(prices[sku]/100).toFixed(2)+' USD before tax':''}</p>
    <p id="intro">Sign in to buy or restore purchases. Free features are available without an account.</p>
    <p id="msg" role="status">Checking your account…</p>
    <div class="actions">
      <div id="google"></div>
      <button id="pay" hidden>Continue to Waffo</button>
      <button id="out" hidden>Sign out</button>
    </div>
  </div>
  <footer><a href="${landing}">Return to site</a> <a href="/api/pay/privacy">Privacy</a></footer>
</main>
<section class="observatory" aria-hidden="true">${observatoryArt}</section>
</div>
<script nonce="${nonce}">
const sku=${JSON.stringify(sku)}, home=${JSON.stringify(landing)}, el=id=>document.getElementById(id)
const say=text=>el('msg').textContent=text
const FLOW_KEY='bts_funnel_flow_v1', FLOW_TTL=1800000, FLOW_CH='bts-flow-lock-v1'
const FLOW_KEYS=[FLOW_KEY,'bts_funnel_seen_v1','bts_funnel_source_v1']
let flowRevoked=false, flowDuplicated=false, flowChan=null
const flowTabId=String(Math.random()).slice(2)+Date.now().toString(36)
function canMeasure(){
  try{
    return location.origin==='https://bulktechstack.com' &&
      localStorage.getItem('analytics-choice-v3')==='yes' &&
      window.__shipsiteAnalyticsConsent!==false && window.__SHIPSITE_ANALYTICS_CONSENT__!==false &&
      window.__btsAnalyticsChoice!==false &&
      !navigator.globalPrivacyControl && !navigator.webdriver && !window.__shipsiteProbe &&
      !/HeadlessChrome|Playwright|Puppeteer/i.test(navigator.userAgent||'') &&
      ![navigator.doNotTrack,navigator.msDoNotTrack,window.doNotTrack].some(v=>/^(1|yes)$/i.test(v))
  }catch{return false}
}
function clearFlow(){
  try{
    if(typeof sessionStorage?.removeItem==='function')FLOW_KEYS.forEach(k=>sessionStorage.removeItem(k))
  }catch{}
}
function readCsvFlow(){
  if(sku!=='csv'||flowRevoked||flowDuplicated||!canMeasure())return null
  try{
    if(typeof sessionStorage?.getItem!=='function')return null
    const raw=sessionStorage.getItem(FLOW_KEY)
    if(!raw)return null
    const rec=JSON.parse(raw), now=Date.now()
    if(!rec||rec.v!==1||typeof rec.id!=='string'||!/^fl_[a-f0-9]{16}$/.test(rec.id)||
       typeof rec.createdAt!=='number'||typeof rec.expiresAt!=='number'||
       !Number.isFinite(rec.createdAt)||!Number.isFinite(rec.expiresAt)||
       rec.expiresAt-rec.createdAt!==FLOW_TTL||now<rec.createdAt||now>rec.expiresAt||
       typeof rec.csvClickAt!=='number'||!Number.isFinite(rec.csvClickAt)||
       rec.csvClickAt<rec.createdAt||rec.csvClickAt>rec.expiresAt||rec.csvClickAt>now||
       rec.offerId!=='csv'||rec.surface!=='pricing_csv_pack'){
      clearFlow()
      return null
    }
    return rec.id
  }catch{clearFlow();return null}
}
function revokeFlow(){
  flowRevoked=true
  clearFlow()
  try{flowChan?.close();flowChan=null}catch{}
}
function initFlowGuard(){
  try{
    if(!canMeasure()){clearFlow();return}
    const id=readCsvFlow()
    if(id&&typeof BroadcastChannel==='function'){
      flowChan=new BroadcastChannel(FLOW_CH)
      flowChan.onmessage=ev=>{
        const m=ev&&ev.data
        if(!m||m.from===flowTabId||m.id!==id)return
        if(m.type==='probe')flowChan.postMessage({type:'occupied',id,from:flowTabId})
        else if(m.type==='occupied'){flowDuplicated=true;clearFlow()}
      }
      flowChan.postMessage({type:'probe',id,from:flowTabId})
    }
  }catch{}
}
try{
  if(typeof addEventListener==='function'){
    addEventListener('storage',e=>{if(!e||e.key===null||e.key==='analytics-choice-v3'){if(!canMeasure())revokeFlow()}})
    addEventListener('bts:analytics-choice',e=>{if((e&&e.detail===false)||!canMeasure())revokeFlow()})
    addEventListener('shipsite:analytics-consent',e=>{if((e&&e.detail===false)||!canMeasure())revokeFlow()})
    addEventListener('pagehide',()=>{try{flowChan?.close();flowChan=null}catch{}})
  }
}catch{}
initFlowGuard()
async function call(path,data,headers={}){
  const r=await fetch('/api/pay/'+path,{cache:'no-store',headers:{'Content-Type':'application/json',...headers},method:data?'POST':'GET',body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(25000)})
  if(!r.ok)throw Error('request failed')
  return r.json()
}
async function start(){
  const p=await call('plan')
  if(!p.account){
    el('heading').textContent=sku?'Sign in to continue':'Sign in with Google'
    try{
      if(sku==='csv'&&typeof document.querySelectorAll==='function'){
        let sentCancel=false
        for(const link of document.querySelectorAll('a[href]')){
          if(link.getAttribute('href')===home){
            link.addEventListener('click',()=>{
              if(sentCancel||!canMeasure())return
              sentCancel=true
              const props={surface:'pricing_csv_pack',moment:'page',offer_id:'csv',variant:'bts_pack_units_v1',reason:'sign_in_cancelled'}
              const fid=readCsvFlow()
              if(fid)props.flow_id=fid
              const payload=JSON.stringify({name:'auth_required',path:'/pricing/',props,sid:''})
              try{void fetch('/api/_site/events',{method:'POST',mode:'same-origin',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',keepalive:true,headers:{'Content-Type':'application/json'},body:payload}).catch(()=>{})}catch{}
            })
          }
        }
      }
    }catch{}
    say('Loading Google sign-in…')
    const script=document.createElement('script')
    script.src='https://accounts.google.com/gsi/client'
    script.onerror=()=>say('Google could not load. Check your connection and reload.')
    script.onload=()=>{
      google.accounts.id.initialize({client_id:'${client}',nonce:'${challengeHash}',auto_select:false,callback:async ({credential})=>{
        try{await call('login',{credential});if(!(await call('plan')).account)throw Error();location.reload()}
        catch{say('Sign-in failed. Allow cookies and reload to try again.')}
      }})
      google.accounts.id.renderButton(el('google'),{theme:'outline',size:'large',text:'continue_with'})
      say('')
    }
    document.head.append(script)
    return
  }
  el('google').hidden=true
  el('intro').hidden=true
  el('out').hidden=false
  el('out').onclick=async()=>{try{await call('logout',{});location.replace('/api/pay/account')}catch{say('Could not sign out. Please retry.')}}
  const owned=sku!=='csv'&&(p.access||p.grants).includes(sku)
  say('Signed in as '+p.account.label+'. '+(p.credits?'Batches left: '+p.credits:p.grants.length?'Active: '+p.grants.join(', '):'No active purchases.')+(owned?' You already have access. Return to the site.':''))
  if(!sku||owned||!p.products.includes(sku))return
  el('pay').hidden=false
  el('pay').onclick=async()=>{
    el('pay').disabled=true
    try{
      sessionStorage.removeItem('checkout.ref.v1')
      const headers={}
      try {
        if(canMeasure()){
          headers['X-Shipsite-Analytics-Consent']='1'
          const fid=readCsvFlow()
          if(fid)headers['X-Shipsite-Flow-Id']=fid
        } else {
          clearFlow()
        }
      } catch {}
      const {redirect,ref}=await call('checkout',{sku,confirmation:p.account.confirmation},headers)
      const target=new URL(redirect)
      if(target.protocol !== 'https:' || target.port || target.username || target.password ||
         !['waffo.ai', 'waffo.com'].some(domain =>
           target.hostname === domain || target.hostname.endsWith('.' + domain)) ||
         !/^[a-f0-9-]{36}$/.test(ref))throw Error()
      if((await call('plan',null,{'X-Checkout-Ref':ref})).receiptStatus!=='pending')throw Error()
      clearFlow()
      sessionStorage.setItem('checkout.ref.v1',ref)
      location.assign(target.href)
    }catch{say('Could not start checkout. Reload to check your account and purchases.')}
  }
}
window.onpageshow=e=>{if(e.persisted)location.reload()}
start().catch(()=>say('Account unavailable. Reload to retry.'))
</script>`}
</body></html>`
}
