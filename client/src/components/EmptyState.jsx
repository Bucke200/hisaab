export default function EmptyState({
  title,
  description,
  action,
  className = '',
}) {
  return (
    <div
      className={`rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center ${className}`.trim()}
    >
      {title && <p className="text-base font-medium text-slate-900">{title}</p>}
      {description && (
        <p className="mt-1 text-sm text-slate-600">{description}</p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}
