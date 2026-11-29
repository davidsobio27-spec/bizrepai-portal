"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { updateRevenueAction } from "@/app/actions/calls";
import { Button } from "@/components/ui/button";

export function RevenueEditor({ callId, initial }: { callId: string; initial: string | null }) {
  const [value, setValue] = useState(initial ?? "");
  const [saved, setSaved] = useState(initial ?? "");
  const [pending, startTransition] = useTransition();
  const dirty = value.trim() !== saved;

  const save = () =>
    startTransition(async () => {
      const res = await updateRevenueAction({ callId, revenue: value });
      if (res.ok) {
        setSaved(value.trim());
        toast.success(res.message ?? "Saved");
      } else {
        toast.error(res.error);
      }
    });

  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <div className="relative w-full max-w-[180px]">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">$</span>
        <input
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="0.00"
          aria-label="Revenue"
          className="field pl-7 tabular-nums"
        />
      </div>
      <Button type="submit" size="sm" disabled={!dirty || pending}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        Save
      </Button>
    </form>
  );
}
