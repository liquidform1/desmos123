const OWNER_GUARD = '__calculatorCloseGuard';

export function protectWindowClose(target) {
  if (target[OWNER_GUARD]) target.removeEventListener('beforeunload', target[OWNER_GUARD], { capture: true });
  const beforeUnload = event => {
    event.preventDefault();
    event.returnValue = true;
    return true;
  };
  target[OWNER_GUARD] = beforeUnload;
  target.addEventListener('beforeunload', beforeUnload, { capture: true });
  return () => {
    try {
      if (target[OWNER_GUARD] !== beforeUnload) return;
      target.removeEventListener('beforeunload', beforeUnload, { capture: true });
      delete target[OWNER_GUARD];
    } catch { /* A closed or navigated owner window may no longer be accessible. */ }
  };
}