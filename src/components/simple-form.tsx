"use client";

import { useActionState, type ReactNode } from "react";
import { Notice, btn } from "./ui";

/** Turns any web address in a message into a plain "Click here" link. */
function Linked({ text }: { text: string }) {
  return <>{text.split(/(https?:\/\/\S+)/g).map((part, i) => /^https?:\/\//.test(part) ? <a key={i} href={part} className="font-semibold underline">Click here</a> : part)}</>;
}

type State = { error?: string; message?: string } | undefined;

/** Generic client wrapper that shows a server action's error or success message. */
export function ActionForm({
  action, children, submit, className = "space-y-3",
}: {
  action: (s: State, f: FormData) => Promise<State>;
  children: ReactNode;
  submit: string;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
      {children}
      {state?.error && <div className="col-span-full w-full basis-full"><Notice tone="red">{state.error}</Notice></div>}
      {state?.message && <div className="col-span-full w-full basis-full"><Notice tone="green"><Linked text={state.message} /></Notice></div>}
      <div className="col-span-full sm:col-auto"><button className={btn} disabled={pending}>{pending ? "Please wait…" : submit}</button></div>
    </form>
  );
}
