import { khmerApiMessage } from '../i18n/lang';
import { HUMAN_PASS_HEADER, humanPass } from '../humanPass';
import { ApiError, NETWORK_MESSAGE, OFFLINE_MESSAGE } from './errors';

export interface ClientConfig {
  baseUrl: string;
  getToken: (forceRefresh?: boolean) => Promise<string | null>;
  onUnauthorized: () => void;
  lang: () => 'en' | 'km';
}

type QueryValue = string | number | boolean | string[] | undefined | null;

export interface FetchOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  query?: Record<string, QueryValue>;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  withLang?: boolean;
  /** A raw text body (e.g. CSV); set the content-type in `headers`. */
  text?: string;
  /** A raw file body (e.g. a photo); sent with the file's own type unless `headers` say otherwise. */
  blob?: Blob;
  /** Read the response as text instead of JSON. */
  as?: 'json' | 'text';
}

let config: ClientConfig = {
  baseUrl: '',
  getToken: async () => null,
  onUnauthorized: () => {},
  lang: () => 'en',
};

export function configureApi(cfg: Partial<ClientConfig>): void {
  config = { ...config, ...cfg };
}

export function buildUrl(path: string, query?: Record<string, QueryValue>, lang?: 'en' | 'km'): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else params.append(key, String(value));
  }
  if (lang) params.set('lang', lang);
  const qs = params.toString();
  return `${config.baseUrl}${path}${qs ? `?${qs}` : ''}`;
}

async function send(url: string, opts: FetchOptions, token: string | null): Promise<Response> {
  if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const headers: Record<string, string> = { accept: 'application/json', ...opts.headers };
  if (opts.body !== undefined && !headers['content-type']) headers['content-type'] = 'application/json';
  if (opts.blob !== undefined && !headers['content-type']) headers['content-type'] = opts.blob.type || 'application/octet-stream';
  if (token) headers.authorization = `Bearer ${token}`;
  // Only signed-in requests can create an account, so only they need the pass.
  const pass = token ? humanPass() : null;
  if (pass) headers[HUMAN_PASS_HEADER] = pass;
  try {
    return await fetch(url, {
      method: opts.method ?? 'GET',
      credentials: 'include',
      headers,
      body: opts.blob !== undefined ? opts.blob : opts.text !== undefined ? opts.text : opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new ApiError('offline', 0, OFFLINE_MESSAGE);
  }
}

function retryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  if (/^\d+$/.test(value)) return Number(value) * 1000;
  const time = Date.parse(value);
  return Number.isFinite(time) ? Math.max(0, time - Date.now()) : undefined;
}

async function toError(res: Response): Promise<ApiError> {
  const wait = retryAfter(res.headers.get('Retry-After'));
  try {
    const json = (await res.json()) as { error?: { code?: string; message?: string; details?: unknown } };
    if (json?.error?.code) {
      return new ApiError(json.error.code, res.status, json.error.message ?? NETWORK_MESSAGE, json.error.details, wait);
    }
  } catch {
    // not JSON
  }
  return new ApiError('network', res.status, NETWORK_MESSAGE, undefined, wait);
}

export async function apiFetch<T>(path: string, opts: FetchOptions = {}): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (opts.signal?.aborted) cancel();
  else opts.signal?.addEventListener('abort', cancel, { once: true });
  // Allow cold starts and large uploads, but bound the full request including response reads.
  const timeoutMs = opts.timeoutMs ?? (opts.blob || opts.text || opts.as === 'text' ? 120_000 : 60_000);
  const timer = setTimeout(cancel, timeoutMs);
  try {
    const cancelled = new Promise<never>((_, reject) => {
      const stop = () => reject(new DOMException('Aborted', 'AbortError'));
      if (controller.signal.aborted) stop();
      else controller.signal.addEventListener('abort', stop, { once: true });
    });
    return await Promise.race([request<T>(path, { ...opts, signal: controller.signal }), cancelled]);
  } catch (error) {
    if (opts.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const failure = controller.signal.aborted ? new ApiError('timeout', 0, NETWORK_MESSAGE) : error;
    if (failure instanceof ApiError && config.lang() === 'km' && !path.startsWith('/v1/admin/')) {
      failure.message = khmerApiMessage(failure.code, failure.message);
    }
    throw failure;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', cancel);
  }
}

async function request<T>(path: string, opts: FetchOptions): Promise<T> {
  const url = buildUrl(path, opts.query, opts.withLang ? config.lang() : undefined);
  // These GETs are identical for guests and members. A delayed Firebase import
  // or token refresh must not block browsing. Keep all writes and private reads authenticated.
  const publicRead = (opts.method ?? 'GET') === 'GET' &&
    /^\/v1\/(?:search(?:\/suggest)?|catalog\/(?:home|menu|filters|products(?:\/[^/]+)?|collections\/[^/]+))$/.test(path);
  const token = publicRead ? null : await config.getToken();
  let res = await send(url, opts, token);

  if (res.status === 401 && token) {
    const fresh = await config.getToken(true).catch(() => null);
    if (fresh) res = await send(url, opts, fresh);
    if (res.status === 401) {
      const error = await toError(res);
      opts.signal?.throwIfAborted();
      config.onUnauthorized();
      throw error;
    }
  }

  if (!res.ok) throw await toError(res);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (opts.as === 'text') return text as T;
  return (text ? JSON.parse(text) : undefined) as T;
}
