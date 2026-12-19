"use client";

import { useState } from "react";
import { Brain, Check, Copy, User } from "lucide-react";
import type { ChatMessageRecord } from "@/types/memory";
import { formatDateTime } from "@/lib/utils/format";

export function ChatMessage({ message }: { message: ChatMessageRecord }) {
  const [copied, setCopied] = useState(false);
  const [showEvidence, setShowEvidence] = useState(false);
  const isUser = message.role === "user";

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard permissions error
    }
  }

  return (
    <article
      className={`border rounded-xs p-3.5 space-y-2 ${
        isUser
          ? "border-[#DDE0D7] bg-[#EAECE5]/55 ml-4 sm:ml-10"
          : "border-[#171916]/25 bg-white mr-2 sm:mr-6"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#595F56]">
          {isUser ? (
            <>
              <User className="h-3.5 w-3.5 text-[#171916]" aria-hidden="true" />
              <span className="font-semibold text-[#171916]">Sales Rep</span>
            </>
          ) : (
            <>
              <Brain className="h-3.5 w-3.5 text-[#237A52]" aria-hidden="true" />
              <span className="font-semibold text-[#171916]">DealPulse Agent</span>
              {message.providerName && (
                <span className="border border-[#DDE0D7] bg-[#F7F7F2] px-1.5 py-0.5 text-[10px] rounded-xs">
                  {message.providerName}
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-[#595F56]">
            {formatDateTime(message.createdAt)}
          </span>
          {!isUser && (
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy response"
              className="inline-flex items-center gap-1 border border-[#DDE0D7] bg-[#F7F7F2] px-2 py-0.5 text-[11px] rounded-xs hover:bg-[#EAECE5]"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-[#237A52]" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="text-xs sm:text-[13px] text-[#171916] leading-relaxed whitespace-pre-wrap">
        {message.content}
      </div>

      {isUser && message.status === "failed" && (
        <p className="font-mono text-[10px] text-[#A13730] border-t border-[#C34B43]/25 pt-1.5">
          Generation failed{message.errorMessage ? `: ${message.errorMessage}` : "."}
        </p>
      )}

      {!isUser && message.recalledEvidence.length > 0 && (
        <div className="pt-2 border-t border-[#DDE0D7]">
          <button
            type="button"
            onClick={() => setShowEvidence((v) => !v)}
            aria-expanded={showEvidence}
            className="font-mono text-[11px] text-[#1D6644] underline underline-offset-2"
          >
            {showEvidence
              ? `Hide ${message.recalledEvidence.length} recalled memory citation(s)`
              : `Grounded in ${message.recalledEvidence.length} recalled memory fact(s) — inspect`}
          </button>

          {showEvidence && (
            <ul className="mt-2 space-y-1.5">
              {message.recalledEvidence.map((item) => (
                <li
                  key={item.id}
                  className="border border-[#DDE0D7] bg-[#F7F7F2] p-2 rounded-xs text-[11px] space-y-0.5"
                >
                  <p className="text-[#171916]">{item.text}</p>
                  <p className="font-mono text-[10px] text-[#595F56]">
                    {item.documentId ? `source: ${item.documentId}` : "bank memory"}
                    {item.type ? ` • ${item.type}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
