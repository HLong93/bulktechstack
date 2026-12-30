import './theme';
import { formatPurchaseDate, formatReceiptTotal } from './expenseFormat';

// No named controls, submission endpoint, persistence or analytics on this document.
const form = document.querySelector<HTMLFormElement>('#expense-form')!;
const purchase = form.querySelector<HTMLInputElement>('#purchase')!;
const total = form.querySelector<HTMLInputElement>('#total')!;
const now = new Date();
purchase.max = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');

function preview() {
  const amount = formatReceiptTotal(total.value);
  total.setCustomValidity(total.value && !amount ? 'Enter a positive USD total, for example 29.00.' : '');
  const date = formatPurchaseDate(purchase.value);
  purchase.setCustomValidity(purchase.value && !date ? 'Enter the date shown on the receipt.' : '');
  for (const input of form.querySelectorAll('input')) {
    const value = input === total ? amount : input === purchase ? date : input.value.trim();
    document.getElementById(`out-${input.id}`)!.textContent = value || '—';
    if (input.id === 'tax' || input === total) document.getElementById(`${input.id}-row`)!.hidden = !value;
  }
  document.getElementById('expense-draft')!.hidden = form.matches(':valid');
}

form.addEventListener('input', preview);
// Native reset applies the default values after dispatching the reset event.
form.addEventListener('reset', () => window.setTimeout(preview, 0));
form.addEventListener('submit', event => {
  event.preventDefault();
  preview();
  if (form.reportValidity()) window.print();
});
window.addEventListener('beforeprint', preview);
window.addEventListener('pagehide', () => {
  form.reset();
  preview();
});
window.addEventListener('pageshow', preview);
form.querySelector<HTMLButtonElement>('#expense-print')!.disabled = false;
preview();
