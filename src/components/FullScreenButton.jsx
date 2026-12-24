import { useSyncExternalStore } from "react";
import { canFullScreen, enterFullScreen, isFullScreen, leaveFullScreen } from "../utils/fullScreen";

function subscribe(onChange) {
  document.addEventListener("fullscreenchange", onChange);

  return () => document.removeEventListener("fullscreenchange", onChange);
}

function FullScreenButton() {
  const full = useSyncExternalStore(subscribe, isFullScreen);

  if (!canFullScreen()) return null;

  return (
    <button type="button" onClick={full ? leaveFullScreen : enterFullScreen}>
      {full ? "Exit full screen" : "Full screen"}
    </button>
  );
}

export default FullScreenButton;
