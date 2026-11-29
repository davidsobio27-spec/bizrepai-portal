import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="text-sm text-muted-foreground">404</p>
        <h1 className="mt-2 text-xl font-semibold">Page not found</h1>
        <Link href="/" className="mt-4 inline-block text-sm underline underline-offset-4">
          Go to your dashboard
        </Link>
      </div>
    </main>
  );
}
