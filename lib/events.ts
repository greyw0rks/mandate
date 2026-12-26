export const OPEN_CREATE_EVENT = "mandate:open-create";
export const OPEN_WALKTHROUGH_EVENT = "mandate:open-walkthrough";

export function openMandateDrawer() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_CREATE_EVENT));
  }
}

export function openWalkthrough() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_WALKTHROUGH_EVENT));
  }
}
