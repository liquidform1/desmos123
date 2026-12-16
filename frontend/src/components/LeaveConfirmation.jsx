import { useEffect } from 'react';
import { protectWindowClose } from '../lib/closeWarning';
import { insideBlankWindow } from '../lib/blankWindow';

// The active app owns its outer-window guard, even after the launcher redirects.
export const LeaveConfirmation = () => {
  useEffect(() => {
    if (insideBlankWindow()) return protectWindowClose(window.parent);
    if (window.self !== window.top) return;
    return protectWindowClose(window);
  }, []);
  return null;
};