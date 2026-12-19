"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Clock,
  GitCompare,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { IllustrativeBadge } from "@/components/ui/badges";
import type { DealWithStats } from "@/types/deal";
import type { Interaction } from "@/types/interaction";
import type {
  IntelligenceToolType,
  RecalledEntity,
  RecalledMemoryItem,
  RecommendationRecord,
} from "@/types/memory";
import {
  formatDateShort,
  formatDateTime,
  INTERACTION_TYPE_LABELS,
  TOOL_LABELS,
} from "@/lib/utils/format";

interface ComparisonResponse {
  deal: DealWithStats;
  currentInteraction: Interaction;
  historicalInteractionsCount: number;
  syncedHistoryCount: number;
  query: string;
  stateless: {
    bankId: string;
    operationId: string;
    text: string;
    durationMs: number;
    contextUsed: string;
  };
  withMemory: {
    bankId: string;
    operationId: string;
    text: string;
    durationMs: number;
    basedOnCount: number;
  };
  recall: {
    operationId: string;
    memories: RecalledMemoryItem[];
    entities: RecalledEntity[];
    durationMs: number;
  };
  signalComparison: Array<{
    fact: string;
    documentId: string | null;
    presentInStateless: boolean;
    presentInMemory: boolean;
    statelessStatus?: "complete" | "partial" | "contradictory" | "missing";
    memoryStatus?: "complete" | "partial" | "contradictory" | "missing";
  }>;
  recommendationId: string;
}

interface ToolResponse {
  recommendationId: string;
  toolType: Exclude<IntelligenceToolType, "before_after">;
  hasHistory: boolean;
  noHistoryNotice: string | null;
  answer: string;
  basedOnFacts: Array<{
    id: string | null;
    text: string;
    type: string | null;
    context: string | null;
    documentId: string | null;
    occurredStart: string | null;
  }>;
  recalledMemories: RecalledMemoryItem[];
  entities: RecalledEntity[];
  operations: {
    recallOperationId: string;
    reflectOperationId: string;
  };
}

const SALES_TOOLS: Array<{
  id: Exclude<IntelligenceToolType, "before_after">;
  label: string;
  description: string;
}> = [
  {
    id: "deal_briefing",
    label: "Deal Briefing",
    description:
      "Summarize the prospect's current posture, historical constraints, unresolved concerns, and upcoming commitments.",
  },
  {
    id: "objection_analysis",
    label: "Objection Analysis",
    description:
      "Identify every pricing, security, or procurement objection across interactions and recommend evidence-backed responses.",
  },
  {
    id: "follow_up",
    label: "Follow-up Generator",
    description:
      "Draft a personalized follow-up grounded in historical commitments, pricing caps, and next steps.",
  },
  {
    id: "competitor_intel",
    label: "Competitor Intelligence",
    description:
      "Surface competitors mentioned across calls, buyer evaluation criteria, and differentiation angles.",
  },
  {
    id: "next_best_action",
    label: "Next Best Action",
    description:
      "Prioritize concrete next steps supported by recalled memories and open stakeholder blockers.",
  },
];

