export const OPEN_CREATE_EVENT = "mandate:open-create";

export function openMandateDrawer() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(OPEN_CREATE_EVENT));
  }
}
