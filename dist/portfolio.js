(() => {
  const list = document.querySelector("#projects");
  const projects = [...list.querySelectorAll(".project")];
  const filters = [...document.querySelectorAll("[data-filter]")];
  const layouts = [...document.querySelectorAll("[data-view]")];
  const count = document.querySelector("#project-count");

  // Case view elements
  const caseScreen = document.querySelector("#project-case");
  const casePreview = document.querySelector("#dialog-preview");
  const caseContent = document.querySelector("#dialog-content");
  const caseSide = document.querySelector("#case-side-panel");
  const caseMediaStage = document.querySelector("#case-media-stage");
  const nextProject = document.querySelector("#next-project");
  const closeProject = document.querySelector("#close-project");
  const caseIndexTag = document.querySelector("#case-index-tag");

  const navigation = [...document.querySelectorAll(".site-header nav a")];
  const pageTitle = "Clavin Moras | Software Developer";
  const projectLinks = projects.map((project) => project.querySelector(".project-button"));
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const gallery = createGalleryMotion({ list, projects, controls: document.querySelector(".gallery-nav") });
  const cursor = createMotionCursor();
  const body = createBodyMotion();
  attachPanelScrolling(body);
  createHeroTrail();

  let caseAnimation;
  let returning = false;

  // Add inset peek clone to each project card
  for (const project of projects) {
    const art = project.querySelector(".project-art");
    const preview = document.createElement("div");
    preview.className = "project-peek";
    preview.setAttribute("aria-hidden", "true");
    preview.append(art.cloneNode(true));
    art.after(preview);
  }

  function setPressed(buttons, active) {
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button === active));
    }
  }

  // Filter project buttons
  for (const button of filters) {
    button.addEventListener("click", () => {
      const category = button.dataset.filter;
      setPressed(filters, button);

      let visible = 0;
      for (const project of projects) {
        project.hidden = category !== "all" && project.dataset.category !== category;
        if (!project.hidden) visible += 1;
      }

      count.textContent = visible === 1 ? "1 project" : `${visible} projects`;
      gallery.refresh({ reset: true });
    });
  }

  // View layout buttons: Strip vs Grid
  for (const button of layouts) {
    button.addEventListener("click", () => {
      if (list.dataset.layout === button.dataset.view) return;
      setPressed(layouts, button);
      list.dataset.layout = button.dataset.view;
      gallery.refresh({ reset: true });

      if (!reducedMotion.matches && list.dataset.layout === "grid") {
        projects.filter((project) => !project.hidden).forEach((project, index) => {
          project.animate(
            [{ transform: "translateY(2rem)", opacity: 0 }, { transform: "translateY(0)", opacity: 1 }],
            { duration: portfolioMotion.grid.entryMs, delay: index * portfolioMotion.grid.entryStaggerMs, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
          );
        });
      }
    });
  }

  function isUnmodifiedClick(event) {
    return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
  }

  // Ensure clean start at Hero screen unless visiting a specific deep link or section
  if (location.hash === "#work" || location.hash === "#portfolio" || (!location.hash && !sessionStorage.getItem("visited_session"))) {
    history.replaceState(null, "", "#top");
    sessionStorage.setItem("visited_session", "true");
  }

  let isTransitioning = false;

  // Smooth 1.45s continuous zoom-in / zoom-out transition matching reference video test.mov
  async function transitionHeroToPortfolio(toWork) {
    if (isTransitioning) return;
    const currentScreen = document.documentElement.dataset.screen || "hero";
    if (toWork && currentScreen === "portfolio") return;
    if (!toWork && currentScreen === "hero") return;

    // If intro skip button exists and is visible, dismiss intro cleanly
    const skipBtn = document.querySelector(".intro-skip:not([hidden])");
    if (skipBtn) skipBtn.click();

    isTransitioning = true;
    const html = document.documentElement;
    const heroScreen = document.querySelector(".hero-screen");
    const workScreen = document.querySelector(".work-screen");
    const heroCopy = heroScreen?.querySelector(".hero-stage-title");
    const heroBottom = heroScreen?.querySelector(".hero-bottom");
    const galleryViewport = workScreen?.querySelector(".gallery-viewport");
    const portfolioBar = workScreen?.querySelector(".portfolio-bar, .work-toolbar, .work-heading");
    const galleryFooter = workScreen?.querySelector(".gallery-footer");

    if (reducedMotion.matches) {
      if (toWork) {
        history.pushState(null, "", "#work");
        html.dataset.screen = "portfolio";
      } else {
        history.pushState(null, "", "#top");
        html.dataset.screen = "hero";
      }
      isTransitioning = false;
      renderRoute();
      return;
    }

    if (toWork) {
      // 1. Entering Portfolio from Hero (1.45s continuous cinematic zoom)
      html.classList.add("is-transitioning", "transition-hero-portfolio");
      history.pushState(null, "", "#work");

      // Update nav active indicator immediately
      for (const link of navigation) {
        if (link.dataset.go === "portfolio" || link.getAttribute("href") === "#work") {
          link.setAttribute("aria-current", "page");
        } else {
          link.removeAttribute("aria-current");
        }
      }

      body.recede();

      // Animate Hero Copy out: translates upward and fades smoothly
      const heroCopyAnim = heroCopy?.animate([
        { transform: "translate3d(0, 0, 0)", opacity: 1, filter: "blur(0px)" },
        { transform: "translate3d(0, -100px, 0)", opacity: 0, filter: "blur(10px)" }
      ], {
        duration: 1100,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      // Animate Hero Bottom out
      const heroBottomAnim = heroBottom?.animate([
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
        { opacity: 0, transform: "translate3d(0, 30px, 0)" }
      ], {
        duration: 600,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      // Animate Widescreen Curved Gallery Viewport in (1.45s cubic-bezier(0.16, 1, 0.3, 1))
      // Scales up from depth (0.72) with progressive unblur to full widescreen CRT portal
      const viewportAnim = galleryViewport?.animate([
        { transform: "scale(1.4) translate3d(0, 0, 0)", filter: "blur(20px) brightness(0.2)", opacity: 0 },
        { transform: "scale(1) translate3d(0, 0, 0)", filter: "blur(0px) brightness(1)", opacity: 1 }
      ], {
        duration: 1450,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      // Stagger in compact portfolio bar and footer caption
      const barAnim = portfolioBar?.animate([
        { transform: "translate3d(0, -15px, 0)", opacity: 0 },
        { transform: "translate3d(0, 0, 0)", opacity: 1 }
      ], {
        duration: 850,
        delay: 450,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      const footerAnim = galleryFooter?.animate([
        { transform: "translate3d(0, 15px, 0)", opacity: 0 },
        { transform: "translate3d(0, 0, 0)", opacity: 1 }
      ], {
        duration: 850,
        delay: 550,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      await Promise.all([
        viewportAnim?.finished.catch(() => {}),
        heroCopyAnim?.finished.catch(() => {}),
        heroBottomAnim?.finished.catch(() => {}),
        barAnim?.finished.catch(() => {}),
        footerAnim?.finished.catch(() => {})
      ]);

      html.dataset.screen = "portfolio";
      html.classList.remove("is-transitioning", "transition-hero-portfolio");

      heroCopyAnim?.cancel();
      heroBottomAnim?.cancel();
      viewportAnim?.cancel();
      barAnim?.cancel();
      footerAnim?.cancel();

      isTransitioning = false;
      renderRoute();
      // Refresh gallery after transition completes
      setTimeout(() => gallery.refresh({ reset: false }), 0);
    } else {
      // 2. Returning to Hero from Portfolio
      html.classList.add("is-transitioning", "transition-portfolio-hero");
      history.pushState(null, "", "#top");

      for (const link of navigation) {
        if (link.getAttribute("href") === "#top") {
          link.setAttribute("aria-current", "page");
        } else {
          link.removeAttribute("aria-current");
        }
      }

      const viewportAnim = galleryViewport?.animate([
        { transform: "scale(1) translate3d(0, 0, 0)", filter: "blur(0px) brightness(1)", opacity: 1 },
        { transform: "scale(0.72) translate3d(0, 45px, 0)", filter: "blur(10px) brightness(0.6)", opacity: 0 }
      ], {
        duration: 950,
        easing: "cubic-bezier(0.4, 0, 0.2, 1)",
        fill: "forwards"
      });

      const barAnim = portfolioBar?.animate([
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
        { opacity: 0, transform: "translate3d(0, -15px, 0)" }
      ], {
        duration: 400,
        easing: "ease",
        fill: "forwards"
      });

      const heroCopyAnim = heroCopy?.animate([
        { transform: "translate3d(0, -40px, 0)", opacity: 0 },
        { transform: "translate3d(0, 0, 0)", opacity: 1 }
      ], {
        duration: 900,
        delay: 150,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      const heroBottomAnim = heroBottom?.animate([
        { opacity: 0, transform: "translate3d(0, 15px, 0)" },
        { opacity: 1, transform: "translate3d(0, 0, 0)" }
      ], {
        duration: 650,
        delay: 350,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      await Promise.all([
        viewportAnim?.finished.catch(() => {}),
        heroCopyAnim?.finished.catch(() => {}),
        heroBottomAnim?.finished.catch(() => {})
      ]);

      html.dataset.screen = "hero";
      html.classList.remove("is-transitioning", "transition-portfolio-hero");

      viewportAnim?.cancel();
      heroCopyAnim?.cancel();
      heroBottomAnim?.cancel();

      isTransitioning = false;
      renderRoute();
    }
  }
  window.transitionHeroToPortfolio = transitionHeroToPortfolio;

  // Cinematic Transition between Hero and About
  let isAboutTransitioning = false;
  async function transitionHeroToAbout(entering = true) {
    if (reducedMotion.matches) {
      document.documentElement.dataset.screen = entering ? "about" : "hero";
      renderRoute(false);
      return;
    }
    if (isAboutTransitioning) return;
    isAboutTransitioning = true;

    const html = document.documentElement;
    const heroTitle = document.querySelector("#hero-title");
    const heroBottom = document.querySelector(".hero-bottom");
    const aboutPanel = document.querySelector(".about-sweep-panel");
    const aboutPortrait = document.querySelector(".about-portrait-img");
    const backdropImg = document.querySelector(".backdrop-img");

    if (entering) {
      html.classList.add("is-transitioning", "transition-hero-about");
      if (location.hash !== "#about") {
        history.pushState(null, "", "#about");
      }

      // 1. Hero text animates out smoothly
      const heroTitleAnim = heroTitle?.animate([
        { transform: "translate3d(0, 0, 0)", opacity: 1, filter: "blur(0px)" },
        { transform: "translate3d(0, -50px, 0)", opacity: 0, filter: "blur(8px)" }
      ], {
        duration: 750,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      const heroBottomAnim = heroBottom?.animate([
        { transform: "translate3d(0, 0, 0)", opacity: 1 },
        { transform: "translate3d(0, 30px, 0)", opacity: 0 }
      ], {
        duration: 550,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      // 2. Camera push on body portrait (scale 1 -> 1.14 framing Clavin on left)
      const bodyPushAnim = backdropImg?.animate([
        { transform: "scale(1) translate3d(0, 0, 0)" },
        { transform: "scale(1.14) translate3d(-2.5vw, 1.5vh, 0)" }
      ], {
        duration: 1400,
        easing: "cubic-bezier(0.25, 1, 0.35, 1)",
        fill: "forwards"
      });

      // 3. Set screen to about so about screen elements are rendered
      html.dataset.screen = "about";

      // 4. Cream sweep panel sweeps in simultaneously over 1.4s (sweepAt: 0, duration: 1.4s)
      const panelAnim = aboutPanel?.animate([
        { transform: "translateX(102%)" },
        { transform: "translateX(0%)" }
      ], {
        duration: 1400,
        easing: "cubic-bezier(0.25, 1, 0.35, 1)",
        fill: "forwards"
      });

      const portraitAnim = aboutPortrait?.animate([
        { transform: "scale(1.10)", opacity: 0.85 },
        { transform: "scale(1.0)", opacity: 1 }
      ], {
        duration: 1400,
        easing: "cubic-bezier(0.25, 1, 0.35, 1)",
        fill: "forwards"
      });

      // 5. At t = 1000ms (textAt: 1.0s), trigger odometer count-up
      setTimeout(() => {
        if (html.dataset.screen === "about") {
          window.triggerOdometer?.();
        }
      }, 1000);

      await Promise.all([
        panelAnim?.finished.catch(() => {}),
        bodyPushAnim?.finished.catch(() => {}),
        heroTitleAnim?.finished.catch(() => {})
      ]);

      html.classList.remove("is-transitioning", "transition-hero-about");
      heroTitleAnim?.cancel();
      heroBottomAnim?.cancel();
      panelAnim?.cancel();
      portraitAnim?.cancel();
      bodyPushAnim?.cancel();

      isAboutTransitioning = false;
      renderRoute();
    } else {
      // Returning to Hero from About
      html.classList.add("is-transitioning", "transition-about-hero");
      if (location.hash !== "#top" && location.hash !== "") {
        history.pushState(null, "", "#top");
      }

      const panelAnim = aboutPanel?.animate([
        { transform: "translateX(0%)" },
        { transform: "translateX(102%)" }
      ], {
        duration: 850,
        easing: "cubic-bezier(0.4, 0, 0.2, 1)",
        fill: "forwards"
      });

      const bodyPushAnim = backdropImg?.animate([
        { transform: "scale(1.14) translate3d(-2.5vw, 1.5vh, 0)" },
        { transform: "scale(1) translate3d(0, 0, 0)" }
      ], {
        duration: 900,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      const heroTitleAnim = heroTitle?.animate([
        { transform: "translate3d(0, -50px, 0)", opacity: 0, filter: "blur(8px)" },
        { transform: "translate3d(0, 0, 0)", opacity: 1, filter: "blur(0px)" }
      ], {
        duration: 850,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      const heroBottomAnim = heroBottom?.animate([
        { transform: "translate3d(0, 30px, 0)", opacity: 0 },
        { transform: "translate3d(0, 0, 0)", opacity: 1 }
      ], {
        duration: 850,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      await Promise.all([
        panelAnim?.finished.catch(() => {}),
        bodyPushAnim?.finished.catch(() => {}),
        heroTitleAnim?.finished.catch(() => {})
      ]);

      html.dataset.screen = "hero";
      html.classList.remove("is-transitioning", "transition-about-hero");

      panelAnim?.cancel();
      bodyPushAnim?.cancel();
      heroTitleAnim?.cancel();
      heroBottomAnim?.cancel();

      isAboutTransitioning = false;
      renderRoute();
    }
  }
  window.transitionHeroToAbout = transitionHeroToAbout;

  // Central Section Navigation Router
  function navigateSection(hash, moveFocus = false) {
    const currentScreen = document.documentElement.dataset.screen || "hero";

    // Smooth transition from hero to work
    if (currentScreen === "hero" && (hash === "#work" || hash === "#portfolio")) {
      transitionHeroToPortfolio(true);
      return;
    }

    // Smooth transition from work to hero
    if (currentScreen === "portfolio" && (hash === "#top" || hash === "" || hash === "#")) {
      transitionHeroToPortfolio(false);
      return;
    }

    // Smooth transition from hero to about
    if (currentScreen === "hero" && hash === "#about") {
      transitionHeroToAbout(true);
      return;
    }

    // Smooth transition from about to hero
    if (currentScreen === "about" && (hash === "#top" || hash === "" || hash === "#")) {
      transitionHeroToAbout(false);
      return;
    }

    // If intro skip button exists and is visible, dismiss intro cleanly
    const skipBtn = document.querySelector(".intro-skip:not([hidden])");
    if (skipBtn) skipBtn.click();

    if (location.hash !== hash) {
      history.pushState(null, "", hash || "#top");
    }
    renderRoute(moveFocus);
  }
  window.navigateSection = navigateSection;

  function renderRoute(moveFocus = false, initial = false) {
    const currentHash = location.hash || "#top";
    const projectIndex = projectLinks.findIndex((link) => link.hash === currentHash);
    const inProject = projectIndex !== -1;

    let targetScreen = "hero";
    if (inProject) {
      targetScreen = "case";
    } else if (currentHash === "#work" || currentHash === "#portfolio") {
      targetScreen = "portfolio";
    } else if (currentHash === "#about") {
      targetScreen = "about";
    } else if (currentHash === "#contact" || currentHash === "#contacts") {
      targetScreen = "contacts";
    } else {
      targetScreen = "hero";
    }

    function revealAbout() {
      window.triggerOdometer?.();
      if (moveFocus) {
        const heading = document.querySelector("#about-title");
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    }

    document.documentElement.dataset.screen = targetScreen;
    const filmPending = body.route({ initial, revealAbout });

    // Update nav active indicator
    const navHash = inProject ? "#work" : (targetScreen === "hero" ? "#top" : currentHash);
    for (const link of navigation) {
      if (link.getAttribute("href") === navHash || (navHash === "#work" && link.dataset.go === "portfolio") || (navHash === "#about" && link.dataset.go === "about") || (navHash === "#contact" && link.dataset.go === "contacts")) {
        link.setAttribute("aria-current", "page");
      } else {
        link.removeAttribute("aria-current");
      }
    }

    if (targetScreen === "about" && !filmPending) revealAbout();

    if (inProject) {
      showCase(projectIndex, moveFocus);
    } else {
      if (caseScreen) {
        caseScreen.hidden = true;
      }
      document.title = pageTitle;
    }
  }

  function showCase(index, moveFocus = false) {
    const project = projects[index];
    if (!project) return;
    cursor.hide();
    caseScreen.hidden = false;

    const following = projectLinks[(index + 1) % projects.length];
    const details = project.querySelector(".project-details");
    const rawTitle = details.content.querySelector("h2")?.textContent || "Project";
    const artClone = project.querySelector(".project-art").cloneNode(true);

    // Build rich multi-screen showcase in the scrollable left media area
    casePreview.replaceChildren();
    casePreview.appendChild(artClone);

    // Additional mockups for rich vertical scrolling experience
    const extraView = document.createElement("div");
    extraView.className = "case-extra-screens";
    extraView.style.cssText = "display: flex; flex-direction: column; gap: 2.5rem; margin-top: 2.5rem; width: 100%;";
    
    const screen2 = artClone.cloneNode(true);
    screen2.style.filter = "contrast(1.05) brightness(0.96)";
    const screen3 = artClone.cloneNode(true);
    screen3.style.transform = "scale(0.97)";
    
    extraView.appendChild(screen2);
    extraView.appendChild(screen3);
    casePreview.appendChild(extraView);

    caseContent.replaceChildren(details.content.cloneNode(true));
    const titleEl = caseContent.querySelector("h2");

    nextProject.href = following.hash;
    const nextStrong = nextProject.querySelector(".next-title");
    if (nextStrong) {
      nextStrong.textContent = following.querySelector(".project-caption strong")?.textContent || "Next";
    }

    if (caseIndexTag) {
      caseIndexTag.textContent = `0${index + 1} / 0${projects.length}`;
    }

    document.title = `${rawTitle} | Clavin Moras`;

    if (moveFocus && titleEl) {
      titleEl.tabIndex = -1;
      titleEl.focus({ preventScroll: true });
    }

    if (caseMediaStage) {
      caseMediaStage.scrollTop = 0;
    }

    // Animate side panel slide in with quartic power3.out curve matching 0.910s measurement
    if (!reducedMotion.matches && caseSide) {
      caseAnimation?.cancel();
      const slideFrames = Array.from({ length: 45 }, (_, step) => {
        const factor = (1 - step / 44) ** 4;
        return { transform: `translateX(${factor * 100}%)` };
      });
      caseAnimation = caseSide.animate(slideFrames, {
        duration: portfolioMotion.case.panelMs / portfolioMotion.case.timelineSpeed,
        fill: "forwards"
      });
    }
  }

  // Next Project click
  nextProject.addEventListener("click", (event) => {
    if (!isUnmodifiedClick(event)) return;
    event.preventDefault();
    history.pushState(null, "", nextProject.hash);
    renderRoute(true);
  });

  // Return to work / Back button
  async function returnToWork() {
    if (returning) return;
    returning = true;

    if (!reducedMotion.matches && caseSide) {
      const exitAnimation = caseSide.animate(
        [{ transform: "translateX(0)" }, { transform: "translateX(102%)" }],
        { duration: 450, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" }
      );
      await exitAnimation.finished.catch(() => {});
    }

    returning = false;
    history.pushState(null, "", "#work");
    renderRoute();
  }

  closeProject.addEventListener("click", (event) => {
    event.preventDefault();
    returnToWork();
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.documentElement.dataset.screen === "case") {
      event.preventDefault();
      returnToWork();
    }
  });

  // Project card button click -> Open Case
  for (const link of projectLinks) {
    link.addEventListener("click", (event) => {
      if (!isUnmodifiedClick(event)) return;
      event.preventDefault();
      history.pushState(null, "", link.hash);
      renderRoute(true);
    });
  }

  // Header and navigation link clicks
  for (const link of document.querySelectorAll('.site-header a[href^="#"], .hero-work-link, .brand-group a[href^="#"]')) {
    link.addEventListener("click", (event) => {
      if (!isUnmodifiedClick(event)) return;
      event.preventDefault();
      navigateSection(link.getAttribute("href"), event.detail === 0);
    });
  }

  window.addEventListener("hashchange", () => {
    const newHash = location.hash || "#top";
    const currentScreen = document.documentElement.dataset.screen || "hero";
    if (currentScreen === "hero" && (newHash === "#work" || newHash === "#portfolio")) {
      transitionHeroToPortfolio(true);
    } else if (currentScreen === "portfolio" && (newHash === "#top" || newHash === "" || newHash === "#")) {
      transitionHeroToPortfolio(false);
    } else if (currentScreen === "hero" && newHash === "#about") {
      transitionHeroToAbout(true);
    } else if (currentScreen === "about" && (newHash === "#top" || newHash === "" || newHash === "#")) {
      transitionHeroToAbout(false);
    } else {
      renderRoute();
    }
  });

  renderRoute(false, true);
})();
