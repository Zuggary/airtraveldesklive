export function createSettleGate({panel, button, focusEl = null, ms = 700, setTimer = setTimeout, clearTimer = clearTimeout}) {
  let timer = 0, settling = false;
  const gate = {
    get settling() { return settling; },
    begin() {
      clearTimer(timer);
      settling = true;
      panel.classList.add('settling');
      button.disabled = true;
      focusEl?.focus?.({preventScroll: true});
      timer = setTimer(() => gate.open(), ms);
    },
    open() {
      clearTimer(timer);
      settling = false;
      panel.classList.remove('settling');
      button.disabled = false;
      button.focus?.({preventScroll: true});
    },
    cancel() {
      clearTimer(timer);
      settling = false;
      panel.classList.remove('settling');
      button.disabled = false;
    },
    guard: fn => (...args) => settling ? undefined : fn(...args)
  };
  return gate;
}
