import { load, save } from "./store";

/** Công tắc giả lập sự cố để test UI states ở giai đoạn local (chỉ dev). */
export interface DevFlags {
  offline: boolean;
  failSend: boolean;
  failUpload: boolean;
  slow: boolean;
}

const DEFAULTS: DevFlags = {
  offline: false,
  failSend: false,
  failUpload: false,
  slow: false,
};

const KEY = "devflags";
const SAME_TAB_EVENT = "roomly:devflags";
const channel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("roomly-devflags")
    : null;

type Listener = (flags: DevFlags) => void;
const listeners = new Set<Listener>();

if (channel) {
  channel.onmessage = () => {
    const flags = getDevFlags();
    listeners.forEach((l) => l(flags));
  };
}
if (typeof window !== "undefined") {
  window.addEventListener(SAME_TAB_EVENT, () => {
    const flags = getDevFlags();
    listeners.forEach((l) => l(flags));
  });
}

export function getDevFlags(): DevFlags {
  return { ...DEFAULTS, ...load<Partial<DevFlags>>(KEY, {}) };
}

export function setDevFlag(flag: keyof DevFlags, value: boolean): void {
  save(KEY, { ...getDevFlags(), [flag]: value });
  window.dispatchEvent(new CustomEvent(SAME_TAB_EVENT));
  channel?.postMessage({ type: "devflags" });
}

export function subscribeDevFlags(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
