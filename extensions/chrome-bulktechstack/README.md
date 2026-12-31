# BulkTechStack DNS Inspector · Chrome MV3

A single-purpose popup for the exact hostname in the active tab. The extension has no backend, background process, storage, authentication, analytics or remote code. It copies the same resolver tested by the CLI, including its MIT notice. No site build step or deployment is required.

## Build and test

From the repository root, with Python 3.9+ (`python3` on some systems) and Node 22:

```sh
python extensions/chrome-bulktechstack/build.py
python -m zipfile -t extensions/chrome-bulktechstack/bulktechstack.zip
# The popup DOM tests use the site's existing jsdom dev dependency.
# On a clean checkout install it with the repository's CI command:
npx --yes npm@11.14.1 ci
node --test extensions/chrome-bulktechstack/checks.mjs
npm --prefix packages/cli test
```

`build.py` uses only the standard library. It writes `dist/` for Chrome and `bulktechstack.zip` for review, with `manifest.json` at the archive root. Rebuild after changing source, including `packages/cli/dns.mjs`. Run `python extensions/chrome-bulktechstack/icons.py` only to regenerate the committed PNGs. Do not load the source directory itself.

## Manual QA

1. In `chrome://extensions`, enable Developer mode and choose **Load unpacked** → `extensions/chrome-bulktechstack/dist/`. Verify only temporary active-tab access and the Google resolver origin.
2. Open `https://example.org/?private=value`. Open the popup and inspect its Network panel. Verify the displayed name is `example.org` and there is no DNS request before **Check DNS**.
3. Click once. Expect five requests to `dns.google/resolve` for MX, NS, CNAME, TXT and `_dmarc` TXT, without page paths, query values or cookies. Compare the returned records with the evidence table. Actual DNS changes over time.
4. Test a restricted Chrome page and localhost (disabled), offline/retry, long TXT wrapping, keyboard focus and an absent CNAME. A resolver failure must not read as a missing record. The bottom link must open exactly `https://bulktechstack.com/` in a new tab.
5. Remove the unpacked extension to roll back. No migration, account revocation or configuration change is needed.

[Store draft](STORE.md) · [Privacy disclosure](PRIVACY.md) · [Shared record and error contract](../../packages/cli/README.md)
