import '@testing-library/jest-dom';

// ResizeObserver is not available in jsdom
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// IntersectionObserver is not available in jsdom
global.IntersectionObserver = class IntersectionObserver {
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds = [];
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
};

// scrollIntoView is not available in jsdom — required by cmdk
if (typeof Element !== 'undefined') {
  Element.prototype.scrollIntoView = jest.fn();
}

// jsdom doesn't implement URL.createObjectURL / revokeObjectURL
if (typeof URL.createObjectURL === 'undefined') {
  // @ts-ignore - augment global URL in tests
  URL.createObjectURL = function (_blob: Blob | MediaSource) {
    return 'blob://mock-' + Math.random().toString(36).slice(2);
  };
}

if (typeof URL.revokeObjectURL === 'undefined') {
  // @ts-ignore
  URL.revokeObjectURL = function (_url: string) {
    return undefined;
  };
}
