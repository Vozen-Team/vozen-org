export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code = '') { super(message); this.name = 'ApiError'; }
}
// The Helper API sends message === code; prefer the code so callers comparing codes stay correct.
export function apiErrorFrom(status: number, payload: { code?: unknown; message?: unknown }): ApiError {
  const code = typeof payload.code === 'string' ? payload.code : '';
  const message = code || (typeof payload.message === 'string' ? payload.message : '') || `API ${status}`;
  return new ApiError(message, status, code);
}
// Panels made with /rolepanel store role ids as numbers, which lose their last digits in JavaScript.
const quoteRoleIds = (text: string) => text.replace(/"role_ids":\s*\[[\d,\s]+\]/g, ids => ids.replace(/\d+/g, '"$&"'));
// 204 and other empty bodies are a success without data.
export function parseResponseBody<T>(text: string): T { return (text ? JSON.parse(quoteRoleIds(text)) : undefined) as T; }
// The Helper session itself expired. A missing TikTok connection is also answered with 401.
export function isSessionExpired(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401 && error.code !== 'tiktok_reconnect_required';
}
export type SaveFailure = 'server' | 'conflict' | 'auth' | 'transient' | 'other';
export function saveFailureKind(error: unknown): SaveFailure {
  // The session moved to another server: reading the settings again would bring in that server's settings.
  if (error instanceof ApiError ? error.code === 'guild_changed' : error instanceof Error && error.message === 'guild_changed') return 'server';
  if (error instanceof ApiError) {
    // Another alert already uses this source: reading the settings again would not change the answer.
    if (error.code.endsWith('_subscription_exists')) return 'other';
    if (error.status === 409 || error.code.endsWith('revision_conflict')) return 'conflict';
    if (isSessionExpired(error)) return 'auth';
    if (error.status === 429 || error.status >= 500) return 'transient';
    return 'other';
  }
  return error instanceof TypeError ? 'transient' : 'other';
}
