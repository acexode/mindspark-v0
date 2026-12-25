/** Tells Mindspark's other tabs that something kept here has changed, and hears it from them. */
const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("mindspark-offline");

export const announce = (): void => channel?.postMessage("changed");
export function onOtherTab(listener: () => void): void {
  if (channel) channel.onmessage = listener;
}
