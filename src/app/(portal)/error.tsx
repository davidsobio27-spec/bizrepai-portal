"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function PortalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border bg-card px-6 py-16 text-center">
      <span className="flex size-10 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10">
        <AlertTriangle className="size-5 text-red-300" />
      </span>
      <h2 className="mt-4 text-base font-semibold">Something went wrong</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        We couldn&apos;t load this page. Try again, and if it keeps happening check the server logs
        {error.digest ? ` (ref ${error.digest})` : ""}.
      </p>
      <Button className="mt-5" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}
