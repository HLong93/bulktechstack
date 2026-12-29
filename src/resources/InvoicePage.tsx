import { LockKeyhole, Printer } from 'lucide-react';

export function InvoicePage() {
  return <>
    <div className="expense-intro">
      <h1 className="bts-page-title">Reimbursement attachment</h1>
      <p className="bts-page-lead">Copy the details from your receipt. Print this summary or save it as a PDF and submit both documents to finance.</p>
    </div>
    <div className="resource-split expense-layout">
      <form id="expense-form" autoComplete="off" spellCheck={false} translate="no">
        <p className="expense-local"><LockKeyhole size={16} aria-hidden="true" />Your entries stay in this tab. Nothing is uploaded or saved by BulkTechStack.</p>
        <noscript>Enable JavaScript to preview and print this attachment locally.</noscript>
        <label>Company name<input id="company" className="bts-input" required maxLength={100} pattern=".*\S.*" /></label>
        <label>VAT / EIN (optional)<input id="tax" className="bts-input" maxLength={40} spellCheck={false} /></label>
        <label>Original receipt number<input id="receipt" className="bts-input" required maxLength={60} pattern=".*\S.*" spellCheck={false} /></label>
        <label>Purchased plan<input id="plan" className="bts-input" defaultValue="CSV Pack" maxLength={60} required pattern=".*\S.*" /></label>
        <div className="expense-pair">
          <label>Purchase date<input id="purchase" className="bts-input" type="date" min="0001-01-01" required /></label>
          <label>USD total (optional)<input id="total" className="bts-input" inputMode="decimal" placeholder="29.00" maxLength={10} /></label>
        </div>
        <div className="resource-actions">
          <button className="bts-btn bts-btn-primary" id="expense-print" type="submit" disabled><Printer size={16} aria-hidden="true" />Print / Save PDF</button>
          <button className="bts-btn" type="reset">Clear entries</button>
        </div>
        <a href="/help/#receipt">Need the original receipt or a formal invoice?</a>
      </form>
      <article className="expense-sheet" aria-label="Reimbursement attachment preview" translate="no">
        <div className="expense-mast"><strong>BulkTechStack</strong><span>bulktechstack.com</span></div>
        <h2>Expense summary</h2>
        <p>Prepared by the purchaser for internal reimbursement</p>
        <dl>
          <div><dt>Company</dt><dd id="out-company">—</dd></div>
          <div id="tax-row" hidden><dt>VAT / EIN</dt><dd id="out-tax" /></div>
          <div><dt>Receipt no.</dt><dd id="out-receipt">—</dd></div>
          <div><dt>Purchase date</dt><dd id="out-purchase">—</dd></div>
          <div><dt>Plan</dt><dd id="out-plan">CSV Pack</dd></div>
          <div className="expense-total" id="total-row" hidden><dt>Receipt total</dt><dd id="out-total">—</dd></div>
        </dl>
        <p><strong>Submit this attachment with the original payment receipt.</strong> This self-prepared summary is not a tax invoice, a merchant-issued receipt or proof of payment.</p>
        <p id="expense-draft">Draft — complete all required fields before printing.</p>
      </article>
    </div>
  </>;
}
