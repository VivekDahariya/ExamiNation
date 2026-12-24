/*
 * The whole page goes full screen, so it stays that way while moving from page to page.
 * A browser may refuse (or not know) full screen; the test works the same without it.
 */
export const canFullScreen = () => Boolean(document.fullscreenEnabled);
export const isFullScreen = () => Boolean(document.fullscreenElement);

export function enterFullScreen() {
  if (canFullScreen() && !isFullScreen()) {
    document.documentElement.requestFullscreen().catch(() => {});
  }
}

export function leaveFullScreen() {
  if (isFullScreen()) {
    document.exitFullscreen().catch(() => {});
  }
}
