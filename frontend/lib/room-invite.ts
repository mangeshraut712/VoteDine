import { DEMO_ROOM_ID, isDemoMode } from "./demo";

export function invitationCode(raw: string | null): string {
  if (!raw || !/^[a-zA-Z0-9]+$/.test(raw)) return "";
  const code = raw.toUpperCase();
  return code.length === 8 || (isDemoMode && code === DEMO_ROOM_ID.toUpperCase()) ? code : "";
}

export function invitationPath(path: "/login" | "/register" | "/rooms", raw: string | null) {
  const code = invitationCode(raw);
  return code ? `${path}?code=${code}` : path;
}
