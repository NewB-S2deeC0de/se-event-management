import { Link } from 'react-router-dom';

export interface PlaceholderPageProps {
  title: string;
  issueNumber: string;
  description: string;
}

export function PlaceholderPage({ title, issueNumber, description }: PlaceholderPageProps) {
  return (
    <div className="rounded-xl border border-border bg-surface p-8 text-center shadow-xs">
      <span className="inline-block rounded-full bg-badge-open-bg px-3 py-1 text-xs font-semibold text-badge-open-text">
        Issue {issueNumber}
      </span>
      <h1 className="mt-3 text-xl font-bold text-ink">{title}</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">{description}</p>
      <Link
        to="/"
        className="mt-5 inline-block rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-navy-hover"
      >
        Quay về Danh sách Workshop
      </Link>
    </div>
  );
}
