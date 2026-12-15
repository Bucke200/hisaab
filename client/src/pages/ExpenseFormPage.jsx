export default function ExpenseFormPage({ mode }) {
  return (
    <section>
      <h1 className="text-xl font-semibold tracking-tight text-slate-900">
        {mode === 'edit' ? 'Edit expense' : 'Add expense'}
      </h1>
      <p className="mt-2 text-sm text-slate-600">
        Placeholder for the expense form ({mode} mode).
      </p>
    </section>
  );
}
