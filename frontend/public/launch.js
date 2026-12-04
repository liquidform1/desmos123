// Outer page of the app tab: a real same-origin page (not about:blank) that hosts the app frame.
(function () {
  var root = document.documentElement;
  root.dataset.calculatorWindow = 'true';
  var path = new URLSearchParams(location.search).get('path') || '/';
  if (path.charAt(0) !== '/' || path.charAt(1) === '/' || path.charAt(1) === '\\') path = '/';
  var frame = document.createElement('iframe');
  frame.title = 'Scientific Calculator';
  frame.dataset.testid = 'about-blank-app-frame';
  frame.dataset.appPath = path;
  frame.style.cssText = 'display:block;width:100%;height:100%;border:0;';
  frame.allow = 'autoplay; fullscreen; picture-in-picture; clipboard-write';
  frame.allowFullscreen = true;
  frame.referrerPolicy = 'no-referrer';
  frame.src = '/app';
  document.body.replaceChildren(frame);
  // The app posts "ready" once mounted; the launcher tab watches this flag before redirecting.
  window.addEventListener('message', function (event) {
    if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
    if (event.data && event.data.channel === 'calculator-launch' && event.data.type === 'ready') root.dataset.workspaceReady = 'true';
  });
})();
