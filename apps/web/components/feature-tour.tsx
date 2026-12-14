"use client";

import { QuestionMarkCircledIcon } from "@radix-ui/react-icons";
import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import type {
  ProjectOnboardingFeatureId,
  ProjectOnboardingState,
} from "@kaminoval/domain";

export interface FeatureTourStep {
  description: string;
  id: string;
  placement?: "bottom" | "left" | "right" | "top";
  target: string;
  title: string;
}

type FeatureTourProps = {
  featureId: ProjectOnboardingFeatureId;
  initialState: ProjectOnboardingState;
  projectId: string;
  promptDescription: string;
  steps: FeatureTourStep[];
  title: string;
};

type TourPhase = "idle" | "offer" | "tour";

interface TargetRect {
  height: number;
  left: number;
  top: number;
  width: number;
}

const VIEWPORT_MARGIN = 16;
const TARGET_PADDING = 7;

function targetElement(step: FeatureTourStep) {
  return document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
}

function clamped(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function readReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function FeatureTour({
  featureId,
  initialState,
  projectId,
  promptDescription,
  steps,
  title,
}: FeatureTourProps) {
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [completed, setCompleted] = useState(initialState.completed[featureId]);
  const [dismissedAt, setDismissedAt] = useState(
    initialState.dismissedAt[featureId],
  );
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<TourPhase>("idle");
  const [resolvedSteps, setResolvedSteps] = useState<FeatureTourStep[]>([]);
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);

  const activeStep = resolvedSteps[activeIndex];

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (completed || dismissedAt) {
      return;
    }

    const timeout = window.setTimeout(() => setPhase("offer"), 550);
    return () => window.clearTimeout(timeout);
  }, [completed, dismissedAt]);

  async function persist(action: "complete" | "dismiss" | "reset") {
    try {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(projectId)}/onboarding/${featureId}`,
        {
          body: JSON.stringify({ action }),
          headers: { "Content-Type": "application/json" },
          method: "PATCH",
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        onboarding?: ProjectOnboardingState;
      } | null;

      if (!response.ok || !payload?.onboarding) {
        throw new Error(payload?.error ?? "教程状态保存失败。");
      }

      setCompleted(payload.onboarding.completed[featureId]);
      setDismissedAt(payload.onboarding.dismissedAt[featureId]);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "教程状态保存失败。");
    }
  }

  function startTour() {
    const availableSteps = steps.filter((step) => targetElement(step));

    if (availableSteps.length === 0) {
      setError("当前页面没有可引导的区域，请稍后重试。");
      setPhase("offer");
      return;
    }

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : launcherRef.current;
    setResolvedSteps(availableSteps);
    setActiveIndex(0);
    setError(null);
    setPhase("tour");
  }

  function dismissOffer() {
    setPhase("idle");
    setDismissedAt(new Date().toISOString());
    void persist("dismiss");
  }

  function closeTour() {
    setPhase("idle");
    setTargetRect(null);
    if (!completed) {
      setDismissedAt(new Date().toISOString());
      void persist("dismiss");
    }
    window.requestAnimationFrame(() => {
      previousFocusRef.current?.focus();
    });
  }

  function completeTour() {
    setPhase("idle");
    setTargetRect(null);
    setCompleted(true);
    setDismissedAt(undefined);
    void persist("complete");
    window.requestAnimationFrame(() => launcherRef.current?.focus());
  }

  useLayoutEffect(() => {
    if (phase !== "tour" || !activeStep) {
      return;
    }

    const target = targetElement(activeStep);
    if (!target) {
      const nextIndex = resolvedSteps.findIndex(
        (step, index) => index > activeIndex && targetElement(step),
      );
      if (nextIndex >= 0) {
        setActiveIndex(nextIndex);
      } else {
        completeTour();
      }
      return;
    }

    target.scrollIntoView({
      behavior: readReducedMotion() ? "auto" : "smooth",
      block: "center",
      inline: "center",
    });

    const updatePosition = () => {
      const rect = target.getBoundingClientRect();
      setTargetRect({
        height: rect.height,
        left: rect.left,
        top: rect.top,
        width: rect.width,
      });
    };

    const frame = window.requestAnimationFrame(updatePosition);
    const delayedFrame = window.setTimeout(updatePosition, readReducedMotion() ? 0 : 260);
    const resizeObserver = new ResizeObserver(updatePosition);
    resizeObserver.observe(target);
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(delayedFrame);
      resizeObserver.disconnect();
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [activeIndex, activeStep, phase, resolvedSteps]);

  useEffect(() => {
    if (phase !== "tour") {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cardRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [phase]);

  function keepFocusInside(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.key !== "Tab" || !cardRef.current) {
      return;
    }

    const controls = Array.from(
      cardRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      ),
    );

    if (controls.length === 0) {
      event.preventDefault();
      cardRef.current.focus();
      return;
    }

    const first = controls[0];
    const last = controls.at(-1);

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  const cardStyle = (() => {
    if (!targetRect || !activeStep) {
      return { opacity: 0 } satisfies CSSProperties;
    }

    const cardWidth = Math.min(360, window.innerWidth - VIEWPORT_MARGIN * 2);
    const cardHeight = cardRef.current?.getBoundingClientRect().height ?? 238;
    const gap = 15;
    const placement = activeStep.placement ?? "bottom";
    let left = targetRect.left + targetRect.width / 2 - cardWidth / 2;
    let top = targetRect.top + targetRect.height + gap;

    if (placement === "top") {
      top = targetRect.top - cardHeight - gap;
    } else if (placement === "left") {
      left = targetRect.left - cardWidth - gap;
      top = targetRect.top + targetRect.height / 2 - cardHeight / 2;
    } else if (placement === "right") {
      left = targetRect.left + targetRect.width + gap;
      top = targetRect.top + targetRect.height / 2 - cardHeight / 2;
    }

    return {
      left: clamped(left, VIEWPORT_MARGIN, window.innerWidth - cardWidth - VIEWPORT_MARGIN),
      opacity: 1,
      top: clamped(top, VIEWPORT_MARGIN, window.innerHeight - cardHeight - VIEWPORT_MARGIN),
      width: cardWidth,
    } satisfies CSSProperties;
  })();

  const overlay =
    mounted && phase === "tour" && activeStep
      ? createPortal(
          <div className="kv-feature-tour__layer">
            <div className="kv-feature-tour__scrim" aria-hidden="true" />
            {targetRect ? (
              <div
                className="kv-feature-tour__spotlight"
                aria-hidden="true"
                style={{
                  height: targetRect.height + TARGET_PADDING * 2,
                  left: targetRect.left - TARGET_PADDING,
                  top: targetRect.top - TARGET_PADDING,
                  width: targetRect.width + TARGET_PADDING * 2,
                }}
              />
            ) : null}
            <section
              ref={cardRef}
              aria-label={`${title}：${activeStep.title}`}
              aria-modal="true"
              className="kv-feature-tour__card"
              onKeyDown={keepFocusInside}
              role="dialog"
              style={cardStyle}
              tabIndex={-1}
            >
              <div className="kv-feature-tour__card-head">
                <span>
                  {activeIndex + 1} / {resolvedSteps.length}
                </span>
                <button onClick={closeTour} type="button" aria-label="关闭教程">
                  ×
                </button>
              </div>
              <h2>{activeStep.title}</h2>
              <p>{activeStep.description}</p>
              {error ? <small role="alert">{error}</small> : null}
              <div className="kv-feature-tour__progress" aria-hidden="true">
                <span
                  style={{
                    width: `${((activeIndex + 1) / resolvedSteps.length) * 100}%`,
                  }}
                />
              </div>
              <div className="kv-feature-tour__actions">
                <button
                  disabled={activeIndex === 0}
                  onClick={() => setActiveIndex((index) => Math.max(0, index - 1))}
                  type="button"
                >
                  上一步
                </button>
                <button
                  onClick={() => {
                    if (activeIndex >= resolvedSteps.length - 1) {
                      completeTour();
                    } else {
                      setActiveIndex((index) => index + 1);
                    }
                  }}
                  type="button"
                >
                  {activeIndex >= resolvedSteps.length - 1 ? "完成教程" : "下一步"}
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )
      : null;

  const offer =
    mounted && phase === "offer"
      ? createPortal(
          <section
            aria-label={`${title}首次使用提示`}
            className="kv-feature-tour__offer"
            role="dialog"
          >
            <span className="kv-feature-tour__offer-icon" aria-hidden="true">
              <QuestionMarkCircledIcon />
            </span>
            <div>
              <small>首次来到这里</small>
              <h2>{title}</h2>
              <p>{promptDescription}</p>
              {error ? <span role="alert">{error}</span> : null}
            </div>
            <div className="kv-feature-tour__offer-actions">
              <button onClick={dismissOffer} type="button">
                稍后
              </button>
              <button onClick={startTour} type="button">
                带我看看
              </button>
            </div>
          </section>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={launcherRef}
        aria-label={`启动${title}`}
        className="kv-feature-tour__launcher"
        onClick={startTour}
        type="button"
      >
        <QuestionMarkCircledIcon aria-hidden="true" />
        <span>教程</span>
      </button>
      {offer}
      {overlay}
    </>
  );
}
