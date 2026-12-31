# bulktechstack-cli

Which rows in your domain list have a Google Workspace MX? Which publish a DMARC policy? Turn DNS answers into CSV or JSON with Node.js 22+, no API key and no runtime dependencies.

## Try it from this checkout

```sh
cd packages/cli
printf 'domain,account\nexample.org,42\n' > domains.csv
node cli.mjs domains.csv --format json
node cli.mjs domains.csv > results.csv
npm test
npm pack
npx --offline --yes --package=./bulktechstack-cli-0.1.0.tgz bulktechstack-cli domains.csv
```

After publication the registry form is `npx bulktechstack-cli domains.txt --format json`. This checkout does not publish anything. Use shell redirection to a **different** file from the input. Diagnostic messages go to stderr.

- **TXT:** one bare hostname per line. **CSV:** one column without a header, or a `domain` column (case-insensitive). Commas, double quotes and embedded line breaks in quoted fields are supported. Other columns stay local and are not emitted.
- Use UTF-8. Blank lines are ignored. Names are lowercased, converted to ASCII for IDNs, stripped of one trailing dot and deduplicated in input order. Invalid rows stop the entire run before DNS queries. Supply 1–250 unique names per run.
- Use public names only. URLs, IP literals, single labels and common local suffixes are rejected. No blocklist can identify every private name. `www.example.org` and `example.org` are distinct; include both if you need both. No parent-domain fallback or guessed subdomains.

## Read the result

Illustrative JSON row (fixture, not a live report):

```json
{"domain":"example.org","status":"ok","mx":["0 ."],"ns":["ns.example.org."],"cname":[],"spf":["v=spf1 -all"],"dmarc":["v=DMARC1; p=reject"],"mail":[],"dns":[],"cdn":[],"errors":[]}
```

`mx`, `ns`, `cname`, `spf` and `dmarc` are evidence. `0 .` is a null MX. Only policy TXT records are included. `mail`, `dns` and `cdn` are conservative suffix matches against MX, NS and CNAME respectively. A DNS provider does not imply CDN use. Empty arrays mean no returned match **unless that field failed**. Flattened aliases, inherited policies and providers outside the small match table may be invisible. These are observations, not policy validation, spend estimates or proof of a subscription.

CSV uses the same columns in the order above, CRLF, double-quoted cells and ` | ` between values. Formula-like cells are prefixed with an apostrophe for spreadsheets; use JSON for lossless arrays.

| Exit | Meaning |
| --- | --- |
| 0 | All questions completed. `ok` includes empty answers. `nxdomain` means the host was not found. |
| 1 | Usage, file or input error. No results. |
| 2 | Results written, but at least one host is `partial` or `error`. Inspect `errors` such as `mx:TIMEOUT`, `ns:DNS_2`, `spf:HTTP_429`, `cname:NETWORK` or `dmarc:INVALID_RESPONSE`. |

## Network boundary

The CLI processes one name at a time. It sends five HTTPS GET requests to `https://dns.google/resolve`: MX, NS, CNAME and TXT for the name, plus TXT for `_dmarc.<name>`. Each has a six-second timeout and no retries. Google sees the query names, types and connection metadata including your IP; see [Google Public DNS privacy](https://developers.google.com/speed/public-dns/privacy). No request goes to the input sites or BulkTechStack. No analytics, account, secrets or local database. Use only domains you are authorized to process.

Need to keep account IDs alongside the evidence without writing a join? [Open BulkTechStack CSV Studio](https://bulktechstack.com/) for 10 free domains per batch. The **$29 CSV Pack** covers five batches of up to 250 unique domains each, with no monthly fee. The CLI works independently.

MIT applies to this package only. See [LICENSE](LICENSE).
