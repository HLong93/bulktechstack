import { check } from './check';

const form = document.querySelector('form')!;
const input = form.querySelector('textarea')!;
const output = form.querySelector('output')!;
input.oninput = () => { output.value = ''; };
form.onsubmit = event => {
  event.preventDefault();
  output.value = check(form.dataset.vendor!, input.value);
};
form.querySelector<HTMLButtonElement>('[data-example]')!.onclick = () => {
  input.value = document.querySelector('pre')!.textContent!;
  form.requestSubmit();
};
