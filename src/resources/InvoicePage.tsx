import { LockKeyhole, Printer } from 'lucide-react';

export function InvoicePage() {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: 'Reimbursement attachment',
    description:
      'Copy the details from your receipt. Print this summary or save it as a PDF and submit both documents to finance.',
    url: 'https://bulktechstack.com/invoice/',
    inLanguage: 'en',
  };
  return <>
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replaceAll('<', '\\u003c') }}
    />
    <section className="bts-page-head expense-intro">
      <div className="bts-container-wide resource-mast">
        <div>
          <h1 className="bts-page-title">Reimbursement attachment</h1>
          <p className="bts-page-lead">Copy the details from your receipt. Print this summary or save it as a PDF and submit both documents to finance.</p>
        </div>
        <span className="bts-badge bts-badge-signal bts-mono">
          <LockKeyhole size={13} aria-hidden="true" />
          Local tab only · A4 print
        </span>
      </div>
    </section>
    <div className="bts-container-wide resource-body">
      <div className="resource-split expense-layout">
        <form id="expense-form" className="expense-console" autoComplete="off" spellCheck={false} translate="no">
          <div className="expense-console-bar">
            <p className="expense-local"><LockKeyhole size={15} aria-hidden="true" /><span>Your entries stay in this tab. Nothing is uploaded or saved by BulkTechStack.</span></p>
          </div>
          <div className="expense-console-fields">
            <noscript>Enable JavaScript to preview and print this attachment locally.</noscript>
            <label>Company name<input id="company" className="bts-input" required maxLength={100} pattern=".*\S.*" /></label>
            <label><span>VAT / EIN <span className="expense-opt">(optional)</span></span><input id="tax" className="bts-input" maxLength={40} spellCheck={false} /></label>
            <label>Original receipt number<input id="receipt" className="bts-input" required maxLength={60} pattern=".*\S.*" spellCheck={false} /></label>
            <label>Purchased plan<input id="plan" className="bts-input" defaultValue="CSV Pack" maxLength={60} required pattern=".*\S.*" /></label>
            <div className="expense-pair">
              <label>Purchase date<input id="purchase" className="bts-input" type="date" min="0001-01-01" required /></label>
              <label><span>USD total <span className="expense-opt">(optional)</span></span><input id="total" className="bts-input" inputMode="decimal" placeholder="29.00" maxLength={10} /></label>
            </div>
            <div className="resource-actions">
              <button className="bts-btn bts-btn-primary" id="expense-print" type="submit" disabled><Printer size={15} aria-hidden="true" />Print / Save PDF</button>
              <button className="bts-btn bts-btn-secondary" type="reset">Clear entries</button>
            </div>
          </div>
          <div className="expense-console-foot">
            <a href="/help/#receipt">Need the original receipt or a formal invoice?</a>
          </div>
        </form>
        <div className="expense-stage">
          <div className="expense-stage-bar">
            <span className="bts-mono">Live A4 print preview</span>
            <span className="bts-mono bts-subtle">Not a tax invoice</span>
          </div>
          <div className="expense-stage-canvas">
            <article className="expense-sheet" aria-label="Reimbursement attachment preview" translate="no">
              <div className="expense-mast"><strong>BulkTechStack</strong><span className="bts-mono">bulktechstack.com</span></div>
              <h2>Expense summary</h2>
              <p>Prepared by the purchaser for internal reimbursement</p>
              <dl>
                <div><dt>Company</dt><dd id="out-company">—</dd></div>
                <div id="tax-row" hidden><dt>VAT / EIN</dt><dd id="out-tax" /></div>
                <div><dt>Receipt no.</dt><dd id="out-receipt" className="bts-mono">—</dd></div>
                <div><dt>Purchase date</dt><dd id="out-purchase">—</dd></div>
                <div><dt>Plan</dt><dd id="out-plan">CSV Pack</dd></div>
                <div className="expense-total" id="total-row" hidden><dt>Receipt total</dt><dd id="out-total">—</dd></div>
              </dl>
              <p className="expense-legal"><strong>Submit this attachment with the original payment receipt.</strong> This self-prepared summary is not a tax invoice, a merchant-issued receipt or proof of payment.</p>
              <p id="expense-draft">Draft — complete all required fields before printing.</p>
            </article>
          </div>
        </div>
      </div>
    </div>
  </>;
}
