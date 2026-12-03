import '@testing-library/jest-dom';
import { vi } from 'vitest';

// Provide a clean EventSource stub for jsdom unit tests
class MockEventSource {
  addEventListener = vi.fn();
  removeEventListener = vi.fn();
  close = vi.fn();
}
Object.defineProperty(window, 'EventSource', {
  writable: true,
  value: MockEventSource,
});

// ResizeObserver mock for Recharts in jsdom
class MockResizeObserver {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
Object.defineProperty(window, 'ResizeObserver', {
  writable: true,
  value: MockResizeObserver,
});

