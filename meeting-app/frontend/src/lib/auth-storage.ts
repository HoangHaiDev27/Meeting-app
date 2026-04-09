const KEY = "meeting_token";
const EMAIL_KEY = "meeting_user_email";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(KEY);
}

export function getEmail(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(EMAIL_KEY);
}

export function setToken(token: string, email?: string) {
  localStorage.setItem(KEY, token);
  if (email !== undefined) {
    localStorage.setItem(EMAIL_KEY, email);
  }
}

export function setUserEmail(email: string) {
  localStorage.setItem(EMAIL_KEY, email);
}

export function clearToken() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(EMAIL_KEY);
}
