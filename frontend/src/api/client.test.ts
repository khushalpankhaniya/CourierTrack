import { AxiosError, AxiosHeaders } from "axios";
import type { InternalAxiosRequestConfig } from "axios";
import { afterEach, expect, it } from "vitest";
import { apiClient } from "./client";

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
});

it("refreshes once for concurrent unauthorized calls and retries them", async () => {
  const attempts = new Map<string, number>();
  const requestedUrls: string[] = [];

  apiClient.defaults.adapter = async (config) => {
    const url = config.url ?? "";
    requestedUrls.push(url);
    const attempt = (attempts.get(url) ?? 0) + 1;
    attempts.set(url, attempt);

    if (url !== "/auth/refresh" && attempt === 1) {
      const response = {
        config: config as InternalAxiosRequestConfig,
        data: {},
        headers: new AxiosHeaders(),
        status: 401,
        statusText: "Unauthorized",
      };
      throw new AxiosError(
        "Unauthenticated",
        AxiosError.ERR_BAD_REQUEST,
        config,
        undefined,
        response,
      );
    }

    return {
      config,
      data: { ok: true },
      headers: new AxiosHeaders(),
      status: 200,
      statusText: "OK",
    };
  };

  const [first, second] = await Promise.all([
    apiClient.get("/private-a"),
    apiClient.get("/private-b"),
  ]);

  expect(first.data).toEqual({ ok: true });
  expect(second.data).toEqual({ ok: true });
  expect(requestedUrls.filter((url) => url === "/auth/refresh")).toHaveLength(
    1,
  );
  expect(attempts.get("/private-a")).toBe(2);
  expect(attempts.get("/private-b")).toBe(2);
});
