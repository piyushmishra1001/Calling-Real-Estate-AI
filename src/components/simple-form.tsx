"use client";

import { useActionState, type ReactNode } from "react";
import { Notice, btn } from "./ui";
import { CallProgress } from "./call-progress";

/** Turns any web address in a message into a plain "Click here" link. */
function Linked({ text }: { text: string }) {
  return <>{text.split(/(https?:\/\/\S+)/g).map((part, i) => /^https?:\/\//.test(part) ? <a key={i} href={part} className="font-semibold underline">Click here</a> : part)}</>;
}

type State = { error?: string; message?: string; callId?: string } | undefined;

/** Generic client wrapper that shows a server action's error or success message. */
export function ActionForm({
  action, children, submit, className = "space-y-3",
}: {
  action: (s: State, f: FormData) => Promise<State>;
  children: ReactNode;
  submit: string;
  className?: string;
}) {
  // A server action that throws would blank the whole page: turn it into an error message instead (redirects still pass through).
  const safe = async (prev: State, f: FormData): Promise<State> => {
    try { return await action(prev, f); } catch (e) {
      const d = String((e as { digest?: string })?.digest ?? "");
      if (d.startsWith("NEXT_REDIRECT") || d.startsWith("NEXT_NOT_FOUND") || d.startsWith("NEXT_HTTP_ERROR")) throw e;
      return { error: "That did not go through. Your details are still here, please try again." };
    }
  };
  const [state, formAction, pending] = useActionState(safe, undefined);
  return (
    <form action={formAction} className={className}>
      {children}
      {state?.error && <div className="col-span-full w-full basis-full"><Notice tone="red">{state.error}</Notice></div>}
      {state?.message && <div className="col-span-full w-full basis-full"><Notice tone="green"><Linked text={state.message} /></Notice></div>}
      {state?.callId && <div className="col-span-full w-full basis-full"><CallProgress key={state.callId} callId={state.callId} /></div>}
      <div className={/items-end/.test(className) ? "col-span-full sm:col-auto" : "col-span-full"}><button className={btn} disabled={pending}>{pending ? "Please wait…" : submit}</button></div>
    </form>
  );
}
