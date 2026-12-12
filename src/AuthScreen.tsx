import { useState, type FormEvent } from 'react';
import { message, request, type Session } from './api';

export function Brand() {
  return <span className="brand"><span className="brand-mark" aria-hidden="true" />Eventline</span>;
}

export function AuthScreen({ onLogin, expired }: { onLogin: (session: Session) => void; expired: boolean }) {
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError('');
    setNotice('');
    try {
      if (register) {
        await request('/auth/register', { method: 'POST', body: { email, password } });
        setRegister(false);
        setPassword('');
        setNotice('Account created. Sign in to find your next event.');
      } else {
        onLogin(await request<Session>('/auth/login', { method: 'POST', body: { email, password } }));
      }
    } catch (problem) {
      setError(message(problem));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-layout">
      <div className="auth-visual">
        <Brand />
        <div className="auth-ticket" aria-hidden="true"><span /><span /><span /></div>
        <p>Find your next<br />live event.</p>
      </div>
      <section className="auth-panel">
        <div className="auth-content">
          <h1>{register ? 'Create your account' : 'Sign in'}</h1>
          <p className="text-muted">{register ? 'Register to book tickets and manage your bookings.' : 'Sign in to browse events and manage your tickets.'}</p>
          <form className="field-stack" onSubmit={submit}>
            <label>Email <input name="email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
            <label>Password <input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : 1} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} required />
              {register && <span className="field-hint">Use at least eight characters.</span>}
            </label>
            {(error || expired && !notice) && <p role="alert" className="notice error">{error || 'Your session expired. Please sign in again.'}</p>}
            {notice && <p role="status" className="notice">{notice}</p>}
            <button type="submit" className="button primary" disabled={pending}>{pending ? 'Please wait…' : register ? 'Register' : 'Sign in'}</button>
          </form>
          <button className="text-button auth-switch" type="button" disabled={pending} onClick={() => {
            setRegister(!register);
            setPassword('');
            setError('');
            setNotice('');
          }}>{register ? 'Back to sign in' : 'Create an account'}</button>
        </div>
      </section>
    </main>
  );
}
