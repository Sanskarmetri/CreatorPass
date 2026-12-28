import '@testing-library/jest-dom/vitest';

// Mock ResizeObserver for Recharts responsive containers in jsdom tests
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = ResizeObserverMock;
