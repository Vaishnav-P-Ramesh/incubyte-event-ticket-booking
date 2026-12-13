import { useRef, useState, type FormEvent } from 'react';
import { message, request, type Session, type TicketEvent } from './api';
import { FeaturedScreenings } from './FeaturedScreenings';
import { FeaturedHiring } from './FeaturedHiring';
import { ThemeToggle } from './ThemeToggle';

export function Brand() {
  return <span className="brand"><span className="brand-mark" aria-hidden="true" />Eventline</span>;
}

function TicketIllustration() {
  return (
    <div className="ticket-illustration" aria-hidden="true">
      <div className="ticket-floor" />
      <div className="ticket-stack">
        <div className="ticket-sheet ticket-sheet-bottom" />
        <div className="ticket-sheet ticket-sheet-middle" />
        <div className="ticket-sheet ticket-sheet-top">
          <span className="ticket-stamp" />
          <span className="ticket-rules" />
          <span className="ticket-stub"><span /></span>
        </div>
      </div>
    </div>
  );
}

export function AuthScreen({ onLogin, expired }: { onLogin: (session: Session, selectedTitle: string) => void; expired: boolean }) {
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(false);
  const [selectedTitle, setSelectedTitle] = useState('');
  const emailField = useRef<HTMLInputElement>(null);

  function chooseEvent(event: TicketEvent) {
    setSelectedTitle(event.name);
    emailField.current?.focus();
  }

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
        onLogin(await request<Session>('/auth/login', { method: 'POST', body: { email, password } }), selectedTitle);
      }
    } catch (problem) {
      setError(message(problem));
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <header className="site-header">
        <div className="shell header-inner">
          <Brand />
          <div className="header-actions">
            <ThemeToggle />
            <a className="button secondary account-link" href="#account" onClick={event => {
              event.preventDefault();
              emailField.current?.focus();
            }}>{register ? 'Register' : 'Sign in'}</a>
          </div>
        </div>
      </header>
      <main className="shell landing-shell">
        <section className="auth-layout" aria-labelledby="landing-heading">
          <div className="auth-intro">
            <h1 id="landing-heading">Find your next <span>live event.</span></h1>
            <p>Book tickets for concerts, theatre, sports and more.</p>
            <section className="auth-content" id="account" aria-labelledby="account-heading">
              <h2 id="account-heading">{register ? 'Create your account' : 'Sign in'}</h2>
              {selectedTitle && <p className="selected-screening">Continue to {selectedTitle}</p>}
              <form className="field-stack" onSubmit={submit}>
                <label>Email <input ref={emailField} name="email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required /></label>
                <label>Password <input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : 1} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} required />
                  {register && <span className="field-hint">Use at least eight characters.</span>}
                </label>
                {(error || expired && !notice) && <p role="alert" className="notice error">{error || 'Your session expired. Please sign in again.'}</p>}
                {notice && <p role="status" className="notice">{notice}</p>}
                <button type="submit" className="button primary" disabled={pending}>{pending ? 'Please wait…' : register ? 'Register' : 'Sign in'}</button>
              </form>
              <div className="auth-links">
                <button className="text-button" type="button" disabled={pending} onClick={() => {
                  setRegister(!register);
                  setPassword('');
                  setError('');
                  setNotice('');
                }}>{register ? 'Back to sign in' : 'Create an account'}</button>
                <a className="text-button" href="#screenings">Browse screenings</a>
              </div>
            </section>
          </div>
          <TicketIllustration />
        </section>
        <FeaturedHiring onPick={chooseEvent} />
        <FeaturedScreenings section="listed" onPick={chooseEvent} />
        <FeaturedScreenings section="upcoming" onPick={chooseEvent} />
      </main>
    </>
  );
}
