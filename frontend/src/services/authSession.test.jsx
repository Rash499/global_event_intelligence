import { beforeEach, describe, expect, it } from "vitest";

import { getAuthToken, setAuthToken } from "./authSession.jsx";

const KEY = "gei.auth.access_token";

describe("auth token storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("stores the session token in tab-scoped sessionStorage, not localStorage", () => {
    setAuthToken("short-lived-session");
    expect(getAuthToken()).toBe("short-lived-session");
    expect(window.sessionStorage.getItem(KEY)).toBe("short-lived-session");
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it("removes the session token on clear", () => {
    setAuthToken("short-lived-session");
    setAuthToken(null);
    expect(getAuthToken()).toBeNull();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });
});
