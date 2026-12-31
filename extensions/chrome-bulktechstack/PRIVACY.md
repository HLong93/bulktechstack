# BulkTechStack DNS Inspector privacy notice

Version 0.1.0 · December 31, 2026

**When you open the popup**, Chrome gives the extension temporary access to the active tab URL. The popup extracts and displays its hostname locally. It does not read page content, cookies, form values or browsing history. Opening the popup does not start a lookup.

**When you choose Check DNS or Check again**, the extension sends the displayed hostname and its `_dmarc` query name, with the requested DNS record types, over HTTPS to Google Public DNS (`dns.google`). Google receives connection metadata, including your IP address. The extension omits credentials and referrers and does not send the page path, port, query string or fragment. Hostnames can themselves contain sensitive information. Do not check confidential or internal names. See [Google Public DNS privacy practices](https://developers.google.com/speed/public-dns/privacy) for Google's handling and retention of resolver data.

The popup uses the replies only to show public DNS records and possible provider matches. Results stay in popup memory and are discarded when it closes. The extension has no persistent history, account, advertising, analytics or data sales. BulkTechStack does not receive your DNS questions from the extension.

**The optional bulk scan link** opens `https://bulktechstack.com/` without passing the checked hostname or results. That website has its own privacy policy. You choose separately whether to provide a list there.

To stop using the extension, remove it in Chrome's extension settings. There is no extension database to clear. For questions, contact [hello@bulktechstack.com](mailto:hello@bulktechstack.com).
