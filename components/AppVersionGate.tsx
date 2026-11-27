import React, { useCallback, useEffect, useState } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Download, RefreshCw, ShieldCheck } from "lucide-react";
import { getAppVersionStatus } from "../services/api";
import {
  AppVersionPolicy,
  cacheAppVersionPolicy,
  getCachedRequiredPolicy,
  initializeAppMetadata,
  subscribeToRequiredUpdate,
} from "../services/appVersion";

type GateState =
  | { status: "checking" }
  | { status: "supported" }
  | { status: "optional"; policy: AppVersionPolicy }
  | { status: "required"; policy: AppVersionPolicy };

const openStore = (storeUrl: string) => {
  window.location.assign(storeUrl);
};

function RequiredUpdateScreen({
  policy,
  onRetry,
}: {
  policy: AppVersionPolicy;
  onRetry: () => void;
}) {
  return (
    <main className="fixed inset-0 z-[9999] flex items-center justify-center bg-zinc-950 px-6 text-white">
      <section className="w-full max-w-sm text-center" aria-labelledby="update-title">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-3xl bg-emerald-500/15 text-emerald-400">
          <ShieldCheck size={42} aria-hidden="true" />
        </div>
        <h1 id="update-title" className="text-2xl font-bold tracking-tight">
          Pembaruan diperlukan
        </h1>
        <p className="mt-3 text-sm leading-6 text-zinc-400">
          {policy.message}
        </p>
        <p className="mt-2 text-xs text-zinc-500">
          Versi terbaru: {policy.latestVersionName}
        </p>
        <button
          type="button"
          onClick={() => openStore(policy.storeUrl)}
          className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-4 font-semibold text-zinc-950 transition hover:bg-emerald-400 active:scale-[0.98]"
        >
          <Download size={20} aria-hidden="true" />
          Perbarui di Play Store
        </button>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-medium text-zinc-400 transition hover:text-white"
        >
          <RefreshCw size={16} aria-hidden="true" />
          Coba lagi
        </button>
      </section>
    </main>
  );
}

function OptionalUpdateCard({
  policy,
  onDismiss,
}: {
  policy: AppVersionPolicy;
  onDismiss: () => void;
}) {
  return (
    <aside className="fixed inset-x-4 bottom-24 z-[9000] mx-auto max-w-md rounded-3xl border border-zinc-700 bg-zinc-900 p-5 text-white shadow-2xl">
      <h2 className="font-semibold">Versi baru tersedia</h2>
      <p className="mt-1 text-sm leading-5 text-zinc-400">
        Moriesly {policy.latestVersionName} sudah tersedia di Play Store.
      </p>
      <div className="mt-4 flex gap-3">
        <button
          type="button"
          onClick={onDismiss}
          className="flex-1 rounded-xl px-4 py-3 text-sm font-medium text-zinc-400"
        >
          Nanti
        </button>
        <button
          type="button"
          onClick={() => openStore(policy.storeUrl)}
          className="flex-1 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-zinc-950"
        >
          Perbarui
        </button>
      </div>
    </aside>
  );
}

export default function AppVersionGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const [state, setState] = useState<GateState>({ status: "checking" });

  const checkVersion = useCallback(async () => {
    const app = await initializeAppMetadata();
    if (app.platform !== "android") {
      setState({ status: "supported" });
      return;
    }

    const cachedRequired = getCachedRequiredPolicy(app.versionCode);
    if (cachedRequired) {
      setState({ status: "required", policy: cachedRequired });
    }

    try {
      const policy = await getAppVersionStatus(
        app.platform,
        app.versionCode,
      );
      cacheAppVersionPolicy(policy);
      setState(
        policy.status === "required"
          ? { status: "required", policy }
          : policy.status === "optional"
            ? { status: "optional", policy }
            : { status: "supported" },
      );
    } catch (error) {
      console.warn("Tidak dapat memeriksa versi aplikasi", error);
      if (!cachedRequired) setState({ status: "supported" });
    }
  }, []);

  useEffect(() => {
    void checkVersion();
    const unsubscribeRequired = subscribeToRequiredUpdate((policy) => {
      setState({ status: "required", policy });
    });
    let removeAppStateListener: (() => Promise<void>) | undefined;

    void initializeAppMetadata().then((app) => {
      if (app.platform !== "android") return;
      void CapacitorApp.addListener("appStateChange", ({ isActive }) => {
        if (isActive) void checkVersion();
      }).then((handle) => {
        removeAppStateListener = () => handle.remove();
      });
    });

    return () => {
      unsubscribeRequired();
      void removeAppStateListener?.();
    };
  }, [checkVersion]);

  if (state.status === "checking") {
    return (
      <main className="fixed inset-0 flex items-center justify-center bg-zinc-950 text-emerald-400">
        <RefreshCw className="animate-spin" size={28} aria-label="Memeriksa versi aplikasi" />
      </main>
    );
  }

  if (state.status === "required") {
    return (
      <RequiredUpdateScreen policy={state.policy} onRetry={checkVersion} />
    );
  }

  return (
    <>
      {children}
      {state.status === "optional" ? (
        <OptionalUpdateCard
          policy={state.policy}
          onDismiss={() => setState({ status: "supported" })}
        />
      ) : null}
    </>
  );
}
