/* eslint-disable @next/next/no-img-element */
import type { Branding } from "@/lib/brand";

export function AuthCard({
  brand,
  title,
  subtitle,
  children,
  footer,
}: {
  brand: Branding;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-25 blur-3xl"
        style={{ background: "radial-gradient(50% 60% at 50% 0%, var(--brand), transparent)" }}
      />
      <div className="relative w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <img src={brand.logoUrl} alt="" className="size-12 rounded-xl object-contain" />
          <span className="text-sm font-medium text-muted-foreground">{brand.brandName}</span>
        </div>
        <div className="rounded-xl border bg-card p-6 shadow-2xl shadow-black/40 sm:p-8">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
        {footer ? <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div> : null}
      </div>
    </main>
  );
}
