export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "https://meeting-app-tdlv.onrender.com";

/** Socket.io cùng host với API */
export const SOCKET_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL ?? API_URL;
