import { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock } from 'lucide-react';
import { signIn } from '../../lib/codeAuth';

export const CodeGate = ({ onUnlock }) => {
  const [username, setUsername] = useState(''), [password, setPassword] = useState('');
  const [show, setShow] = useState(false), [error, setError] = useState(''), [working, setWorking] = useState(false);
  const submit = async event => {
    event.preventDefault();
    if (!username.trim() || !password || working) return;
    setWorking(true); setError('');
    try { await signIn(username, password); onUnlock(); }
    catch (failure) { setError(failure.status === 401 ? 'Incorrect username or password.' : failure.message); setPassword(''); }
    finally { setWorking(false); }
  };
  return <div className="code-gate" data-testid="code-gate">
    <form className="code-gate-card" onSubmit={submit}>
      <div className="code-gate-icon"><Lock size={22} /></div>
      <h1>Enter admin credentials</h1>
      <p>The website builder is restricted to administrators.</p>
      <label className="code-field"><span>Username</span>
        <input value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" autoFocus spellCheck={false} data-testid="code-gate-username" />
      </label>
      <label className="code-field"><span>Password</span>
        <div className="code-gate-password">
          <input type={show ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" data-testid="code-gate-password" />
          <button type="button" className="ghost-icon" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
        </div>
      </label>
      {error && <p className="code-gate-error" role="alert" data-testid="code-gate-error">{error}</p>}
      <button type="submit" className="code-gate-submit" disabled={!username.trim() || !password || working} data-testid="code-gate-submit">
        {working ? <Loader2 className="spin" size={15} /> : <Lock size={14} />}Unlock
      </button>
    </form>
  </div>;
};
