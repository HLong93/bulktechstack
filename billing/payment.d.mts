export declare function payment(
  request: Request,
  env: unknown,
  onSession?: (ref: string, issued303: boolean) => void,
  sendFetch?: typeof fetch,
): Promise<Response>;
