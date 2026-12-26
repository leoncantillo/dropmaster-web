import type { LifecycleStatus } from '../api/products';
import { LIFECYCLE } from '../utils/lifecycle';

export default function LifecycleBadge({ status }: { status: LifecycleStatus }) {
  const { label, className } = LIFECYCLE[status];
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}>
      {label}
    </span>
  );
}
