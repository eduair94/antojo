/** Sent when the session recorder has to stop or may go on. */
export const RECORDING_EVENT = 'antojo:grabacion';

let held = false;

/** While something is on screen that no recording may hold, not even masked: in the cards picker the button pressed says which bank. */
export function holdRecording(on: boolean): void {
  held = on;
  window.dispatchEvent(new Event(RECORDING_EVENT));
}

export const recordingHeld = (): boolean => held;
