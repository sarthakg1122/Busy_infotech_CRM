"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Lock, RotateCcw, Trophy, XCircle } from "lucide-react";
import { STAGE_LABEL, REASON_MAX_LENGTH, type Stage } from "@/domain/stages";
import { Button, ErrorBanner, InfoNote } from "../ui";
import { Modal } from "../modal";
import { api } from "../api-client";

/**
 * Buttons come from the server's `moves` (derived from the domain rules). They
 * are a convenience: the server re-validates every request.
 */
export function StageActions({
  dealId,
  stage,
  previousStage,
  moves,
  canChangeStage,
  canReopen,
}: {
  dealId: string;
  stage: Stage;
  previousStage: Stage | null;
  moves: { forward: Stage[]; backward: Stage | null };
  canChangeStage: boolean;
  canReopen: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backOpen, setBackOpen] = useState(false);
  const [reason, setReason] = useState("");

  async function send(path: string, body: unknown) {
    setBusy(true);
    setError(null);
    try {
      await api(path, { body });
      setBackOpen(false);
      setReason("");
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const closed = stage === "WON" || stage === "LOST";

  if (closed) {
    return (
      <div className="space-y-3">
        <ErrorBanner message={error} />
        <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-[13px] text-slate-600">
            <Lock className="h-4 w-4 shrink-0 text-slate-400" />
            <span>
              This deal is closed as <b className="font-semibold text-slate-900">{STAGE_LABEL[stage]}</b>. Its stage can no longer change.
            </span>
          </p>
          {canReopen && previousStage && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => window.confirm(`Reopen this deal? It will return to ${STAGE_LABEL[previousStage]}.`) && send(`/api/deals/${dealId}/reopen`, {})}
            >
              <RotateCcw className="h-4 w-4" /> Reopen to {STAGE_LABEL[previousStage]}
            </Button>
          )}
        </div>
        {!canReopen && <InfoNote>Only a sales manager can reopen a closed deal.</InfoNote>}
      </div>
    );
  }

  if (!canChangeStage) return <InfoNote>You can view this deal but not change its stage.</InfoNote>;

  return (
    <div className="space-y-3">
      <ErrorBanner message={error} />
      <div className="text-[11px] font-medium tracking-wide text-slate-400 uppercase">What can happen next</div>
      <div className="flex flex-wrap gap-2">
        {moves.forward.map((to) =>
          to === "WON" ? (
            <Button key={to} variant="primary" className="bg-emerald-600 shadow-none hover:bg-emerald-700" disabled={busy} onClick={() => window.confirm("Mark this deal as Won? It will be closed.") && send(`/api/deals/${dealId}/stage`, { toStage: to })}>
              <Trophy className="h-4 w-4" /> Mark as won
            </Button>
          ) : to === "LOST" ? (
            <Button key={to} variant="danger" disabled={busy} onClick={() => window.confirm("Mark this deal as Lost? It will be closed.") && send(`/api/deals/${dealId}/stage`, { toStage: to })}>
              <XCircle className="h-4 w-4" /> Mark as lost
            </Button>
          ) : (
            <Button key={to} variant="primary" disabled={busy} onClick={() => send(`/api/deals/${dealId}/stage`, { toStage: to })}>
              Move to {STAGE_LABEL[to]} <ArrowRight className="h-4 w-4" />
            </Button>
          ),
        )}
        {moves.backward && (
          <Button variant="secondary" disabled={busy} onClick={() => setBackOpen(true)}>
            <ArrowLeft className="h-4 w-4" /> Back to {STAGE_LABEL[moves.backward]}
          </Button>
        )}
      </div>
      <InfoNote>Deals move one stage at a time, so stages can't be skipped. Going back is allowed one stage at a time and needs a reason, which is saved in the activity log.</InfoNote>

      <Modal open={backOpen} onClose={() => setBackOpen(false)} title={`Move back to ${moves.backward ? STAGE_LABEL[moves.backward] : ""}`} description="Moving a deal backward needs a reason. It is saved permanently in the deal's history.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(`/api/deals/${dealId}/stage`, { toStage: moves.backward, reason });
          }}
          className="space-y-3"
        >
          <ErrorBanner message={error} />
          <label htmlFor="reason" className="label">Reason</label>
          <textarea id="reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={REASON_MAX_LENGTH} className="input" placeholder="e.g. Customer asked for a revised quotation" autoFocus />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setBackOpen(false)}>Cancel</Button>
            {/* Not disabled when empty on purpose: the server owns this rule and explains it. */}
            <Button type="submit" variant="primary" disabled={busy}>Move back</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
