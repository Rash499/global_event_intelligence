import { beforeEach, describe, expect, it, vi } from "vitest";

import { SESSION_EXPIRED_EVENT, api } from "./api.jsx";
import { getAuthToken, setAuthToken } from "./authSession.jsx";

function failingAdapter(status, url) {
  return async (config) => {
    const error = new Error(`HTTP ${status}`);
    error.response = { status, data: { detail: "denied" } };
    error.config = { ...config, url };
    throw error;
  };
}

describe("api session-expiry interceptor", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    setAuthToken("session-token");
  });

  it("clears the token and broadcasts on a mid-session 401", async () => {
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    try {
      await expect(
        api.get("/events", { adapter: failingAdapter(401, "/events") })
      ).rejects.toMatchObject({ response: { status: 401 } });
    } finally {
      window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
    }
    expect(getAuthToken()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not treat a failed login as a session expiry", async () => {
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    try {
      await expect(
        api.post("/auth/login", {}, { adapter: failingAdapter(401, "/auth/login") })
      ).rejects.toMatchObject({ response: { status: 401 } });
    } finally {
      window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
    }
    expect(getAuthToken()).toBe("session-token");
    expect(listener).not.toHaveBeenCalled();
  });

  it("leaves the session alone for non-401 errors", async () => {
    const listener = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, listener);
    try {
      await expect(
        api.get("/events", { adapter: failingAdapter(500, "/events") })
      ).rejects.toMatchObject({ response: { status: 500 } });
    } finally {
      window.removeEventListener(SESSION_EXPIRED_EVENT, listener);
    }
    expect(getAuthToken()).toBe("session-token");
    expect(listener).not.toHaveBeenCalled();
  });

  it("passes successful responses through untouched", async () => {
    const adapter = async (config) => ({
      data: { ok: true },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    });
    const response = await api.get("/events", { adapter });
    expect(response.data).toEqual({ ok: true });
    expect(getAuthToken()).toBe("session-token");
  });
});
