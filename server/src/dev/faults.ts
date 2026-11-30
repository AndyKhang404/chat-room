import { AppError } from "../errors.js";

export interface FaultState {
  failWrites: number;
  dropAcks: number;
  failUploads: number;
}

/**
 * In-memory fault injection counters for dev/demo testing.
 * Only active when `enabled` is true (DEV_FAULTS=1).
 */
export class FaultController {
  private readonly enabled: boolean;
  private state: FaultState = {
    failWrites: 0,
    dropAcks: 0,
    failUploads: 0,
  };

  constructor(enabled: boolean) {
    this.enabled = enabled;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getState(): FaultState {
    return { ...this.state };
  }

  setState(patch: Partial<FaultState>): FaultState {
    if (!this.enabled) return this.getState();
    if (patch.failWrites !== undefined) {
      this.state.failWrites = Math.max(0, Math.floor(patch.failWrites));
    }
    if (patch.dropAcks !== undefined) {
      this.state.dropAcks = Math.max(0, Math.floor(patch.dropAcks));
    }
    if (patch.failUploads !== undefined) {
      this.state.failUploads = Math.max(0, Math.floor(patch.failUploads));
    }
    return this.getState();
  }

  maybeFailWrite(): void {
    if (!this.enabled || this.state.failWrites <= 0) return;
    this.state.failWrites -= 1;
    throw new AppError("INTERNAL", "Simulated DB write failure");
  }

  shouldDropAck(): boolean {
    if (!this.enabled || this.state.dropAcks <= 0) return false;
    this.state.dropAcks -= 1;
    return true;
  }

  maybeFailUpload(): void {
    if (!this.enabled || this.state.failUploads <= 0) return;
    this.state.failUploads -= 1;
    throw new AppError("INTERNAL", "Simulated upload failure");
  }
}
