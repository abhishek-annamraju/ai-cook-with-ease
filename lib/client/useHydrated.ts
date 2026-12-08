"use client";
import { useSyncExternalStore } from "react";

const noop = () => () => {};
/** false during SSR and the hydration render, true afterwards — for device-only values (time, localStorage). */
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);
