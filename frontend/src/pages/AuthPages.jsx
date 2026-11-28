import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import * as auth from '../lib/auth';
import { useAuth } from '../components/AuthContext';
import { Alert, Field } from '../components/ui';

function Shell({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-[70vh] place-items-center bg-gradient-to-br from-brand-50 to-white px-4 py-12">
      <div className="card w-full max-w-md p-8 shadow-lg animate-fadeUp">
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
        <div className="mt-6">{children}</div>
        {footer ? <div className="mt-6 text-center text-sm text-slate-500">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Login() {
  const { loginUser } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [needsVerify, setNeedsVerify] = useState(false);
  const [params] = useSearchParams();
  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setNeedsVerify(false); setBusy(true);
    try {
      await loginUser(email, password);
      nav((loc.state && loc.state.from) || '/dashboard', { replace: true });
    } catch (ex) {
      setNeedsVerify(ex && ex.code === 'UserNotConfirmedException');
      setErr(auth.friendlyError(ex));
    } finally { setBusy(false); }
  };
  return (
    <Shell title="Welcome back" subtitle="Log in to manage your bookings." footer={<>New to Tripora? <Link className="font-semibold text-brand-700" to="/register">Create an account</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        {params.get('verified') ? <Alert kind="success">Email verified. You can log in now.</Alert> : null}
        {params.get('reset') ? <Alert kind="success">Password updated. Please log in.</Alert> : null}
        <Field label="Email"><input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input className="input" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <Alert>{err}</Alert>
        {needsVerify ? <Link className="text-sm font-medium text-brand-700" to={`/register?verify=${encodeURIComponent(email)}`}>Enter verification code</Link> : null}
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Signing in…' : 'Login'}</button>
        <div className="text-center"><Link className="text-sm text-brand-700 hover:underline" to="/forgot-password">Forgot password?</Link></div>
      </form>
    </Shell>
  );
}

function VerifyStep({ email, onDone }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState({ kind: 'info', text: `We emailed a 6-digit code to ${email}.` });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await auth.confirmSignUp(email, code); onDone(); } catch (ex) { setMsg({ kind: 'error', text: auth.friendlyError(ex) }); } finally { setBusy(false); }
  };
  const resend = async () => {
    try { await auth.resendCode(email); setMsg({ kind: 'success', text: 'A new code has been sent.' }); } catch (ex) { setMsg({ kind: 'error', text: auth.friendlyError(ex) }); }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Alert kind={msg.kind}>{msg.text}</Alert>
      <Field label="Verification code"><input className="input tracking-widest" inputMode="numeric" required value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /></Field>
      <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Verifying…' : 'Verify email'}</button>
      <button type="button" className="btn-ghost w-full" onClick={resend}>Resend code</button>
    </form>
  );
}

export function Register() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [verifyEmail, setVerifyEmail] = useState(params.get('verify') || '');
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault(); setErr('');
    const phone = auth.normalizePhone(f.phone);
    if (f.name.trim().length < 2) return setErr('Please enter your full name.');
    if (!phone) return setErr('Enter a valid mobile number, for example 9876543210 or +14155550123.');
    const pw = auth.passwordProblem(f.password);
    if (pw) return setErr(pw);
    if (f.password !== f.confirm) return setErr('Passwords do not match.');
    setBusy(true);
    try {
      await auth.signUp({ name: f.name.trim(), email: f.email, phone, password: f.password });
      setVerifyEmail(f.email.trim().toLowerCase());
    } catch (ex) { setErr(auth.friendlyError(ex)); } finally { setBusy(false); }
  };

  if (verifyEmail) {
    return <Shell title="Verify your email" subtitle="One last step to activate your account."><VerifyStep email={verifyEmail} onDone={() => nav('/login?verified=1', { replace: true })} /></Shell>;
  }
  return (
    <Shell title="Create your account" subtitle="Join Tripora and start planning." footer={<>Already registered? <Link className="font-semibold text-brand-700" to="/login">Log in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full Name"><input className="input" required autoComplete="name" value={f.name} onChange={set('name')} /></Field>
        <Field label="Email"><input className="input" type="email" required autoComplete="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Mobile Number" hint="10-digit Indian number or international format (+…)"><input className="input" type="tel" required autoComplete="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Password" hint="8+ characters with upper and lower case, a number and a symbol"><input className="input" type="password" required autoComplete="new-password" value={f.password} onChange={set('password')} /></Field>
        <Field label="Confirm Password"><input className="input" type="password" required autoComplete="new-password" value={f.confirm} onChange={set('confirm')} /></Field>
        <Alert>{err}</Alert>
        <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Creating account…' : 'Register'}</button>
      </form>
    </Shell>
  );
}

// kind = 'user' | 'admin'
export function ForgotPassword({ kind = 'user' }) {
  const nav = useNavigate();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const loginPath = kind === 'admin' ? '/admin/login' : '/login';

  const request = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await auth.forgotPassword(kind, email); setStep(2); } catch (ex) { setErr(auth.friendlyError(ex)); } finally { setBusy(false); }
  };
  const reset = async (e) => {
    e.preventDefault(); setErr('');
    const problem = auth.passwordProblem(pw);
    if (problem) return setErr(problem);
    setBusy(true);
    try { await auth.confirmNewPassword(kind, email, code, pw); nav(`${loginPath}?reset=1`, { replace: true }); } catch (ex) { setErr(auth.friendlyError(ex)); } finally { setBusy(false); }
  };
  return (
    <Shell title="Reset your password" subtitle={step === 1 ? 'Enter your email and we will send a code.' : `Enter the code sent to ${email}.`} footer={<Link className="font-semibold text-brand-700" to={loginPath}>Back to login</Link>}>
      {step === 1 ? (
        <form onSubmit={request} className="space-y-4">
          <Field label="Email"><input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Alert>{err}</Alert>
          <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-4">
          <Field label="Verification code"><input className="input" required value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" /></Field>
          <Field label="New password"><input className="input" type="password" required autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field>
          <Alert>{err}</Alert>
          <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Saving…' : 'Update password'}</button>
        </form>
      )}
    </Shell>
  );
}

export function AdminLogin() {
  const { loginAdmin, admin } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [params] = useSearchParams();
  useEffect(() => { if (admin) nav('/admin', { replace: true }); }, [admin, nav]);
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await loginAdmin(email, password); nav('/admin', { replace: true }); } catch (ex) { setErr(ex.code ? auth.friendlyError(ex) : ex.message); } finally { setBusy(false); }
  };
  return (
    <div className="grid min-h-screen place-items-center bg-slate-900 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl animate-fadeUp">
        <p className="text-sm font-semibold uppercase tracking-wider text-sun-600">Tripora</p>
        <h1 className="text-2xl font-bold text-slate-900">Admin portal</h1>
        <p className="mt-1 text-sm text-slate-500">Authorised staff only.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {params.get('reset') ? <Alert kind="success">Password updated. Please log in.</Alert> : null}
          <Field label="Admin email"><input className="input" type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Password"><input className="input" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Alert>{err}</Alert>
          <button className="btn-primary w-full py-3" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <div className="text-center"><Link className="text-sm text-brand-700 hover:underline" to="/admin/forgot-password">Forgot password?</Link></div>
        </form>
      </div>
    </div>
  );
}
