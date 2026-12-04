import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useApiResource } from "./useApiResource";

/**
 * Request cancellation (frontend performance Phase 1): a new run aborts
 * the previous in-flight request, and a cancelled request never becomes
 * an error state.
 */
describe("useApiResource cancellation", () => {
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  it("passes an AbortSignal and aborts the previous request on refetch", async () => {
    const signals = [];
    const fetcher = vi.fn((signal) => {
      signals.push(signal);
      return Promise.resolve("data");
    });
    const { rerender } = renderHook(
      ({ dep }) => useApiResource((signal) => fetcher(signal), [dep]),
      { initialProps: { dep: 0 } }
    );
    await act(async () => {});
    expect(signals).toHaveLength(1);
    expect(signals[0]).toBeInstanceOf(AbortSignal);

    await act(async () => {
      rerender({ dep: 1 });
      await sleep(0);
    });
    expect(signals).toHaveLength(2);
    expect(signals[0].aborted).toBe(true);
    expect(signals[1].aborted).toBe(false);
  });

  it("a cancelled request never sets the error state", async () => {
    const fetcher = vi.fn(
      () =>
        new Promise((_, reject) => {
          setTimeout(
            () => reject(Object.assign(new Error("canceled"), { code: "ERR_CANCELED" })),
            5
          );
        })
    );
    const { result, rerender } = renderHook(
      ({ dep }) => useApiResource((signal) => fetcher(signal), [dep]),
      { initialProps: { dep: 0 } }
    );
    await act(async () => {
      rerender({ dep: 1 }); // aborts run 1 before it rejects
      await sleep(20);
    });
    expect(result.current.error).toBeNull();
  });

  it("aborts on unmount", async () => {
    const signals = [];
    const fetcher = vi.fn((signal) => {
      signals.push(signal);
      return new Promise(() => {});
    });
    const { unmount } = renderHook(() => useApiResource((signal) => fetcher(signal), []));
    await act(async () => {});
    unmount();
    expect(signals[0].aborted).toBe(true);
  });
});
