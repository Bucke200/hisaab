import { useEffect, useRef, useState } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap.js';
import { useCreateGroup } from '../hooks/useGroups.js';
import Spinner from './Spinner.jsx';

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

export default function CreateGroupDialog({ open = true, onClose, onCreated }) {
  const mutation = useCreateGroup();
  const [name, setName] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const dialogRef = useRef(null);
  useFocusTrap(open, dialogRef);

  useEffect(() => {
    if (!open) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submitting) onClose?.();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, submitting, onClose]);

  if (!open) return null;

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    const errors = {};
    if (!trimmed) {
      errors.name = 'Enter a group name.';
    } else if (trimmed.length > 60) {
      errors.name = 'Group name must be 60 characters or fewer.';
    }
    setFieldErrors(errors);
    setFormError('');
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const group = await mutation.mutateAsync({ name: trimmed });
      setName('');
      setFieldErrors({});
      setFormError('');
      onCreated?.(group);
    } catch (error) {
      const mapped = fieldErrorsFrom(error);
      if (Object.keys(mapped).length > 0) {
        setFieldErrors(mapped);
      } else {
        setFormError(
          error?.message || 'Could not create the group. Please try again.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 py-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-group-title"
        aria-describedby={formError ? 'create-group-error' : undefined}
        className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <h2
          id="create-group-title"
          className="text-lg font-semibold text-slate-900"
        >
          Create group
        </h2>
        <form noValidate onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="create-group-name"
              className="block text-sm font-medium text-slate-700"
            >
              Group name
            </label>
            <input
              id="create-group-name"
              name="name"
              type="text"
              autoComplete="off"
              data-autofocus
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (fieldErrors.name) {
                  setFieldErrors((previous) => ({
                    ...previous,
                    name: undefined,
                  }));
                }
                setFormError('');
              }}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={
                fieldErrors.name ? 'create-group-name-error' : undefined
              }
              className={INPUT_CLASSES}
            />
            {fieldErrors.name && (
              <p
                id="create-group-name-error"
                className="mt-1 text-sm text-red-600"
              >
                {fieldErrors.name}
              </p>
            )}
          </div>

          {formError && (
            <div
              id="create-group-error"
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                if (!submitting) onClose?.();
              }}
              disabled={submitting}
              className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting && (
                <Spinner
                  label="Creating group"
                  className="mr-2 h-4 w-4 border-white/40 border-t-white"
                />
              )}
              {submitting ? 'Creating…' : 'Create group'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