export function IntelligenceWorkbench({
  deals,
  interactionsByDeal,
  recommendationsByDeal,
  preselectedDealId,
  hindsightConfigured,
}: {
  deals: DealWithStats[];
  interactionsByDeal: Record<string, Interaction[]>;
  recommendationsByDeal: Record<string, RecommendationRecord[]>;
  preselectedDealId?: string;
  hindsightConfigured: boolean;
}) {
  const router = useRouter();
  const initialDeal =
    deals.find((d) => d.id === preselectedDealId) ??
    deals.find((d) => d.id === "deal-helios-grid") ??
    deals[0] ??
    null;

  const [selectedDealId, setSelectedDealId] = useState(initialDeal?.id ?? "");
  const currentDeal = deals.find((d) => d.id === selectedDealId) ?? null;
  const dealInteractions = interactionsByDeal[selectedDealId] ?? [];
  const dealRecommendations = recommendationsByDeal[selectedDealId] ?? [];

  const [selectedInteractionId, setSelectedInteractionId] = useState(
    dealInteractions[0]?.id ?? "",
  );
  const [customQuestion, setCustomQuestion] = useState("");
  const [runningCompare, setRunningCompare] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<ComparisonResponse | null>(null);

  const [activeTool, setActiveTool] =
    useState<Exclude<IntelligenceToolType, "before_after">>("deal_briefing");
  const [toolFocus, setToolFocus] = useState("");
  const [runningTool, setRunningTool] = useState(false);
  const [toolError, setToolError] = useState<string | null>(null);
  const [toolOutput, setToolOutput] = useState<ToolResponse | null>(null);

  function handleSelectDeal(nextId: string) {
    setSelectedDealId(nextId);
    const list = interactionsByDeal[nextId] ?? [];
    setSelectedInteractionId(list[0]?.id ?? "");
    setComparison(null);
    setCompareError(null);
    setToolOutput(null);
    setToolError(null);
  }

  async function handleRunComparison(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDealId) return;
    setRunningCompare(true);
    setCompareError(null);

    try {
      const res = await fetch("/api/intelligence/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dealId: selectedDealId,
          interactionId: selectedInteractionId || undefined,
          question: customQuestion.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCompareError(
          data.error || "Comparison failed. Verify Hindsight configuration.",
        );
        return;
      }
      setComparison(data as ComparisonResponse);
      router.refresh();
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setRunningCompare(false);
    }
  }

  async function handleRunTool() {
    if (!selectedDealId) return;
    setRunningTool(true);
    setToolError(null);

    try {
      const res = await fetch("/api/intelligence/tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dealId: selectedDealId,
          toolType: activeTool,
          focusQuery: toolFocus.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToolError(data.error || "Intelligence tool execution failed.");
        return;
      }
      setToolOutput(data as ToolResponse);
      router.refresh();
    } catch (err) {
      setToolError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setRunningTool(false);
    }
  }

  if (deals.length === 0) {
    return (
      <div className="border border-[#DDE0D7] bg-white p-8 rounded-xs text-center space-y-3">
        <p className="text-sm font-medium">No deals available to analyze.</p>
        <Link
          href="/workspace"
          className="inline-flex items-center border border-[#171916] bg-[#C7F36B] px-4 py-2 text-xs font-semibold rounded-xs"
        >
          Seed Sample Deals in Overview
        </Link>
      </div>
    );
  }

  const activeToolMeta = SALES_TOOLS.find((t) => t.id === activeTool)!;

  return (
    <div className="space-y-8">
      {/* Deal Selector Bar */}
      <section className="border border-[#DDE0D7] bg-white p-4 rounded-xs flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
          <div>
            <label
              htmlFor="intel-deal-select"
              className="block font-mono text-[11px] uppercase tracking-wider text-[#595F56] mb-1"
            >
              Active Deal &amp; Isolated Bank
            </label>
            <select
              id="intel-deal-select"
              value={selectedDealId}
              onChange={(e) => handleSelectDeal(e.target.value)}
              className="w-full border border-[#DDE0D7] bg-[#F7F7F2] px-3 py-2 text-sm rounded-xs min-h-[42px]"
            >
              {deals.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.company} — {d.name} ({d.syncedInteractionCount}/{d.interactionCount} retained)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="intel-interaction-select"
              className="block font-mono text-[11px] uppercase tracking-wider text-[#595F56] mb-1"
            >
              Current Interaction (Stateless Baseline Input)
            </label>
            <select
              id="intel-interaction-select"
              value={selectedInteractionId}
              onChange={(e) => setSelectedInteractionId(e.target.value)}
              className="w-full border border-[#DDE0D7] bg-[#F7F7F2] px-3 py-2 text-sm rounded-xs min-h-[42px]"
            >
              {dealInteractions.map((i) => (
                <option key={i.id} value={i.id}>
                  {formatDateShort(i.interactionDate)} •{" "}
                  {INTERACTION_TYPE_LABELS[i.interactionType]} ({i.contactName})
                </option>
              ))}
            </select>
          </div>
        </div>

        {currentDeal && (
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            {currentDeal.isIllustrative && <IllustrativeBadge />}
            <code className="bg-[#EAECE5] border border-[#DDE0D7] px-2 py-1 rounded-xs">
              {currentDeal.hindsightBankId}
            </code>
          </div>
        )}
      </section>

      {!hindsightConfigured && (
        <div
          role="alert"
          className="border border-[#C34B43]/40 bg-[#C34B43]/10 p-4 rounded-xs text-xs text-[#A13730] space-y-1"
        >
          <p className="font-semibold">
            Live Hindsight API credentials are not configured.
          </p>
          <p>
            DealPulse never substitutes hardcoded or mocked AI recommendations. Add{" "}
            <code className="font-mono bg-white/70 px-1">HINDSIGHT_API_KEY</code> to{" "}
            <code className="font-mono bg-white/70 px-1">.env.local</code> and sync this
            deal&apos;s interactions to run live Before vs. After comparisons and Sales
            Intelligence tools.
          </p>
        </div>
      )}

      {/* BEFORE VS AFTER COMPARISON SECTION */}
      <section className="border border-[#171916] bg-white rounded-xs">
        <div className="px-5 py-4 border-b border-[#DDE0D7] bg-[#EAECE5]/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-[#171916]" aria-hidden="true" />
              <h2 className="text-base font-semibold">
                Before vs. After Hindsight Memory Comparison
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#595F56]">
              Both columns run Hindsight <code className="font-mono">reflect()</code>.
              Left uses an isolated empty bank fed only the selected interaction; Right uses{" "}
              <code className="font-mono">{currentDeal?.hindsightBankId}</code> with full
              retained history.
            </p>
          </div>
        </div>

        <form onSubmit={handleRunComparison} className="p-5 border-b border-[#DDE0D7] space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label htmlFor="compare-question" className="block text-xs font-medium mb-1">
                Optional custom prompt for both agents (leave blank for default proposal/next-step brief)
              </label>
              <input
                id="compare-question"
                value={customQuestion}
                onChange={(e) => setCustomQuestion(e.target.value)}
                placeholder="e.g. What should we include in Thursday's revised proposal and how do we clear sign-off?"
                className="w-full border border-[#DDE0D7] bg-[#F7F7F2] px-3 py-2 text-xs rounded-xs min-h-[40px]"
              />
            </div>
            <div className="sm:self-end">
              <button
                type="submit"
                disabled={runningCompare || dealInteractions.length === 0}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 border border-[#171916] bg-[#C7F36B] px-5 py-2.5 text-xs font-semibold text-[#171916] rounded-xs hover:bg-[#b8e858] disabled:opacity-60 min-h-[40px]"
              >
                {runningCompare ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {runningCompare
                    ? "Running Live Hindsight Comparison…"
                    : "Run Live Before / After Comparison"}
                </span>
              </button>
            </div>
          </div>

          {currentDeal && currentDeal.unsyncedInteractionCount > 0 && (
            <p className="text-xs text-[#7E4F0E]">
              Note: {currentDeal.unsyncedInteractionCount} interaction(s) on this deal are
              not yet retained in Hindsight.{" "}
              <Link href={`/deals/${currentDeal.id}`} className="underline font-medium">
                Retain them in the deal workspace
              </Link>{" "}
              so the right-hand bank has full history.
            </p>
          )}

          {compareError && (
            <div
              role="alert"
              className="border border-[#C34B43]/40 bg-[#C34B43]/10 p-3 text-xs text-[#A13730] rounded-xs flex items-start gap-2"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{compareError}</span>
            </div>
          )}
        </form>

        {comparison ? (
          <div className="p-5 space-y-6">
            {/* Side-by-side comparison */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* LEFT: WITHOUT MEMORY */}
              <article className="border border-[#C34B43]/40 bg-[#C34B43]/[0.03] rounded-xs flex flex-col">
                <div className="px-4 py-3 border-b border-[#C34B43]/25 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-[#A13730]" aria-hidden="true" />
                    <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[#A13730]">
                      Left — Without Memory (Stateless)
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] text-[#595F56]">
                    {comparison.stateless.durationMs}ms
                  </span>
                </div>
                <div className="p-4 text-xs text-[#171916] leading-relaxed whitespace-pre-wrap flex-1">
                  {comparison.stateless.text}
                </div>
                <div className="px-4 py-2.5 border-t border-[#C34B43]/20 bg-white/70 font-mono text-[11px] text-[#595F56]">
                  Ephemeral bank: {comparison.stateless.bankId} (0 retained prior facts)
                </div>
              </article>

              {/* RIGHT: WITH HINDSIGHT MEMORY */}
              <article className="border border-[#237A52]/45 bg-[#C7F36B]/15 rounded-xs flex flex-col">
                <div className="px-4 py-3 border-b border-[#237A52]/25 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#1D6644]" aria-hidden="true" />
                    <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1D6644]">
                      Right — With Hindsight Memory
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] text-[#1D6644]">
                    {comparison.withMemory.durationMs}ms • {comparison.withMemory.basedOnCount} citations
                  </span>
                </div>
                <div className="p-4 text-xs text-[#171916] leading-relaxed whitespace-pre-wrap flex-1">
                  {comparison.withMemory.text}
                </div>
                <div className="px-4 py-2.5 border-t border-[#237A52]/20 bg-white/70 font-mono text-[11px] text-[#1D6644]">
                  Deal bank: {comparison.withMemory.bankId} •{" "}
                  {comparison.recall.memories.length} recalled memories
                </div>
              </article>
            </div>

            {/* Signal Comparison Matrix */}
            {comparison.signalComparison.length > 0 && (
              <div className="border border-[#DDE0D7] rounded-xs">
                <div className="px-4 py-2.5 border-b border-[#DDE0D7] bg-[#EAECE5]/60">
                  <h3 id="signal-matrix-heading" className="text-xs font-semibold">
                    Historical Signal Coverage: What Stateless Missed vs. What Hindsight Recalled
                  </h3>
                </div>
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="signal-matrix-heading"
                  className="overflow-x-auto"
                >
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#DDE0D7] font-mono text-[11px] uppercase text-[#595F56]">
                        <th scope="col" className="py-2 px-4">
                          Recalled Historical Fact
                        </th>
                        <th scope="col" className="py-2 px-3 whitespace-nowrap">
                          Stateless
                        </th>
                        <th scope="col" className="py-2 px-3 whitespace-nowrap">
                          With Hindsight
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DDE0D7]">
                      {comparison.signalComparison.map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 px-4 text-[#171916]">{row.fact}</td>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {row.statelessStatus === "complete" || row.presentInStateless ? (
                              <span className="text-[#1D6644]">Complete</span>
                            ) : row.statelessStatus === "partial" ? (
                              <span className="text-[#7E4F0E]">Partial</span>
                            ) : row.statelessStatus === "contradictory" ? (
                              <span className="text-[#A13730] font-semibold">Contradictory</span>
                            ) : (
                              <span className="text-[#A13730] font-semibold">Missed</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                            {row.memoryStatus === "complete" || row.presentInMemory ? (
                              <span className="text-[#1D6644] font-semibold">Complete</span>
                            ) : row.memoryStatus === "partial" ? (
                              <span className="text-[#7E4F0E] font-semibold">Partial</span>
                            ) : row.memoryStatus === "contradictory" ? (
                              <span className="text-[#A13730] font-semibold">Contradictory</span>
                            ) : (
                              <span className="text-[#595F56]">Missed</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Retrieved Evidence */}
            <div className="border border-[#DDE0D7] bg-[#F7F7F2] p-4 rounded-xs space-y-2">
              <h3 className="text-xs font-semibold flex items-center gap-1.5">
                <Brain className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Actual Recalled Memories from {comparison.withMemory.bankId} (
                  {comparison.recall.memories.length})
                </span>
              </h3>
              {comparison.recall.memories.length === 0 ? (
                <p className="text-xs text-[#595F56]">
                  No prior memories were returned from Hindsight recall for this deal.
                </p>
              ) : (
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {comparison.recall.memories.map((mem) => (
                    <li
                      key={mem.id}
                      className="border border-[#DDE0D7] bg-white p-3 rounded-xs text-xs space-y-1"
                    >
                      <p className="text-[#171916]">{mem.text}</p>
                      <p className="font-mono text-[10px] text-[#595F56]">
                        {mem.type ?? "fact"} • {mem.documentId ?? "bank"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : (
          <div className="p-6 text-xs text-[#595F56]">
            Select a deal (such as <strong>Helios Grid Analytics</strong>) and click{" "}
            <strong>Run Live Before / After Comparison</strong> to execute both isolated
            and memory-grounded Hindsight <code className="font-mono">reflect()</code>{" "}
            workflows side-by-side.
          </div>
        )}
      </section>

      {/* FIVE SALES INTELLIGENCE TOOLS */}
      <section className="border border-[#DDE0D7] bg-white rounded-xs">
        <div className="px-5 py-4 border-b border-[#DDE0D7]">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#171916]" aria-hidden="true" />
            <h2 className="text-base font-semibold">Memory-Grounded Sales Intelligence Tools</h2>
          </div>
          <p className="mt-0.5 text-xs text-[#595F56]">
            Every tool retrieves deal-specific evidence via Hindsight{" "}
            <code className="font-mono">recall()</code> and synthesizes an actionable output
            via <code className="font-mono">reflect()</code>.
          </p>
        </div>

        {/* Accessible Tablist */}
        <div
          role="tablist"
          aria-label="Sales intelligence tools"
          className="flex overflow-x-auto border-b border-[#DDE0D7] bg-[#EAECE5]/45 px-4 gap-1"
        >
          {SALES_TOOLS.map((tool) => {
            const selected = tool.id === activeTool;
            return (
              <button
                key={tool.id}
                type="button"
                role="tab"
                id={`tab-${tool.id}`}
                aria-selected={selected}
                onClick={() => {
                  setActiveTool(tool.id);
                  setToolError(null);
                }}
                className={`relative px-3.5 py-3 text-xs font-medium whitespace-nowrap transition-colors ${
                  selected
                    ? "text-[#171916] font-semibold after:content-[''] after:absolute after:inset-x-0 after:bottom-0 after:border-b-[3px] after:border-[#171916]"
                    : "text-[#595F56] hover:text-[#171916]"
                }`}
              >
                {tool.label}
              </button>
            );
          })}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`tab-${activeTool}`}
          className="p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="flex-1 space-y-2">
              <p className="text-xs text-[#595F56]">{activeToolMeta.description}</p>
              <div>
                <label htmlFor="tool-focus-input" className="block text-xs font-medium mb-1">
                  Optional focus instruction
                </label>
                <input
                  id="tool-focus-input"
                  value={toolFocus}
                  onChange={(e) => setToolFocus(e.target.value)}
                  placeholder="Optional: e.g. Focus on CISO security gates and Q1 budget timing"
                  className="w-full border border-[#DDE0D7] bg-[#F7F7F2] px-3 py-2 text-xs rounded-xs min-h-[38px]"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={handleRunTool}
              disabled={runningTool}
              className="inline-flex items-center justify-center gap-2 border border-[#171916] bg-[#C7F36B] px-4 py-2 text-xs font-semibold rounded-xs hover:bg-[#b8e858] disabled:opacity-60 min-h-[38px] whitespace-nowrap"
            >
              {runningTool ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {runningTool ? "Generating…" : `Run ${activeToolMeta.label}`}
              </span>
            </button>
          </div>

          {toolError && (
            <div
              role="alert"
              className="border border-[#C34B43]/40 bg-[#C34B43]/10 p-3 text-xs text-[#A13730] rounded-xs"
            >
              {toolError}
            </div>
          )}

          {toolOutput && (
            <div className="border-t border-[#DDE0D7] pt-4 space-y-4">
              {toolOutput.noHistoryNotice && (
                <p className="border border-[#9A6314]/35 bg-[#9A6314]/10 p-3 text-xs text-[#7E4F0E] rounded-xs">
                  {toolOutput.noHistoryNotice}
                </p>
              )}

              <div className="border border-[#DDE0D7] bg-[#F7F7F2] p-4 rounded-xs">
                <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#DDE0D7]">
                  <span className="font-mono text-[11px] uppercase tracking-wider font-semibold">
                    {SALES_TOOLS.find((t) => t.id === toolOutput.toolType)?.label} Output
                  </span>
                  <span className="font-mono text-[11px] text-[#595F56]">
                    {toolOutput.recalledMemories.length} recalled •{" "}
                    {toolOutput.basedOnFacts.length} citations
                  </span>
                </div>
                <div className="text-xs text-[#171916] leading-relaxed whitespace-pre-wrap">
                  {toolOutput.answer}
                </div>
              </div>

              {toolOutput.recalledMemories.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#595F56]">
                    Supporting Historical Memories
                  </h3>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {toolOutput.recalledMemories.slice(0, 6).map((m) => (
                      <li
                        key={m.id}
                        className="border border-[#DDE0D7] bg-white p-2.5 text-xs rounded-xs"
                      >
                        <p>{m.text}</p>
                        <p className="mt-1 font-mono text-[10px] text-[#595F56]">
                          {m.documentId ?? m.type ?? "memory"}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Saved Recommendation History */}
      <section className="border border-[#DDE0D7] bg-white rounded-xs">
        <div className="px-5 py-3.5 border-b border-[#DDE0D7] flex items-center justify-between">
          <h2 className="text-sm font-semibold flex items-center gap-1.5">
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>Persisted Recommendation History ({dealRecommendations.length})</span>
          </h2>
          <span className="font-mono text-[11px] text-[#595F56]">
            Stored in SQLite across sessions
          </span>
        </div>
        {dealRecommendations.length === 0 ? (
          <p className="p-5 text-xs text-[#595F56]">
            No persisted recommendations for this deal yet. Run a Before/After comparison
            or any Sales Intelligence tool above.
          </p>
        ) : (
          <ul className="divide-y divide-[#DDE0D7]">
            {dealRecommendations.map((rec) => (
              <li key={rec.id} className="p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold">
                    {TOOL_LABELS[rec.toolType]}
                  </span>
                  <span className="font-mono text-[11px] text-[#595F56]">
                    {rec.recalledEvidence.length} evidence item(s) •{" "}
                    {formatDateTime(rec.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-[#595F56] line-clamp-2">{rec.promptQuery}</p>
                <p className="text-xs text-[#171916] line-clamp-3 whitespace-pre-line">
                  {rec.memoryResponse}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
