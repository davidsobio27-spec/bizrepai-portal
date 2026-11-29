import Link from "next/link";
import { PhoneOff } from "lucide-react";
import { EmptyState } from "@/components/dashboard/empty-state";

export default function NotFound() {
  return (
    <div className="rounded-xl border bg-card">
      <EmptyState
        icon={PhoneOff}
        title="Call not found"
        description="It may have been removed, or you don't have access to it."
        action={<Link href="/calls" className="text-sm underline underline-offset-4">Back to calls</Link>}
      />
    </div>
  );
}
