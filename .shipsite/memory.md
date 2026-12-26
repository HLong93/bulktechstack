# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
- 2026-12-25 · Do not fetch submitted websites or follow resolver redirects to them in either checker. — why: The owner requires fixed DNS endpoints only; arbitrary HTML requests caused CORS and backend failures. (from run_96e1c8ec-202)

## Product decisions
- 2026-12-25 · Option A: No target website HTML requests from browser or server in the MVP. Free and paid checks and watches use only fixed DNS-over-HTTPS resolvers dns.google and cloudflare-dns.com. — why: Avoid browser CORS failures and incompatible arbitrary-host backend requests. (from dijiang:turn_bca80d7cb4744022a621)
- 2026-12-25 · 同域名只查一次，导出仍按原行号逐条还原不同客户标识。 — why: 名单导回销售系统时必须能核对每条记录，不能以域名去重交表。 (from run_420f9103-9aa-design)

## Open issues
- 2026-12-26 · QA keeps finding: real-use-run:bulk: the tool showed its error state 0.1 s after the start with nist-csf-2.pdf (1.5 MB) ("Add at least one public domain."), in Chromium — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_b2287f5e-669-infra-qa)
- 2026-12-25 · QA keeps finding: real-use-blocked:bulk: 合法输入下主按钮被置灰、拦死: the main button "Check my domains" stayed greyed out 120.1 s after nist-csf-2.pdf (1.5 MB) was loaded, with nothing working; the page said "Unsupported file. Choos — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_5a75eb62-e48-infra-qa)

## Lessons
_(none yet)_
