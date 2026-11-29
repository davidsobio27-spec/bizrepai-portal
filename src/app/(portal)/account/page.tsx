import { requireUser } from "@/lib/auth/guard";
import { AccountForm } from "./account-form";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const user = await requireUser();
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <section className="rounded-xl border bg-card p-6">
        <h2 className="text-base font-semibold">Profile</h2>
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-muted-foreground">Name</dt>
            <dd className="mt-0.5">{user.name}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Username</dt>
            <dd className="mt-0.5">@{user.username}</dd>
          </div>
          {user.client ? (
            <div>
              <dt className="text-muted-foreground">Business</dt>
              <dd className="mt-0.5">{user.client.businessName}</dd>
            </div>
          ) : null}
        </dl>
      </section>
      <AccountForm />
    </div>
  );
}
