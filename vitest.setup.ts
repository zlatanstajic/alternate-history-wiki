import '@testing-library/jest-dom/vitest';

type IOCallback = (entries: { isIntersecting: boolean }[]) => void;
const ioCallbacks = new Set<IOCallback>();

class MockIntersectionObserver {
  constructor(private cb: IOCallback) {
    ioCallbacks.add(cb);
  }
  observe() {}
  unobserve() {}
  disconnect() {
    ioCallbacks.delete(this.cb);
  }
  takeRecords() {
    return [];
  }
}

(globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver =
  MockIntersectionObserver;

export function triggerIntersection() {
  for (const cb of [...ioCallbacks]) cb([{ isIntersecting: true }]);
}
