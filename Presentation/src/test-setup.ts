// Desde Node 25 node trae su propio localStorage y tapa el de jsdom,
// entonces en las pruebas queda sin funcionar. Aqui se usa el de jsdom.
const jsdomGlobal = (globalThis as { jsdom?: { window: Window } }).jsdom;

if (typeof globalThis.localStorage?.clear !== 'function' && jsdomGlobal) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: jsdomGlobal.window.localStorage,
    configurable: true,
  });
}
