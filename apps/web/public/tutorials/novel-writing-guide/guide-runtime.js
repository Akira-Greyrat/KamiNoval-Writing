/*
 * Tutorial-specific interaction and ambient motion.
 * The drifting particle treatment is adapted from Unclecheng-li/AI_Animation
 * (MIT License, 2026) and simplified for a low-contrast, idle-only tutorial background.
 */
(() => {
  function sendKey(key) {
    document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key }));
  }

  function activeSlideIndex() {
    return [...document.querySelectorAll("main.deck > .slide")].findIndex((slide) => slide.classList.contains("is-active"));
  }

  function advanceSlide() {
    const slides = document.querySelectorAll("main.deck > .slide");
    if (activeSlideIndex() === slides.length - 1) {
      sendKey("Home");
      return;
    }
    sendKey("ArrowRight");
  }

  function initClickNavigation() {
    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target || target.closest("a, button, input, textarea, [contenteditable='true'], .interactive-flow")) {
        return;
      }
      if (document.querySelector(".overview.open, .notes-overlay.open")) return;
      advanceSlide();
    });

    document.querySelectorAll("[data-next-slide]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        advanceSlide();
      });
    });
  }

  function initContextMenuNavigation() {
    document.addEventListener("contextmenu", (event) => {
      if (document.querySelector(".overview.open, .notes-overlay.open")) return;
      event.preventDefault();
      if (activeSlideIndex() > 0) sendKey("ArrowLeft");
    });
  }

  function initTutorialProgress() {
    const slides = [...document.querySelectorAll("main.deck > .slide")];
    if (!slides.length) return;

    const progress = document.createElement("div");
    progress.className = "tutorial-progress";
    progress.setAttribute("aria-label", "教程进度");
    progress.innerHTML = '<span class="tutorial-progress__label">教程进度</span><i class="tutorial-progress__track" aria-hidden="true"><b></b></i><em class="tutorial-progress__count"></em>';
    document.body.append(progress);

    const fill = progress.querySelector(".tutorial-progress__track > b");
    const count = progress.querySelector(".tutorial-progress__count");
    const render = () => {
      const activeIndex = Math.max(0, slides.findIndex((slide) => slide.classList.contains("is-active")));
      if (fill instanceof HTMLElement) fill.style.width = `${((activeIndex + 1) / slides.length) * 100}%`;
      if (count instanceof HTMLElement) count.textContent = `${String(activeIndex + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`;
    };

    const observer = new MutationObserver(render);
    slides.forEach((slide) => observer.observe(slide, { attributes: true, attributeFilter: ["class"] }));
    render();
  }

  function initTypewriterTitles() {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const slides = [...document.querySelectorAll("main.deck > .slide")];
    const titleTimers = new WeakMap();
    const characterDelay = 90;

    function splitTextIntoCharacters(container) {
      [...container.childNodes].forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const fragment = document.createDocumentFragment();
          Array.from(node.textContent || "").forEach((character) => {
            const letter = document.createElement("span");
            letter.className = "typewriter-character";
            letter.textContent = character === " " ? "\u00a0" : character;
            fragment.append(letter);
          });
          node.replaceWith(fragment);
          return;
        }

        if (node instanceof HTMLElement && node.tagName !== "BR") {
          splitTextIntoCharacters(node);
        }
      });
    }

    function prepareTitle(title) {
      if (!title.dataset.typewriterSource) {
        title.dataset.typewriterSource = title.innerHTML;
        title.setAttribute("aria-label", title.textContent?.trim() || "");
      }

      title.innerHTML = title.dataset.typewriterSource;
      splitTextIntoCharacters(title);

      const caret = document.createElement("span");
      caret.className = "typewriter-caret";
      caret.setAttribute("aria-hidden", "true");
      const characters = [...title.querySelectorAll(".typewriter-character")];
      if (characters[0]) characters[0].before(caret);
      else title.append(caret);

      return { caret, characters };
    }

    function playTitle(title) {
      if (reducedMotion) return;

      (titleTimers.get(title) || []).forEach((timer) => window.clearTimeout(timer));
      const { caret, characters } = prepareTitle(title);
      title.classList.remove("is-typing");
      void title.offsetWidth;
      title.classList.add("is-typing");

      const timers = characters.map((character, index) => window.setTimeout(() => {
        character.classList.add("is-typed");
        character.after(caret);
        if (index === characters.length - 1) title.classList.remove("is-typing");
      }, index * characterDelay));
      titleTimers.set(title, timers);
    }

    function playActiveSlideTitle() {
      const activeSlide = slides.find((slide) => slide.classList.contains("is-active"));
      const title = activeSlide?.querySelector(".hero-copy h1, .guide-page__heading h2");
      if (title instanceof HTMLElement) playTitle(title);
    }

    const observer = new MutationObserver((records) => {
      if (records.some((record) => (record.target instanceof HTMLElement) && record.target.classList.contains("is-active"))) {
        playActiveSlideTitle();
      }
    });
    slides.forEach((slide) => observer.observe(slide, { attributes: true, attributeFilter: ["class"] }));
    playActiveSlideTitle();
  }

  function initAmbientMotion() {
    const canvas = document.querySelector(".ambient-canvas");
    if (!(canvas instanceof HTMLCanvasElement) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const context = canvas.getContext("2d");
    if (!context) return;
    const particles = Array.from({ length: 24 }, (_, index) => ({
      phase: index * 0.83,
      radius: 1.2 + (index % 4) * 0.55,
      speed: 0.00008 + (index % 5) * 0.000025,
      x: (index * 0.61803398875) % 1,
      y: (index * 0.371) % 1,
    }));

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(window.innerWidth * ratio);
      canvas.height = Math.round(window.innerHeight * ratio);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const render = (time) => {
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      particles.forEach((particle, index) => {
        const wave = Math.sin(time * particle.speed + particle.phase);
        const x = ((particle.x + time * particle.speed * .09) % 1) * window.innerWidth;
        const y = (particle.y + wave * .035) * window.innerHeight;
        context.beginPath();
        context.fillStyle = index % 3 === 0 ? "rgba(185, 115, 57, .19)" : "rgba(109, 122, 94, .16)";
        context.arc(x, y, particle.radius + (wave + 1) * .35, 0, Math.PI * 2);
        context.fill();
      });
      requestAnimationFrame(render);
    };

    resize();
    window.addEventListener("resize", resize);
    requestAnimationFrame(render);
  }

  document.addEventListener("DOMContentLoaded", () => {
    initClickNavigation();
    initContextMenuNavigation();
    initTutorialProgress();
    initTypewriterTitles();
    initAmbientMotion();
  });
})();
