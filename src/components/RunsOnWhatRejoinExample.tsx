import type { MouseEvent } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { FREE_ROWS, PACK_ROWS } from '../credits';

export interface RunsOnWhatRejoinExampleProps {
  onNavigate?: (path: string) => void;
}

export interface RejoinExampleRow {
  readonly rowNumber: number;
  readonly accountId: string;
  readonly domain: string;
  readonly groupNumber: number;
  readonly mapping: string;
  readonly groupNote: string;
  readonly exportSummary: string;
  readonly isSharedRepeat: boolean;
}

export const RUNSONWHAT_REJOIN_EXAMPLE = {
  illustrativeLabel: 'Illustrative example — no lookup run',
  flowSummary: '3 account rows → 2 unique domains → 3 export rows',
  inputSummary: 'A01/example.com, A02/example.org, A03/example.com',
  mappingSummary: 'A01→1, A02→2, A03→1',
  rows: [
    {
      rowNumber: 1,
      accountId: 'A01',
      domain: 'example.com',
      groupNumber: 1,
      mapping: 'A01→1',
      groupNote: 'Domain group 1 · example.com',
      exportSummary: 'Row 1 · A01 · example.com · Group 1 attached',
      isSharedRepeat: false,
    },
    {
      rowNumber: 2,
      accountId: 'A02',
      domain: 'example.org',
      groupNumber: 2,
      mapping: 'A02→2',
      groupNote: 'Domain group 2 · example.org',
      exportSummary: 'Row 2 · A02 · example.org · Group 2 attached',
      isSharedRepeat: false,
    },
    {
      rowNumber: 3,
      accountId: 'A03',
      domain: 'example.com',
      groupNumber: 1,
      mapping: 'A03→1',
      groupNote: 'Reuses domain group 1 · same domain as A01',
      exportSummary: 'Row 3 · A03 · example.com · Group 1 attached (row kept)',
      isSharedRepeat: true,
    },
  ] as readonly RejoinExampleRow[],
} as const;

/**
 * Declarative 3-row / 2-unique-domain CRM CSV rejoin walkthrough scoped strictly
 * to /vs-runsonwhat/ (shared between build-time StaticPage HTML and CompareArenaPage).
 * Performs zero lookups, passes no sample rows to Studio, and never modifies user lists.
 */
