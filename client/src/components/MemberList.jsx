import EmptyState from './EmptyState.jsx';

export default function MemberList({ members = [] }) {
  if (members.length === 0) {
    return <EmptyState description="No members yet." />;
  }

  return (
    <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
      {members.map((member) => (
        <li
          key={member.id}
          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
        >
          <span className="text-sm font-medium text-slate-900">
            {member.name}
          </span>
          <span className="text-sm text-slate-600">{member.email}</span>
        </li>
      ))}
    </ul>
  );
}
