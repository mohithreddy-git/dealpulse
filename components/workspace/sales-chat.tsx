"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  GitCompare,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { ChatComposer } from "@/components/workspace/chat-composer";
import { ChatMessage } from "@/components/workspace/chat-message";
import type { DealWithStats } from "@/types/deal";
import type { Interaction, InteractionType } from "@/types/interaction";
import type { ChatMessageRecord, RecalledMemoryItem } from "@/types/memory";

const QUICK_PROMPTS = [
  "Prepare my next meeting",
  "Summarize this deal",
  "Analyze outstanding objections",
  "Generate a personalized follow-up",
  "Identify competitor risks",
  "Recommend the next best action",
];

interface ComparisonOutput {
  query: string;
  stateless: {
    bankId: string;
    text: string;
    durationMs: number;
  };
  withMemory: {
    bankId: string;
    text: string;
    durationMs: number;
    basedOnCount: number;
  };
  recall: {
    memories: RecalledMemoryItem[];
  };
  signalComparison: Array<{
    fact: string;
    presentInStateless: boolean;
    presentInMemory: boolean;
    statelessStatus?: "complete" | "partial" | "contradictory" | "missing";
    memoryStatus?: "complete" | "partial" | "contradictory" | "missing";
  }>;
}

export function SalesChat({
  deal,
  interactions,
  messages,
  sendingChat,
  savingInteraction,
  chatError,
  onSendChat,
  onLogInteraction,
  onComparisonComplete,
}: {
  deal: DealWithStats | null;
  interactions: Interaction[];
  messages: ChatMessageRecord[];
  sendingChat: boolean;
  savingInteraction: boolean;
  chatError: string | null;
  onSendChat: (message: string) => Promise<boolean>;
  onLogInteraction: (payload: {
    dealId: string;
    contactName: string;
    interactionType: InteractionType;
    interactionDate: string;
    meetingNotes: string;
    objections: string;
    competitors: string;
    pricingRequirements: string;
    commitments: string;
    nextAction: string;
  }) => Promise<{ retained: boolean }>;
  onComparisonComplete: (memories: RecalledMemoryItem[], query: string) => Promise<void>;
}) {
  const [showCompare, setShowCompare] = useState(false);
  const [runningCompare, setRunningCompare] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<ComparisonOutput | null>(null);

  async function runCompare() {
    if (!deal) return;
    setRunningCompare(true);
    setCompareError(null);
    try {
      const res = await fetch("/api/intelligence/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dealId: deal.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCompareError(data.error || "Before/After comparison failed.");
        return;
      }
      setComparison(data as ComparisonOutput);
      await onComparisonComplete(data.recall?.memories ?? [], data.query ?? "Before vs After comparison");
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setRunningCompare(false);
    }
  }

  if (!deal) {
    return (
      <section className="border border-[#DDE0D7] bg-white p-8 rounded-xs text-center space-y-2">
        <p className="text-sm font-semibold">No active deal selected</p>
        <p className="text-xs text-[#595F56]">
          Seed the illustrative deals or click <strong>New Deal</strong> in the header
          to start chatting with DealPulse.
        </p>
      </section>
    );
  }

  return (
    <section
      aria-label="DealPulse Sales Chat"
      className="border border-[#171916] bg-white rounded-xs flex flex-col min-h-[38rem]"
    >
      {/* Chat Panel Header */}
      <div className="px-4 py-3 border-b border-[#DDE0D7] bg-[#EAECE5]/60 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-base font-semibold text-[#171916]">
            {deal.company} — {deal.name}
          </h1>
          <p className="text-xs text-[#595F56]">
            {deal.summary || `Primary contact: ${deal.primaryContactName}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCompare((v) => !v)}
          aria-expanded={showCompare}
          className="inline-flex items-center gap-1.5 border border-[#171916] bg-white px-3 py-1.5 text-xs font-semibold rounded-xs hover:bg-[#C7F36B] transition-colors whitespace-nowrap"
        >
          <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{showCompare ? "Hide Before / After" : "Before / After Proof"}</span>
        </button>
      </div>

      {/* Inline Before vs After Memory Proof Drawer */}
      {showCompare && (
        <div className="border-b border-[#171916] bg-[#F7F7F2] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase font-mono tracking-wider">
                Before vs. After Hindsight Memory Proof
              </h2>
              <p className="text-[11px] text-[#595F56]">
                Left runs <code className="font-mono">reflect()</code> on an empty baseline
                bank with only the latest interaction; Right runs{" "}
                <code className="font-mono">reflect()</code> on{" "}
                <code className="font-mono">{deal.hindsightBankId}</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={runCompare}
              disabled={runningCompare || interactions.length === 0}
              className="inline-flex items-center gap-1.5 border border-[#171916] bg-[#C7F36B] px-3 py-1.5 text-xs font-semibold rounded-xs hover:bg-[#b8e858] disabled:opacity-55"
            >
              {runningCompare ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{runningCompare ? "Comparing…" : "Run Comparison"}</span>
            </button>
          </div>

          {compareError && (
            <div
              role="alert"
              className="border border-[#C34B43]/40 bg-[#C34B43]/10 p-2.5 text-xs text-[#A13730] rounded-xs"
            >
              {compareError}
            </div>
          )}

          {comparison && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="border border-[#C34B43]/40 bg-white p-3 rounded-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#A13730] uppercase">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Without Memory (Stateless)</span>
                  </div>
                  <p className="text-xs text-[#171916] whitespace-pre-wrap leading-relaxed">
                    {comparison.stateless.text}
                  </p>
                </div>

                <div className="border border-[#237A52]/40 bg-[#C7F36B]/15 p-3 rounded-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#1D6644] uppercase">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>With Hindsight Memory</span>
                  </div>
                  <p className="text-xs text-[#171916] whitespace-pre-wrap leading-relaxed">
                    {comparison.withMemory.text}
                  </p>
                </div>
              </div>

              {comparison.signalComparison.length > 0 && (
                <div className="border border-[#DDE0D7] bg-white p-2.5 rounded-xs text-[11px]">
                  <p className="font-mono uppercase text-[#595F56] mb-1.5">
                    Historical Facts Changing the Output
                  </p>
                  <ul className="space-y-1">
                    {comparison.signalComparison.slice(0, 5).map((row, idx) => (
                      <li
                        key={idx}
                        className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DDE0D7]/60 pt-1"
                      >
                        <span className="flex-1 text-[#171916]">{row.fact}</span>
                        <span className="font-mono whitespace-nowrap">
                          Stateless:{" "}
                          <strong
                            className={
                              row.statelessStatus === "complete" || row.presentInStateless
                                ? "text-[#1D6644]"
                                : row.statelessStatus === "partial"
                                  ? "text-[#7E4F0E]"
                                  : "text-[#A13730]"
                            }
                          >
                            {row.statelessStatus === "complete"
                              ? "Complete"
                              : row.statelessStatus === "partial"
                                ? "Partial"
                                : row.statelessStatus === "contradictory"
                                  ? "Contradictory"
                                  : row.presentInStateless
                                    ? "Hit"
                                    : "Missed"}
                          </strong>{" "}
                          • Hindsight:{" "}
                          <strong
                            className={
                              row.memoryStatus === "complete" || row.presentInMemory
                                ? "text-[#1D6644]"
                                : row.memoryStatus === "partial"
                                  ? "text-[#7E4F0E]"
                                  : "text-[#A13730]"
                            }
                          >
                            {row.memoryStatus === "complete"
                              ? "Complete"
                              : row.memoryStatus === "partial"
                                ? "Partial"
                                : row.memoryStatus === "contradictory"
                                  ? "Contradictory"
                                  : row.presentInMemory
                                    ? "Grounded"
                                    : "Missed"}
                          </strong>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Quick Action Prompts */}
      <div className="px-4 py-2.5 border-b border-[#DDE0D7] bg-[#F7F7F2] flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[10px] uppercase tracking-wider text-[#595F56] mr-1 inline-flex items-center gap-1">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          Quick prompts:
        </span>
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sendingChat}
            onClick={() => void onSendChat(prompt)}
            className="border border-[#DDE0D7] bg-white px-2.5 py-1 text-[11px] font-medium text-[#171916] rounded-xs hover:border-[#171916] hover:bg-[#C7F36B]/50 disabled:opacity-55 transition-colors"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Conversation History */}
      <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[34rem]">
        {messages.length === 0 ? (
          <div className="border border-dashed border-[#DDE0D7] bg-[#F7F7F2] p-5 rounded-xs space-y-2 text-xs text-[#595F56]">
            <p className="font-semibold text-[#171916]">
              Start a memory-grounded conversation for {deal.company}
            </p>
            <p>
              Click any quick prompt above or ask a question below. DealPulse recalls facts
              from <code className="font-mono bg-white px-1">{deal.hindsightBankId}</code>{" "}
              and streams live evidence into the Memory Inspector on the right.
            </p>
            <p>
              To record a new meeting note or objection, switch the composer to{" "}
              <strong>Log Interaction (Save + Retain)</strong>.
            </p>
          </div>
        ) : (
          messages.map((msg) => <ChatMessage key={msg.id} message={msg} />)
        )}

        {sendingChat && (
          <div
            role="status"
            aria-live="polite"
            className="border border-[#171916]/20 bg-[#EAECE5]/50 p-3 rounded-xs text-xs font-mono text-[#595F56] flex items-center gap-2"
          >
            <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            <span>Recalling deal history from Hindsight and generating response…</span>
          </div>
        )}

        {chatError && (
          <div
            role="alert"
            className="border border-[#C34B43]/40 bg-[#C34B43]/10 p-3 rounded-xs text-xs text-[#A13730] flex items-start gap-2"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{chatError}</span>
          </div>
        )}
      </div>

      {/* Chat & Retain Composer */}
      <ChatComposer
        dealId={deal.id}
        defaultContactName={deal.primaryContactName}
        sendingChat={sendingChat}
        savingInteraction={savingInteraction}
        onSendChat={onSendChat}
        onLogInteraction={onLogInteraction}
      />
    </section>
  );
}
