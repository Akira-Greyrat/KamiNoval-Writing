import { describe, expect, it } from "vitest";

import { createSubmissionLock } from "./submission-lock";

describe("submission lock", () => {
  it("allows only the first submission until it is released", () => {
    const lock = createSubmissionLock();

    expect(lock.acquire()).toBe(true);
    expect(lock.acquire()).toBe(false);
    expect(lock.isLocked()).toBe(true);
  });

  it("allows a retry after a failed submission releases the lock", () => {
    const lock = createSubmissionLock();

    lock.acquire();
    lock.release();

    expect(lock.acquire()).toBe(true);
  });
});
