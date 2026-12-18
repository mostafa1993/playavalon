/**
 * Parses broadcasts on the 'discussion-timer' LiveKit topic and drives the
 * DiscussionRecorder. The app sends them for the Assassin's talk with one
 * evil teammate (src/hooks/useAssassinConsult.ts): "running" when the
 * teammate is picked, with the seconds left of the talk, and stopped when
 * they are up.
 *
 * Also auto-stops the recording after `durationSec` in case we miss the
 * "stop" broadcast (packet loss, early disconnect, etc.).
 */

/** What the discussion listener drives: the recorder, or a live transcriber. */
export interface DiscussionSink {
  start(params: { startedAt: Date; durationSec: number; assassinIdentity: string | null }): void;
  stop(resolveDisplayName: (identity: string) => string): void;
}

export const DISCUSSION_TIMER_TOPIC = 'discussion-timer';

interface DiscussionTimerState {
  startedAt: number | null;
  durationSec: number;
  running: boolean;
  assassinIdentity: string | null;
}

export interface DisplayNameResolver {
  (identity: string): string;
}

export class DiscussionListener {
  private recorder: DiscussionSink;
  private resolveDisplayName: DisplayNameResolver;
  private autoStopHandle: ReturnType<typeof setTimeout> | null = null;
  private running = false;

  constructor(recorder: DiscussionSink, resolveDisplayName: DisplayNameResolver) {
    this.recorder = recorder;
    this.resolveDisplayName = resolveDisplayName;
  }

  setResolver(resolveDisplayName: DisplayNameResolver): void {
    this.resolveDisplayName = resolveDisplayName;
  }

  onPayload(payload: Uint8Array): void {
    let state: DiscussionTimerState;
    try {
      state = JSON.parse(new TextDecoder().decode(payload)) as DiscussionTimerState;
    } catch {
      return;
    }

    if (state.running && !this.running) {
      this.running = true;
      this.recorder.start({
        startedAt: new Date(state.startedAt ?? Date.now()),
        durationSec: state.durationSec,
        assassinIdentity: state.assassinIdentity,
      });
      // Safety auto-stop a few seconds past the declared duration in case
      // the manager's "stop" broadcast doesn't reach us.
      const autoStopMs = (state.durationSec + 5) * 1000;
      this.clearAutoStop();
      this.autoStopHandle = setTimeout(() => this.stop(), autoStopMs);
    } else if (!state.running && this.running) {
      this.stop();
    }
  }

  /** Called on session end to flush any in-progress recording. */
  finalize(): void {
    if (this.running) this.stop();
  }

  private stop(): void {
    if (!this.running) return;
    this.running = false;
    this.clearAutoStop();
    this.recorder.stop(this.resolveDisplayName);
  }

  private clearAutoStop(): void {
    if (this.autoStopHandle) {
      clearTimeout(this.autoStopHandle);
      this.autoStopHandle = null;
    }
  }
}
