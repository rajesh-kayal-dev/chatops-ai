export const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfterMs?: number,
    public readonly body?: unknown
  ) {
    super(message);
  }
}

function parseRetryAfterMs(header: string | null): number | undefined {
  if (!header) return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const dateMs = Date.parse(header);
  if (Number.isFinite(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return undefined;
}

export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiError) return false;
  if (error instanceof TypeError) return true;
  if (error instanceof Error) {
    if (error.name === "AbortError" || error.name === "TimeoutError") {
      return false;
    }
    return /failed to fetch|networkerror|connection refused|load failed/i.test(
      error.message
    );
  }
  return false;
}

export async function apiFetch(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(options.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(`${apiUrl}${path}`, {
    ...options,
    credentials: "include",
    headers,
    signal: options.signal
      ? AbortSignal.any([options.signal, AbortSignal.timeout(180_000)])
      : AbortSignal.timeout(180_000),
  });
  if (!response.ok) {
    const data: unknown = await response.json().catch(() => null);
    const detail =
      data && typeof data === "object" && "detail" in data ? data.detail : null;
    const retryAfterMs = parseRetryAfterMs(response.headers.get("Retry-After"));
    throw new ApiError(
      typeof detail === "string"
        ? detail
        : `Request failed (${response.status}).`,
      response.status,
      retryAfterMs,
      data
    );
  }
  return response;
}

export async function apiRequest<T>(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await apiFetch(path, token, options);
  return response.status === 204
    ? (undefined as T)
    : (response.json() as Promise<T>);
}

export function requestError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.name === "TimeoutError") {
    return "The request timed out. Check your conversation history before retrying.";
  }
  return "Unable to reach ChatOps. Check your connection and try again.";
}
