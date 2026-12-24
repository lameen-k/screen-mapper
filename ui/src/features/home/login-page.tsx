import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "@/api/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "../shared/form-dialog";
import { Logo } from "../shared/logo";

/** Shown when the server asks for a token. The server then remembers this browser with a cookie. */
export function LoginPage() {
  const client = useQueryClient();
  const [token, setToken] = useState("");
  const login = useMutation({
    mutationFn: api.login,
    onSuccess: () => {
      toast.dismiss();
      return client.invalidateQueries();
    },
  });
  return (
    <main className="grid h-full place-items-center bg-canvas p-6">
      <form
        className="grid w-full max-w-sm gap-4 rounded-xl border bg-card p-6"
        onSubmit={(event) => {
          event.preventDefault();
          login.mutate(token.trim());
        }}
      >
        <Logo className="size-8" />
        <div>
          <h1 className="text-base font-semibold">Sign in to Screen Mapper</h1>
          <p className="mt-1 text-muted-foreground">Enter the access token this server was started with.</p>
        </div>
        <Field label="Access token">
          {(id) => <Input id={id} type="password" autoFocus autoComplete="current-password" value={token} onChange={(event) => setToken(event.target.value)} />}
        </Field>
        <Button type="submit" disabled={!token.trim() || login.isPending}>
          Sign in
        </Button>
      </form>
    </main>
  );
}
