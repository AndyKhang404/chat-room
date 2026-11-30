import { useEffect, useState } from "react";
import { socketClient } from "../services";
import type { ConnectionState } from "../services/socketClient";

export function useConnectionState(): ConnectionState {
  const [state, setState] = useState<ConnectionState>("disconnected");
  useEffect(() => socketClient.onConnectionState(setState), []);
  return state;
}
