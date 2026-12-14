export function proxyApi(request: Request, env?: { ANDRADE_API_ORIGIN?: string }, upstreamFetch?: typeof fetch): Promise<Response>;
export function resolveRoutedOrigin(body: unknown): string | null;
export function resetRouting(): void;
