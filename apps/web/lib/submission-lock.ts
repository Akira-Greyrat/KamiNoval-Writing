export interface SubmissionLock {
  acquire(): boolean;
  isLocked(): boolean;
  release(): void;
}

export function createSubmissionLock(): SubmissionLock {
  let locked = false;

  return {
    acquire() {
      if (locked) return false;
      locked = true;
      return true;
    },
    isLocked() {
      return locked;
    },
    release() {
      locked = false;
    },
  };
}
