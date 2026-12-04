import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { openBlankWindow } from '../lib/blankWindow';

export const useLauncher = () => {
  const [exitUrl, setExitUrl] = useState(''), [loading, setLoading] = useState(true);
  const [error, setError] = useState(''), [configError, setConfigError] = useState(false);
  const [opening, setOpening] = useState(false);
  const alive = useRef(true);
  const loadId = useRef(0);
  const load = useCallback(async () => {
    const id = ++loadId.current;
    setLoading(true); setError(''); setConfigError(false);
    try {
      const result = await api('/launcher');
      const target = new URL(result.exit_url);
      if (target.protocol !== 'https:' || target.hostname !== 'classroom.google.com' || target.username || target.password || (target.port && target.port !== '443')) throw new Error('The Classroom destination is not configured correctly.');
      if (alive.current && id === loadId.current) setExitUrl(target.href);
    } catch (failure) {
      if (alive.current && id === loadId.current) { setExitUrl(''); setConfigError(true); setError(failure.message); }
    } finally { if (alive.current && id === loadId.current) setLoading(false); }
  }, []);
  useEffect(() => { alive.current = true; load(); return () => { alive.current = false; }; }, [load]);
  const launch = path => {
    if (loading || opening) return;
    if (configError || !exitUrl) { load(); return; }
    setError(''); setOpening(true);
    const created = openBlankWindow(path, {
      onReady: () => {
        if (!alive.current) return;
        // Replace only this launcher tab, never the live calculator window.
        try { window.location.replace(exitUrl); }
        catch { setOpening(false); setError('The calculator opened, but this tab could not switch to Classroom.'); }
      },
      onFailure: message => { if (alive.current) { setOpening(false); setError(message); } },
    });
    if (!created) { setOpening(false); setError('The calculator window was blocked. Allow pop-ups for this site, then try again.'); }
  };
  return { launch, loading, opening, error, configError, dismissError: () => setError('') };
};