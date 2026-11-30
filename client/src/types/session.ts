export interface Session {
  displayName: string;
  roomId: string;
}

const KEY = "roomly:session";

export function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (typeof parsed.displayName !== "string" || !parsed.displayName.trim()) {
      return null;
    }
    if (typeof parsed.roomId !== "string" || !parsed.roomId) return null;
    return { displayName: parsed.displayName, roomId: parsed.roomId };
  } catch {
    return null;
  }
}

export function saveSession(session: Session): void {
  sessionStorage.setItem(KEY, JSON.stringify(session));
}

export function clearSession(): void {
  sessionStorage.removeItem(KEY);
}
