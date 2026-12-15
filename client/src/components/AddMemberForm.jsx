import { useState } from 'react';
import { useAddMember } from '../hooks/useGroups.js';
import Spinner from './Spinner.jsx';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INPUT_CLASSES =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 aria-[invalid=true]:border-red-500';

function fieldErrorsFrom(error) {
  const errors = {};
  if (Array.isArray(error?.details)) {
    for (const detail of error.details) {
      const path = String(detail.path ?? '').replace(
        /^(body|query|params)\./,
        '',
      );
      if (path && !errors[path]) errors[path] = detail.message;
    }
  }
  return errors;
}

export default function AddMemberForm({ groupId, onAdded }) {
  const mutation = useAddMember();
  const [email, setEmail] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = email.trim();
    const errors = {};
    if (!trimmed) {
      errors.email = 'Enter an email address.';
    } else if (!EMAIL_PATTERN.test(trimmed)) {
      errors.email = 'Enter a valid email address.';
    }
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const group = await mutation.mutateAsync({ groupId, email: trimmed });
      setEmail('');
      setFieldErrors({});
      setFormError('');
      onAdded?.(group);
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
      } else {
        setFormError(
          error?.message || 'Could not add the member. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <label
        htmlFor="add-member-email"
        className="block text-sm font-medium text-slate-700"
      >
        Add member by email
      </label>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row">
        <div className="flex-1">
          <input
            id="add-member-email"
            name="email"
            type="email"
            autoComplete="off"
            placeholder="friend@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (fieldErrors.email) {
                setFieldErrors((previous) => ({
                  ...previous,
                  email: undefined,
                }));
              }
              setFormError('');
            }}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={
              fieldErrors.email ? 'add-member-email-error' : undefined
            }
            className={INPUT_CLASSES}
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="mt-1 inline-flex h-[38px] shrink-0 items-center justify-center rounded-md bg-indigo-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 sm:mt-0"
        >
          {submitting && (
            <Spinner
              label="Adding member"
              className="mr-2 h-4 w-4 border-white/40 border-t-white"
            />
          )}
          {submitting ? 'Adding…' : 'Add member'}
        </button>
      </div>
      {fieldErrors.email && (
        <p id="add-member-email-error" className="mt-1 text-sm text-red-600">
          {fieldErrors.email}
        </p>
      )}
      {formError && (
        <div
          role="alert"
          className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {formError}
        </div>
      )}
    </form>
  );
}
