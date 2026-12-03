/** API navigateur absentes de jsdom, utilisées par Radix / @fluid / motion. */
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
export function installDomPolyfills() {
  if (!("ResizeObserver" in globalThis)) {
    Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, writable: true, value: ResizeObserverStub });
  }
  if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => {};
  }
}
