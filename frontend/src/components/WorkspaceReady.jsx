import { useEffect } from 'react';
import { insideBlankWindow } from '../lib/blankWindow';

export const WorkspaceReady = () => {
  useEffect(() => {
    if (insideBlankWindow()) window.parent.postMessage({ channel: 'calculator-launch', type: 'ready' }, window.location.origin);
  }, []);
  return null;
};