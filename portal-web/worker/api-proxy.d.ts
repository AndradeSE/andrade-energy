export function proxyApi(request: Request, env?: { ANDRADE_API_ORIGIN?: string; ROUTING_KV?: { get(key: string, type: "json"): Promise<unknown>; put(key: string, value: string): Promise<void> } }, upstreamFetch?: typeof fetch): Promise<Response>;
export function resolveRoutedOrigin(body: unknown): string | null;
export function resetRouting(): void;
