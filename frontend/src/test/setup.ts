import '@testing-library/jest-dom/vitest';

// jsdom no implementa los metodos de <dialog>
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
};

// jsdom no mide elementos: las graficas de Recharts necesitan ResizeObserver para montarse
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
