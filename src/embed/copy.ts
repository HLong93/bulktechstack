const button = document.querySelector<HTMLButtonElement>('#copy')!;
const code = document.querySelector('textarea')!;
const feedback = document.querySelector('#feedback')!;
button.addEventListener('click', async () => {
  // The sandboxed widget denies the async Clipboard API. Never ask it for permission.
  if (!document.getElementById('dns-widget') && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(code.value);
      feedback.textContent = 'Copied.';
      return;
    } catch { /* Manual selection also works in an insecure context. */ }
  }
  code.focus();
  code.select();
  feedback.textContent = 'Select and copy the HTML above.';
  try {
    if (document.execCommand('copy')) feedback.textContent = 'Copied.';
  } catch { /* Leave the code selected for keyboard copy. */ }
});
