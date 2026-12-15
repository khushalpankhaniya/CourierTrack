import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios";

interface RetryableRequest extends InternalAxiosRequestConfig {
  _authRetry?: boolean;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: "admin" | "rider";
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

// Concurrent API failures share a single refresh request before retrying.
let refreshInFlight: Promise<void> | null = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    // Auth endpoints must surface their own 401s; refreshing them would recurse.
    const request = error.config as RetryableRequest | undefined;
    const url = request?.url ?? "";
    const isAuthFlow =
      /^\/auth\/(?:refresh|logout|code\/request|code\/verify)(?:$|[?#])/.test(
        url,
      );
    if (error.response?.status !== 401 || !request || isAuthFlow) {
      return Promise.reject(error);
    }
    if (request._authRetry) {
      window.dispatchEvent(new Event("auth:expired"));
      return Promise.reject(error);
    }

    request._authRetry = true;
    try {
      // Share one rotation across concurrent 401s to avoid refresh-token replay.
      if (!refreshInFlight) {
        refreshInFlight = apiClient
          .post("/auth/refresh")
          .then(() => undefined)
          .finally(() => {
            refreshInFlight = null;
          });
      }
      await refreshInFlight;
      return await apiClient.request(request);
    } catch (refreshError) {
      window.dispatchEvent(new Event("auth:expired"));
      return Promise.reject(refreshError);
    }
  },
);

export interface HealthResponse {
  status: string;
}

export async function getHealth(): Promise<HealthResponse> {
  const { data } = await apiClient.get<HealthResponse>("/health");
  return data;
}

/** Ask the server to send a code; its reply is intentionally account-agnostic. */
export async function requestCode(email: string): Promise<{ message: string }> {
  const { data } = await apiClient.post<{ message: string }>(
    "/auth/code/request",
    { email },
  );
  return data;
}

/** Exchange the one-time code for secure cookies and the public user profile. */
export async function verifyCode(
  email: string,
  code: string,
): Promise<AuthUser> {
  const { data } = await apiClient.post<AuthUser>("/auth/code/verify", {
    email,
    code,
  });
  return data;
}

/** Restore login state from the browser's HttpOnly access cookie. */
export async function getMe(): Promise<AuthUser> {
  const { data } = await apiClient.get<AuthUser>("/me");
  return data;
}

/** Revoke the server-side session and clear its cookies. */
export async function logout(): Promise<void> {
  await apiClient.post("/auth/logout");
}
