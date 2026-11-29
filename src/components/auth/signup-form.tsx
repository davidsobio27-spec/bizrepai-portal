"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { signupAction, type FormState } from "@/app/actions/auth";
import { FormError } from "@/components/auth/login-form";
import { PasswordInput } from "@/components/auth/password-input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export function SignupForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(signupAction, {});
  return (
    <form action={action} className="space-y-4" noValidate>
      {state.error ? <FormError message={state.error} /> : null}
      <div className="space-y-2">
        <Label htmlFor="accessCode">Access code</Label>
        <input id="accessCode" name="accessCode" className="field" autoComplete="off" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="name">Your name</Label>
        <input id="name" name="name" className="field" autoComplete="name" defaultValue={state.fields?.name} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="username">Username</Label>
        <input
          id="username"
          name="username"
          className="field"
          autoComplete="username"
          autoCapitalize="none"
          defaultValue={state.fields?.username}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <PasswordInput id="password" name="password" autoComplete="new-password" minLength={8} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="confirm">Confirm password</Label>
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required />
      </div>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? <Loader2 className="size-4 animate-spin" /> : null}
        Create admin account
      </Button>
    </form>
  );
}
