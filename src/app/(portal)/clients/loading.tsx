export default function Loading() {
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[380px_1fr]" aria-busy>
      <div className="h-[480px] animate-pulse rounded-xl border bg-card" />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-52 animate-pulse rounded-xl border bg-card" />
        ))}
      </div>
    </div>
  );
}
