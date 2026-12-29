export const FREE_ROWS = 10;
export const PACK_ROWS = 250;

// No chart, domain, CSV or customer data goes to the balance endpoint.
export function shouldSettle(requested: number, completed: number, usable: number, aborted: boolean) {
  return !aborted && requested > FREE_ROWS && requested <= PACK_ROWS &&
    completed === requested && usable > FREE_ROWS && usable <= completed;
}

export async function settleCredit(action: string, send = fetch): Promise<'settled' | 'empty' | 'retry'> {
  // If the first response is lost the same action must be used, even on a manual retry.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await send('/api/pay/use', {
        method:'POST', keepalive:true, headers:{'Content-Type':'application/json'}, body:JSON.stringify({action}),
        signal:AbortSignal.timeout(9000),
      });
      if (res.status === 409) return 'empty';
      if (res.ok && (await res.json()).used === true) return 'settled';
      if (res.status < 500) break;
    } catch { /* Retry the identical action once. */ }
  }
  return 'retry';
}
