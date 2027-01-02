/** Runs once the page and its pictures are there and the phone has a moment. */
export function whenPageIsUp(run: () => void): void {
  const idle = () =>
    "requestIdleCallback" in window ? window.requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 300);
  if (document.readyState === "complete") idle();
  else window.addEventListener("load", idle, { once: true });
}
