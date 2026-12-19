import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  return (
    <main className="min-h-screen flex items-center justify-center bg-[#F7F7F2] px-4">
      <section className="w-full max-w-md border border-[#171916] bg-white p-6 space-y-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[#595F56]">
            DealPulse secure workspace
          </p>
          <h1 className="mt-1 text-2xl font-semibold">Sign in</h1>
        </div>
        <Suspense fallback={<div className="h-32 animate-pulse bg-[#EAECE5]" />}>
          <LoginForm />
        </Suspense>
      </section>
    </main>
  );
}
