import { useState } from "react";
import type { MemoResponse, MetaResponse } from "../shared/types";
import { useJson } from "./data";

type State = { s: "idle" } | { s: "working" } | { s: "failed"; message: string } | { s: "done"; memo: MemoResponse };

export function MemoPanel({ zip }: { zip: string }) {
  const [state, setState] = useState<State>({ s: "idle" });
  const [copied, setCopied] = useState(false);
  const meta = useJson<MetaResponse>("/api/meta");
  const noKey = meta.state === "ready" && !meta.value.aiMemo;

  const draft = async () => {
    setState({ s: "working" });
    setCopied(false);
    try {
      const res = await fetch("/api/memo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ zip }) });
      const body = (await res.json()) as MemoResponse & { error?: string };
      setState(res.ok ? { s: "done", memo: body } : { s: "failed", message: body.error ?? "The memo didn't load. Try again." });
    } catch {
      setState({ s: "failed", message: "The app couldn't reach its server. Check your connection and try again." });
    }
  };

  return (
    <section>
      <h2>Referral memo</h2>
      <p>
        {noKey
          ? "This copy of the app has no AI key, so it drafts the memo from a standard template. The app fills in every number from the data file."
          : "The AI writes the sentences and the app fills in every number from the data file, so the AI never writes a figure."}
        {" "}Read the memo before you use it.
      </p>
      <button type="button" className="primary" disabled={state.s === "working"} onClick={draft}>
        {state.s === "working" ? "Drafting…" : state.s === "done" ? "Draft again" : "Draft referral memo"}
      </button>
      <div aria-live="polite">
        {state.s === "failed" && <p className="problem">{state.message}</p>}
        {state.s === "done" && (
          <article className="memo">
            <p className="memo-source">{state.memo.source === "ai" ? "Drafted by AI. Numbers filled in by the app." : `Standard template. ${state.memo.note ?? ""}`}</p>
            {state.memo.text.split("\n\n").map((p) => <p key={p}>{p}</p>)}
            <div className="memo-foot">
              <button type="button" onClick={() => navigator.clipboard.writeText(state.memo.text).then(() => setCopied(true), () => setCopied(false))}>{copied ? "Copied" : "Copy memo"}</button>
              <details>
                <summary>{state.memo.filled.length} values filled in by the app</summary>
                <ul>{state.memo.filled.map((f) => <li key={f.name}><code>{f.name}</code> {f.value}</li>)}</ul>
              </details>
            </div>
          </article>
        )}
      </div>
    </section>
  );
}
