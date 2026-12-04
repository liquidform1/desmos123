// The original launcher stays put until the trusted app frame mounts successfully.
export function watchWorkspaceReady(popup, frame, origin, { onReady, onFailure }) {
  let finished = false;
  const cleanup = () => {
    clearTimeout(timer);
    popup.removeEventListener('message', ready);
    popup.removeEventListener('pagehide', closed);
    window.removeEventListener('pagehide', abandoned);
  };
  const complete = callback => {
    if (finished) return;
    finished = true; cleanup(); callback?.();
  };
  const ready = event => {
    if (!frame.contentWindow || event.source !== frame.contentWindow || event.origin !== origin
        || event.data?.channel !== 'calculator-launch' || event.data?.type !== 'ready') return;
    complete(onReady);
  };
  const closed = () => complete(() => onFailure?.('The calculator window was closed before it finished opening. Please try again.'));
  const abandoned = () => { if (!finished) { finished = true; cleanup(); } };
  const timer = setTimeout(() => complete(() => onFailure?.('The calculator did not finish opening. This page has not been redirected; please try again.')), 30000);
  popup.addEventListener('message', ready);
  popup.addEventListener('pagehide', closed);
  window.addEventListener('pagehide', abandoned);
  return abandoned;
}