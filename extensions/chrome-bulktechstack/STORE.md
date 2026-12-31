# Chrome Web Store submission draft

- **Name:** BulkTechStack DNS Inspector
- **Category:** Developer Tools
- **Language:** English
- **Short description:** Check MX, SPF, DMARC, nameservers and CDN clues for the current hostname using Google Public DNS. See the records behind each match.

## Detailed description

Who handles mail for this hostname? Does it publish an SPF or DMARC policy? Open BulkTechStack DNS Inspector on a website, review the hostname and choose Check DNS. The popup shows the answers behind each match without reading the page.

- Read MX priorities and hosts alongside likely mail providers.
- Inspect SPF and DMARC policy text without unrelated TXT records.
- See authoritative nameservers and possible DNS providers.
- Check CNAME targets for CDN clues. A nameserver alone is not treated as CDN evidence.
- Distinguish a missing record from a timeout or failed lookup, then retry from the popup.

The check covers the exact hostname shown. A subdomain may have different records from the root domain. Provider labels are clues, not proof of a subscription or an assessment of email security.

Checks use Google Public DNS over HTTPS only after you choose to run them. Google receives the DNS query names and connection metadata. No account is needed. No page content, URL paths or browsing history are collected. Avoid confidential hostnames.

Have a list? The optional BulkTechStack link opens a separate website for CSV checks: 10 domains per free batch or up to 250 with CSV Pack. The extension never transfers the current hostname to that site.

## Developer dashboard notes

- **Single purpose:** Display public DNS records and related provider clues for the hostname the user has chosen to inspect in the active tab.
- **activeTab:** Read the current URL on invocation to extract the hostname locally. No script injection, content scripts, history access or background monitoring.
- **`https://dns.google/*`**: Send the displayed name and `_dmarc` name to Google Public DNS for user-requested DNS resolution only. No other host access.
- **Remote code:** None. All JavaScript and icons are in the ZIP. Resolver JSON is data, never executable code.
- **Privacy disclosures:** Disclose website hostname (web history / visited-site domain) sent to Google for the core function, plus ordinary network metadata visible to Google. No sale, advertising, profiling or unrelated transfer. Review the live dashboard categories before submitting. Do not claim that no data leaves the device.
- **Support:** hello@bulktechstack.com · **Website:** https://bulktechstack.com/
- **Reviewer instructions:** No sign-in. Open https://example.org/, open the popup and select Check DNS. Compare the displayed records against Google Public DNS; try a Chrome settings tab for the unavailable state.
- **Before submission:** Supply a publicly accessible URL for the approved [privacy notice](PRIVACY.md), capture current Chrome screenshots of ready and results states, verify dashboard disclosures and upload the 128 px icon. This draft is not a publication or a store approval.