export function RunsOnWhatRejoinExample({ onNavigate }: RunsOnWhatRejoinExampleProps) {
  function followStudio(event: MouseEvent<HTMLAnchorElement>) {
    if (
      !onNavigate ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    onNavigate('/csv-tech-stack-checker/');
  }

  return (
    <section
      className="bts-section cmp-rejoin-section"
      aria-labelledby="cmp-rejoin-heading"
      data-rejoin-example="runsonwhat"
    >
      <div className="bts-container-wide">
        <div className="cmp-rejoin-head">
          <div className="cmp-rejoin-head-copy">
            <h2 id="cmp-rejoin-heading" className="bts-display cmp-rejoin-title">
              How shared-domain rows stay intact in your CSV export
            </h2>
            <p className="cmp-rejoin-lead">
              When two CRM accounts share a domain, BulkTechStack resolves each unique domain once
              and rejoins the result onto every original row in order—keeping every Account ID.
            </p>
          </div>
        </div>

        <div className="cmp-rejoin-plate">
          <div className="cmp-rejoin-bar">
            <span className="bts-badge bts-badge-signal bts-mono cmp-rejoin-label">
              {RUNSONWHAT_REJOIN_EXAMPLE.illustrativeLabel}
            </span>
            <strong className="bts-mono cmp-rejoin-formula">
              {RUNSONWHAT_REJOIN_EXAMPLE.flowSummary}
            </strong>
          </div>

          <dl className="cmp-rejoin-metrics" aria-label="Row and unique-domain count summary">
            <div>
              <dt>Input CSV</dt>
              <dd className="bts-mono">3 account rows</dd>
              <dd className="cmp-rejoin-metric-sub bts-mono">
                {RUNSONWHAT_REJOIN_EXAMPLE.inputSummary}
              </dd>
            </div>
            <div>
              <dt>Deduplicated lookup groups</dt>
              <dd className="bts-mono">2 unique domains</dd>
              <dd className="cmp-rejoin-metric-sub bts-mono">1: example.com · 2: example.org</dd>
            </div>
            <div>
              <dt>Exported CSV</dt>
              <dd className="bts-mono">3 export rows</dd>
              <dd className="cmp-rejoin-metric-sub bts-mono">
                {RUNSONWHAT_REJOIN_EXAMPLE.mappingSummary} · original order &amp; IDs preserved
              </dd>
            </div>
          </dl>

          <div className="cmp-rejoin-table-wrap">
            <table
              className="cmp-rejoin-table"
              aria-label="Illustrative three-row, two-domain CRM CSV rejoin example"
            >
              <thead>
                <tr>
                  <th scope="col">Row</th>
                  <th scope="col">Input (Account ID / Domain)</th>
                  <th scope="col">Domain group</th>
                  <th scope="col">Export row (original order)</th>
                </tr>
              </thead>
              <tbody>
                {RUNSONWHAT_REJOIN_EXAMPLE.rows.map((row) => (
                  <tr key={row.accountId} className={row.isSharedRepeat ? 'is-shared-repeat' : undefined}>
                    <th scope="row" className="bts-mono">
                      <span className="cmp-rejoin-mobile-label" aria-hidden="true">
                        Row
                      </span>
                      <span>#{row.rowNumber}</span>
                    </th>
                    <td className="bts-mono">
                      <span className="cmp-rejoin-mobile-label" aria-hidden="true">
                        Input
                      </span>
                      <span className="cmp-rejoin-input-cell">
                        <strong className="cmp-rejoin-id">{row.accountId}</strong>
                        <span className="cmp-rejoin-sep" aria-hidden="true">/</span>
                        <span className="cmp-rejoin-domain">{row.domain}</span>
                      </span>
                    </td>
                    <td>
                      <span className="cmp-rejoin-mobile-label" aria-hidden="true">
                        Domain group
                      </span>
                      <div className="cmp-rejoin-group-cell">
                        <span
                          className={`cmp-rejoin-group-pill bts-mono ${row.groupNumber === 1 ? 'is-group-1' : 'is-group-2'}`}
                        >
                          {row.mapping}
                        </span>
                        <span className="cmp-rejoin-group-note">{row.groupNote}</span>
                      </div>
                    </td>
                    <td>
                      <span className="cmp-rejoin-mobile-label" aria-hidden="true">
                        Export row
                      </span>
                      <span className="cmp-rejoin-export-cell bts-mono">{row.exportSummary}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="cmp-rejoin-notes">
            <div className="cmp-rejoin-note-cell">
              <h3>Group numbers, not lookup counts</h3>
              <p>
                Numbers <span className="bts-mono">1</span> and <span className="bts-mono">2</span>{' '}
                label unique-domain groups (<span className="bts-mono">A01→1</span>,{' '}
                <span className="bts-mono">A02→2</span>, <span className="bts-mono">A03→1</span>
                )—not DNS packet counts or live detected vendors. No lookup ran for this example.
              </p>
            </div>
            <div className="cmp-rejoin-note-cell">
              <h3>Quota counts unique domains, not rows</h3>
              <p>
                Batch allowances count unique domains rather than total CSV rows (here, 3 rows count
                as 2 unique domains). Free batches cover up to{' '}
                <span className="bts-mono">{FREE_ROWS}</span> unique domains per batch; the CSV Pack
                is <span className="bts-mono">$29</span> one-time for{' '}
                <span className="bts-mono">5</span> batches of up to{' '}
                <span className="bts-mono">{PACK_ROWS}</span> unique domains each, with no
                subscription.
              </p>
            </div>
            <div className="cmp-rejoin-note-cell">
              <h3>DNS signals are not purchase proof</h3>
              <p>
                Public DNS records are technical signals to verify alongside your CRM records—never
                proof of an active contract, seat count, or purchase.
              </p>
            </div>
          </div>

          <div className="cmp-rejoin-foot">
            <div className="cmp-rejoin-audience">
              <p>
                <strong>Already have an authorized CRM list?</strong> Read and test without signing
                in. Opening CSV Studio does not run a lookup, send this example, or overwrite a list
                you already loaded.
              </p>
              <p className="cmp-rejoin-nolist">
                <strong>No account list yet?</strong> This example does not generate a prospect
                database or discover companies by tool.
              </p>
            </div>
            <div className="cmp-rejoin-actions">
              <a
                href="/csv-tech-stack-checker/"
                onClick={followStudio}
                className="bts-btn bts-btn-primary cmp-rejoin-cta"
              >
                <FileSpreadsheet size={15} aria-hidden="true" />
                <span>Open CSV Studio</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
