import { ArrowUpRight, Loader2, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { appPath } from '../lib/appRoutes';
import { useLauncher } from '../hooks/useLauncher';
import '../launcher.css';

export default function Launcher() {
  const location = useLocation();
  const launcher = useLauncher();
  const launch = () => launcher.launch(appPath(`${location.pathname}${location.search}${location.hash}`));
  return <div className="launch-page" data-testid="launch-page">
    <header className="launch-header" data-testid="launch-header"><span data-testid="launch-header-title">Scientific Calculator</span><span data-testid="launch-version">Kentucky Version</span></header>
    <main className="launch-main">
      <div className="launch-content">
        <img className="launch-logo" src="/assets/desmos-logo.png" alt="desmos" data-testid="launch-brand-image" />
        <h1 data-testid="launch-title">Scientific<br />Calculator</h1>
        <Button className="launch-button" data-testid="open-calculator-button" disabled={launcher.loading || launcher.opening} onClick={launch}>{launcher.loading ? 'Loading…' : launcher.opening ? 'Opening…' : launcher.configError ? 'Retry' : 'Open Calculator'}{launcher.loading || launcher.opening ? <Loader2 className="spin" size={19} aria-hidden="true" /> : <ArrowUpRight size={19} aria-hidden="true" />}</Button>
        <div className="launch-feedback" aria-live="polite">
          {launcher.opening && <p className="launch-opened" role="status" data-testid="calculator-window-opening">Opening calculator…</p>}
          {launcher.error && <div className="launch-error" role="alert" data-testid="about-blank-launch-error"><span>{launcher.error}</span><button type="button" aria-label="Dismiss window error" data-testid="about-blank-error-dismiss" onClick={launcher.dismissError}><X size={16} /></button></div>}
        </div>
      </div>
    </main>
    <footer className="launch-footer" data-testid="launch-footer">Kentucky Version</footer>
  </div>;
}