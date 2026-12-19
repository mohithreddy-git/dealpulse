"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  Database,
  GitCompare,
  Settings,
} from "lucide-react";
import { DealPulseWordmark } from "@/components/layout/wordmark";
import { DealSelector } from "@/components/workspace/deal-selector";
import { WorkspaceMemoryInspector } from "@/components/workspace/memory-inspector";
import { SalesChat } from "@/components/workspace/sales-chat";
import type { DealWithStats } from "@/types/deal";
import type { Interaction, InteractionType } from "@/types/interaction";
import type {
  ChatMessageRecord,
  HindsightHealthStatus,
  MemoryOperation,
  RecalledEntity,
  RecalledMemoryItem,
} from "@/types/memory";

export function ChatWorkspace({
  initialDeals,
  initialDealId,
  initialInteractions,
  initialOperations,
  initialMessages,
  initialHealth,
}: {
  initialDeals: DealWithStats[];
  initialDealId: string;
  initialInteractions: Interaction[];
  initialOperations: MemoryOperation[];
  initialMessages: ChatMessageRecord[];
  initialHealth: HindsightHealthStatus;
}) {
  const router = useRouter();

  const [deals, setDeals] = useState<DealWithStats[]>(initialDeals);
  const [selectedDealId, setSelectedDealId] = useState(initialDealId);
  const [interactions, setInteractions] =
    useState<Interaction[]>(initialInteractions);
  const [operations, setOperations] =
    useState<MemoryOperation[]>(initialOperations);
  const [messages, setMessages] = useState<ChatMessageRecord[]>(initialMessages);
  const [health, setHealth] = useState<HindsightHealthStatus>(initialHealth);

  const [recalledMemories, setRecalledMemories] = useState<RecalledMemoryItem[]>([]);
  const [recalledEntities, setRecalledEntities] = useState<RecalledEntity[]>([]);
  const [lastRecallQuery, setLastRecallQuery] = useState<string | null>(null);
  const [recalling, setRecalling] = useState(false);
  const [recallError, setRecallError] = useState<string | null>(null);

  const [sendingChat, setSendingChat] = useState(false);
  const [savingInteraction, setSavingInteraction] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{
    kind: "success" | "warning" | "error";
    text: string;
  } | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const currentDeal = deals.find((d) => d.id === selectedDealId) ?? null;

  async function refreshDealInspector(dealId: string) {
    const [dealsRes, dealRes, opsRes, chatRes, healthRes] = await Promise.all([
      fetch("/api/deals"),
      fetch(`/api/deals/${dealId}`),
      fetch(`/api/memory/operations?dealId=${encodeURIComponent(dealId)}&limit=30`),
      fetch(`/api/chat?dealId=${encodeURIComponent(dealId)}`),
      fetch("/api/health"),
    ]);

    if (dealsRes.ok) {
      const d = await dealsRes.json();
      setDeals(d.deals ?? []);
    }
    if (dealRes.ok) {
      const detail = await dealRes.json();
      setInteractions(detail.interactions ?? []);
    }
    if (opsRes.ok) {
      const ops = await opsRes.json();
      setOperations(ops.operations ?? []);
    }
    if (chatRes.ok) {
      const chat = await chatRes.json();
      setMessages(chat.messages ?? []);
    }
    if (healthRes.ok) {
      const h = await healthRes.json();
      if (h.hindsight) setHealth(h.hindsight);
    }
  }

  async function handleSelectDeal(nextDealId: string) {
    setSelectedDealId(nextDealId);
    setRecalledMemories([]);
    setRecalledEntities([]);
    setLastRecallQuery(null);
    setRecallError(null);
    setChatError(null);
    if (!nextDealId) return;
    await refreshDealInspector(nextDealId);
    router.replace(`/workspace?dealId=${encodeURIComponent(nextDealId)}`, {
      scroll: false,
    });
  }

  async function handleDealCreated(newDealId: string) {
    await handleSelectDeal(newDealId);
    setStatusNotice({
      kind: "success",
      text: "New deal created with dedicated Hindsight bank.",
    });
  }

  async function handleSeedAndSync() {
    setSeeding(true);
    setStatusNotice(null);
    try {
      const res = await fetch("/api/memory/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ syncToHindsight: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusNotice({ kind: "error", text: data.error || "Seed failed." });
        return;
      }
      const r = data.report;
      const targetDeal = selectedDealId || "deal-helios-grid";
      setSelectedDealId(targetDeal);
      await refreshDealInspector(targetDeal);

      if (!r.hindsightConfigured) {
        setStatusNotice({
          kind: "warning",
          text: `Sample deals ready locally (${r.skippedSyncCount} interactions pending Hindsight key in .env.local).`,
        });
      } else if (r.failedCount > 0) {
        setStatusNotice({
          kind: "warning",
          text: `Retained ${r.retainedCount} interaction(s); ${r.failedCount} failed.`,
        });
      } else {
        setStatusNotice({
          kind: "success",
          text: `Retained ${r.retainedCount} sample interaction(s) in Hindsight.`,
        });
      }
    } catch (err) {
      setStatusNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setSeeding(false);
    }
  }

  async function handleSendChat(message: string): Promise<boolean> {
    if (!selectedDealId) return false;
    setSendingChat(true);
    setChatError(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dealId: selectedDealId, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error || "Sales assistant request failed.");
        await refreshDealInspector(selectedDealId);
        return false;
      }
      setRecalledMemories(data.memoryEvidence ?? []);
      setRecalledEntities(data.entities ?? []);
      setLastRecallQuery(message);
      await refreshDealInspector(selectedDealId);
      return true;
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Network error.");
      return false;
    } finally {
      setSendingChat(false);
    }
  }

  async function handleLogInteraction(payload: {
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
  }): Promise<{ retained: boolean }> {
    setSavingInteraction(true);
    setStatusNotice(null);
    try {
      const res = await fetch("/api/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, syncToHindsight: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusNotice({
          kind: "error",
          text: data.error || "Could not save interaction.",
        });
        return { retained: false };
      }

      const retained = Boolean(data.hindsight?.retained);
      const accepted = Boolean(data.hindsight?.accepted);
      await refreshDealInspector(payload.dealId);

      if (retained) {
        setStatusNotice({
          kind: "success",
          text: `Saved interaction and confirmed Hindsight retention in ${data.hindsight.bankId}.`,
        });
      } else if (accepted) {
        setStatusNotice({
          kind: "warning",
          text: `Saved interaction and queued async Hindsight retention in ${data.hindsight.bankId}. Indexing is still pending.`,
        });
      } else {
        setStatusNotice({
          kind: "warning",
          text: `Saved to database, but Hindsight retain failed: ${
            data.hindsight?.error ?? "Unknown error"
          }. Your notes were preserved for retry.`,
        });
      }
      return { retained: retained || accepted };
    } catch (err) {
      setStatusNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Network error.",
      });
      return { retained: false };
    } finally {
      setSavingInteraction(false);
    }
  }

  async function handleRunRecall(query: string) {
    if (!selectedDealId) return;
    setRecalling(true);
    setRecallError(null);
    try {
      const res = await fetch("/api/memory/recall", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dealId: selectedDealId,
          query,
          budget: "mid",
          maxTokens: 2500,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRecallError(data.error || "Recall failed.");
        await refreshDealInspector(selectedDealId);
        return;
      }
      setRecalledMemories(data.memories ?? []);
      setRecalledEntities(data.entities ?? []);
      setLastRecallQuery(query);
      await refreshDealInspector(selectedDealId);
    } catch (err) {
      setRecallError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setRecalling(false);
    }
  }

  async function handleRetryInteraction(interactionId: string) {
    setRetryingId(interactionId);
    setStatusNotice(null);
    try {
      const res = await fetch(`/api/interactions/${interactionId}/retry`, {
        method: "POST",
      });
      const data = await res.json();
      await refreshDealInspector(selectedDealId);
      if (!res.ok) {
        setStatusNotice({
          kind: "error",
          text: data.error || "Retry failed.",
        });
        return;
      }
      setStatusNotice({
        kind: "success",
        text: `Retained interaction in ${data.hindsight.bankId}.`,
      });
    } catch (err) {
      setStatusNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setRetryingId(null);
    }
  }

  async function handleSyncAll() {
    if (!selectedDealId) return;
    setSyncingAll(true);
    setStatusNotice(null);
    try {
      const res = await fetch(`/api/deals/${selectedDealId}/sync`, {
        method: "POST",
      });
      const data = await res.json();
      await refreshDealInspector(selectedDealId);
      if (!res.ok) {
        setStatusNotice({ kind: "error", text: data.error || "Sync failed." });
        return;
      }
      if (data.failed > 0) {
        setStatusNotice({
          kind: "warning",
          text: `Synced ${data.synced} item(s), ${data.failed} failed: ${
            data.errors?.[0]?.error ?? ""
          }`,
        });
      } else {
        setStatusNotice({
          kind: "success",
          text: `All ${data.synced} pending interaction(s) retained in Hindsight.`,
        });
      }
    } catch (err) {
      setStatusNotice({
        kind: "error",
        text: err instanceof Error ? err.message : "Network error.",
      });
    } finally {
      setSyncingAll(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F2] text-[#171916]">
      {/* Compact Application Header */}
      <header className="sticky top-0 z-30 border-b border-[#DDE0D7] bg-[#F7F7F2]/95 backdrop-blur-xs">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 min-h-14 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <DealPulseWordmark href="/" compact />
            <span className="hidden sm:inline text-[#DDE0D7]" aria-hidden="true">
              /
            </span>
            <DealSelector
              deals={deals}
              selectedDealId={selectedDealId}
              onSelectDeal={(id) => void handleSelectDeal(id)}
              onDealCreated={(id) => void handleDealCreated(id)}
            />
          </div>

          <nav aria-label="Workspace controls" className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[11px] rounded-xs ${
                health.reachable
                  ? "border-[#237A52]/35 bg-[#237A52]/10 text-[#1D6644]"
                  : "border-[#9A6314]/35 bg-[#9A6314]/10 text-[#7E4F0E]"
              }`}
            >
              <Activity className="h-3 w-3" aria-hidden="true" />
              <span>
                {health.reachable
                  ? "Hindsight Connected"
                  : health.configured
                    ? "Hindsight Unreachable"
                    : "Key Missing"}
              </span>
            </span>

            {deals.length === 0 ? (
              <button
                type="button"
                onClick={() => void handleSeedAndSync()}
                disabled={seeding}
                className="inline-flex items-center gap-1 border border-[#171916] bg-white px-2.5 py-1 text-xs font-medium rounded-xs hover:bg-[#EAECE5]"
              >
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{seeding ? "Seeding…" : "Seed Sample Deals"}</span>
              </button>
            ) : (
              <Link
                href={
                  selectedDealId
                    ? `/intelligence?dealId=${encodeURIComponent(selectedDealId)}`
                    : "/intelligence"
                }
                className="hidden md:inline-flex items-center gap-1 border border-[#DDE0D7] bg-white px-2.5 py-1 text-xs font-medium rounded-xs hover:bg-[#EAECE5]"
              >
                <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Full Intelligence Suite</span>
              </Link>
            )}

            <Link
              href="/deals"
              className="hidden lg:inline-flex items-center border border-[#DDE0D7] bg-white px-2.5 py-1 text-xs font-medium rounded-xs hover:bg-[#EAECE5]"
            >
              All Deals ({deals.length})
            </Link>

            <Link
              href="/settings"
              aria-label="Settings and system health"
              className="inline-flex items-center gap-1 border border-[#DDE0D7] bg-white px-2.5 py-1 text-xs font-medium rounded-xs hover:bg-[#EAECE5]"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Settings</span>
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Two-Column Chat + Live Memory Inspector */}
      <main
        id="main-content"
        className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-4"
      >
        {statusNotice && (
          <div
            role="status"
            aria-live="polite"
            className={`border px-3.5 py-2 text-xs rounded-xs flex items-center justify-between gap-2 ${
              statusNotice.kind === "success"
                ? "border-[#237A52]/35 bg-[#237A52]/10 text-[#1D6644]"
                : statusNotice.kind === "warning"
                  ? "border-[#9A6314]/35 bg-[#9A6314]/10 text-[#7E4F0E]"
                  : "border-[#C34B43]/40 bg-[#C34B43]/10 text-[#A13730]"
            }`}
          >
            <span>{statusNotice.text}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="font-mono text-[11px] underline"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7">
            <SalesChat
              key={currentDeal?.id ?? "none"}
              deal={currentDeal}
              interactions={interactions}
              messages={messages}
              sendingChat={sendingChat}
              savingInteraction={savingInteraction}
              chatError={chatError}
              onSendChat={handleSendChat}
              onLogInteraction={handleLogInteraction}
              onComparisonComplete={async (memories, query) => {
                setRecalledMemories(memories);
                setLastRecallQuery(query);
                if (selectedDealId) {
                  await refreshDealInspector(selectedDealId);
                }
              }}
            />
          </div>

          <div className="lg:col-span-5">
            <WorkspaceMemoryInspector
              deal={currentDeal}
              interactions={interactions}
              operations={operations}
              recalledMemories={recalledMemories}
              recalledEntities={recalledEntities}
              lastRecallQuery={lastRecallQuery}
              recalling={recalling}
              recallError={recallError}
              retryingId={retryingId}
              syncingAll={syncingAll}
              hindsightConfigured={health.configured}
              hindsightReachable={health.reachable}
              onRunRecall={handleRunRecall}
              onRetryInteraction={handleRetryInteraction}
              onSyncAll={handleSyncAll}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
