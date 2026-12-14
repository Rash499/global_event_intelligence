// Keep bearer credentials tab-scoped instead of persisting them across browser
// restarts. This reduces the lifetime of a token exposed by a successful XSS;
// it does not make tokens unreadable to JavaScript running in this origin.
const AUTH_TOKEN_KEY = "gei.auth.access_token";

export function getAuthToken() {
  try {
    return window.sessionStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      window.sessionStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    return;
  }
}