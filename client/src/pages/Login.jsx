import { useEffect, useRef, useState } from 'react';
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import Spinner from '../components/Spinner.jsx';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INPUT_CLASSES =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 aria-[invalid=true]:border-red-500';

function safeNext(rawNext) {
  if (
    typeof rawNext === 'string' &&
    rawNext.startsWith('/') &&
    !rawNext.startsWith('//')
  ) {
    return rawNext;
  }
  return '/';
}

function fieldErrorsFrom(error) {
  const errors = {};
  if (Array.isArray(error?.details)) {
    for (const detail of error.details) {
      const path = String(detail.path ?? '').replace(/^body\./, '');
      if (path && !errors[path]) errors[path] = detail.message;
    }
  }
  return errors;
}

export default function Login() {
  const { status, login, sessionExpired, clearSessionExpired } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get('next'));
  const nextQuery = searchParams.toString()
    ? `?${searchParams.toString()}`
    : '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [slow, setSlow] = useState(false);
  const [bootSlow, setBootSlow] = useState(false);
  const slowTimer = useRef(null);

  useEffect(() => () => clearTimeout(slowTimer.current), []);

  useEffect(() => () => clearSessionExpired(), [clearSessionExpired]);

  useEffect(() => {
    if (status !== 'loading') {
      setBootSlow(false);
      return undefined;
    }
    const timer = setTimeout(() => setBootSlow(true), 3000);
    return () => clearTimeout(timer);
  }, [status]);

  if (status === 'loading') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="flex flex-col items-center gap-3">
          <Spinner label="Checking your session" />
          {bootSlow && (
            <p role="status" className="text-sm text-slate-500">
              Waking up the server…
            </p>
          )}
        </div>
      </main>
    );
  }

  if (status === 'authenticated') {
    return <Navigate to={next} replace />;
  }

  const showExpired = Boolean(sessionExpired || location.state?.sessionExpired);

  function clearFieldError(field) {
    setFieldErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const errors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = 'Enter your email.';
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Enter your password.';
    }
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setSlow(false);
    slowTimer.current = setTimeout(() => setSlow(true), 3000);
    try {
      await login({ email: trimmedEmail, password });
      navigate(next, { replace: true });
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
      } else if (error?.code === 'INVALID_CREDENTIALS') {
        setFormError(error.message || 'Invalid email or password.');
      } else {
        setFormError(error?.message || 'Could not log in. Please try again.');
      }
    } finally {
      clearTimeout(slowTimer.current);
      setSlow(false);
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <p className="text-2xl font-semibold tracking-tight text-slate-900">
            Hisaab
          </p>
          <h1 className="mt-1 text-lg font-medium text-slate-700">
            Welcome back
          </h1>
        </div>

        {showExpired && (
          <div
            role="status"
            className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
          >
            Session expired. Please log in again.
          </div>
        )}

        <form
          noValidate
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div>
            <label
              htmlFor="login-email"
              className="block text-sm font-medium text-slate-700"
            >
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearFieldError('email');
              }}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={
                fieldErrors.email ? 'login-email-error' : undefined
              }
              className={INPUT_CLASSES}
            />
            {fieldErrors.email && (
              <p id="login-email-error" className="mt-1 text-sm text-red-600">
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-sm font-medium text-slate-700"
            >
              Password
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearFieldError('password');
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password ? 'login-password-error' : undefined
              }
              className={INPUT_CLASSES}
            />
            {fieldErrors.password && (
              <p
                id="login-password-error"
                className="mt-1 text-sm text-red-600"
              >
                {fieldErrors.password}
              </p>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {formError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && (
              <Spinner
                label="Logging in"
                className="mr-2 h-4 w-4 border-white/40 border-t-white"
              />
            )}
            {submitting ? 'Logging in…' : 'Log in'}
          </button>

          {slow && (
            <p role="status" className="text-center text-sm text-slate-500">
              Waking up the server…
            </p>
          )}
        </form>

        <p className="mt-4 text-center text-sm text-slate-600">
          New to Hisaab?{' '}
          <Link
            to={`/register${nextQuery}`}
            className="font-medium text-indigo-600 hover:text-indigo-500"
          >
            Create an account
          </Link>
        </p>
      </div>
    </main>
  );
}
