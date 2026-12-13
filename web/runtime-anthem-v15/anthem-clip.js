/** The French-language song file is generated as the first 135 seconds of the original
 * Wikimedia Commons recording, using the published Android build command.
 * Award the listening bonus only when this excerpt actually finishes.
 */
export const ANTHEM_END_SECONDS = 135;
export const anthemClipFinished = seconds =>
  Number.isFinite(seconds) && seconds >= ANTHEM_END_SECONDS - 0.25;
