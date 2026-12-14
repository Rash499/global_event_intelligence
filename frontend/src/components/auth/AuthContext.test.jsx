import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { setAuthToken } from "../../services/authSession.jsx";

vi.mock("../../services/api.jsx", async () => {
  const actual = await vi.importActual("../../services/api.jsx").catch(() => ({}));
  return {
    SESSION_EXPIRED_EVENT: actual.SESSION_EXPIRED_EVENT || "gei:session-expired",
    getCurrentAccount: vi.fn(async () => ({ id: "u1", email: "analyst@example.com", display_name: "Analyst" })),
    loginAccount: vi.fn(),
    logoutAccount: vi.fn(),
    registerAccount: vi.fn(),
  };
});

const { AuthProvider, useAuth } = await import("./AuthContext.jsx");

function Probe() {
  const { user, loading } = useAuth();
  if (loading) return <p>loading</p>;
  return <p>{user ? user.email : "signed out"}</p>;
}

describe("AuthProvider session expiry", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("restores the session from the stored token", async () => {
    setAuthToken("valid-token");
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    await waitFor(() => expect(screen.getByText("analyst@example.com")).toBeInTheDocument());
  });

  it("returns to signed-out when the API reports the session expired", async () => {
    setAuthToken("expired-token");
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    await waitFor(() => expect(screen.getByText("analyst@example.com")).toBeInTheDocument());

    window.dispatchEvent(new CustomEvent("gei:session-expired"));

    await waitFor(() => expect(screen.getByText("signed out")).toBeInTheDocument());
  });
});
