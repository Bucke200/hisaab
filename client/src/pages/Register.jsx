import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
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

export default function Register() {
  const { status, register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const next = safeNext(searchParams.get('next'));
  const nextQuery = searchParams.toString()
    ? `?${searchParams.toString()}`
    : '';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [slow, setSlow] = useState(false);
  const [bootSlow, setBootSlow] = useState(false);
  const slowTimer = useRef(null);

  useEffect(() => () => clearTimeout(slowTimer.current), []);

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
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    if (!trimmedName) {
      errors.name = 'Enter your name.';
    } else if (trimmedName.length > 50) {
      errors.name = 'Name must be 50 characters or fewer.';
    }
    if (!trimmedEmail) {
      errors.email = 'Enter your email.';
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }
    if (!password) {
      errors.password = 'Enter a password.';
    } else if (password.length < 8) {
      errors.password = 'Use at least 8 characters.';
    } else if (password.length > 72) {
      errors.password = 'Use 72 characters or fewer.';
    }
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setSlow(false);
    slowTimer.current = setTimeout(() => setSlow(true), 3000);
    try {
      await register({ name: trimmedName, email: trimmedEmail, password });
      navigate(next, { replace: true });
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
      } else if (error?.code === 'EMAIL_TAKEN') {
        setFieldErrors({
          email: error.message || 'That email is already registered.',
        });
      } else {
        setFormError(
          error?.message || 'Could not create your account. Please try again.',
        );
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
            Create your account
          </h1>
        </div>

        <form
          noValidate
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div>
            <label
              htmlFor="register-name"
              className="block text-sm font-medium text-slate-700"
            >
              Name
            </label>
            <input
              id="register-name"
              name="name"
              type="text"
              autoComplete="name"
              maxLength={50}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                clearFieldError('name');
              }}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={
                fieldErrors.name ? 'register-name-error' : undefined
              }
              className={INPUT_CLASSES}
            />
            {fieldErrors.name && (
              <p id="register-name-error" className="mt-1 text-sm text-red-600">
                {fieldErrors.name}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="register-email"
              className="block text-sm font-medium text-slate-700"
            >
              Email
            </label>
            <input
              id="register-email"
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
                fieldErrors.email ? 'register-email-error' : undefined
              }
              className={INPUT_CLASSES}
            />
            {fieldErrors.email && (
              <p
                id="register-email-error"
                className="mt-1 text-sm text-red-600"
              >
                {fieldErrors.email}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="register-password"
              className="block text-sm font-medium text-slate-700"
            >
              Password
            </label>
            <input
              id="register-password"
              name="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearFieldError('password');
              }}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={
                fieldErrors.password
                  ? 'register-password-error'
                  : 'register-password-hint'
              }
              className={INPUT_CLASSES}
            />
            {fieldErrors.password ? (
              <p
                id="register-password-error"
                className="mt-1 text-sm text-red-600"
              >
                {fieldErrors.password}
              </p>
            ) : (
              <p
                id="register-password-hint"
                className="mt-1 text-xs text-slate-500"
              >
                8 to 72 characters.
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
                label="Creating account"
                className="mr-2 h-4 w-4 border-white/40 border-t-white"
              />
            )}
            {submitting ? 'Creating account…' : 'Create account'}
          </button>

          {slow && (
            <p role="status" className="text-center text-sm text-slate-500">
              Waking up the server…
            </p>
          )}
        </form>

        <p className="mt-4 text-center text-sm text-slate-600">
          Already have an account?{' '}
          <Link
            to={`/login${nextQuery}`}
            className="font-medium text-indigo-600 hover:text-indigo-500"
          >
            Log in
          </Link>
        </p>
      </div>
    </main>
  );
}
