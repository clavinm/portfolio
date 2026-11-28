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
  let entryRect;
  let mediaAnimation;
  let routeVersion = 0;
  let layoutVersion = 0;
  const caseTiming = portfolioMotion.case;
  const narrowCase = matchMedia("(max-width: 900px)");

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

  for (const button of layouts) {
    button.addEventListener("click", async () => {
      const version = ++layoutVersion;
      const view = button.dataset.view;
      setPressed(layouts, button);
      const viewport = list.parentElement;
      viewport.getAnimations().forEach(animation => animation.cancel());
      if (list.dataset.layout === view) return;
      if (!reducedMotion.matches) {
        const departure = viewport.animate([{opacity:1, scale:1}, {opacity:0, scale:.85}], {
          duration:450, easing:"cubic-bezier(.55,0,1,.45)", fill:"both"
        });
        await departure.finished.catch(() => {});
        departure.cancel();
        if (version !== layoutVersion) return;
      }
      list.dataset.layout = view;
      gallery.refresh({reset:true});
      if (reducedMotion.matches) return;
      viewport.animate([{opacity:0},{opacity:1}], {duration:1600, easing:"linear"});
      if (view === "grid") {
        projects.filter(project => !project.hidden).forEach((project,index) => {
          project.animate([{translate:"0 45%", opacity:0}, {translate:"0 0",opacity:1}], {
            duration:portfolioMotion.grid.entryMs,
            delay:Math.floor(index/2)*portfolioMotion.grid.entryStaggerMs, fill:"backwards"
          });
        });
      }
    });
  }

  function isUnmodifiedClick(event) {
    return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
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
        if (location.hash !== "#work") history.pushState(null, "", "#work");
        html.dataset.screen = "portfolio";
      } else {
        if (location.hash !== "#top") history.pushState(null, "", "#top");
        html.dataset.screen = "hero";
      }
      isTransitioning = false;
      renderRoute();
      return;
    }

    if (toWork) {
      // 1. Entering Portfolio from Hero (1.45s continuous cinematic zoom)
      html.classList.add("is-transitioning", "transition-hero-portfolio");
      if (location.hash !== "#work") history.pushState(null, "", "#work");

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

      // Zoom through the selected art first, then resolve the adjoining cards.
      const activeWidth = list.querySelector(".project:not([hidden])").offsetWidth;
      const expansion = galleryViewport.clientWidth / Math.max(1,activeWidth);
      const viewportAnim = galleryViewport.animate([
        {scale:expansion, opacity:0}, {scale:1, opacity:1}
      ], {duration:2000 / portfolioMotion.route.speed, delay:200 / portfolioMotion.route.speed,
        easing:"cubic-bezier(.165,.84,.44,1)", fill:"both"});
      const toolbarTiming = {duration:900 / portfolioMotion.route.speed,
        delay:950 / portfolioMotion.route.speed, fill:"both"};
      const barAnim = portfolioBar.animate([{opacity:0},{opacity:1}],toolbarTiming);
      const footerAnim = galleryFooter.animate([{opacity:0},{opacity:1}],toolbarTiming);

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
      if (location.hash !== "#top") history.pushState(null, "", "#top");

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
        { opacity: 1, translate: "0 0" },
        { opacity: 0, translate: "0 -15px" }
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
      barAnim?.cancel();
      heroCopyAnim?.cancel();
      heroBottomAnim?.cancel();

      isTransitioning = false;
      renderRoute();
    }
  }
  window.transitionHeroToPortfolio = transitionHeroToPortfolio;

  // Cinematic Transition between Hero and About
  let isAboutTransitioning = false;
  let activeHeroExitAnims = [];
  function cancelHeroAboutAnims() {
    for (const anim of activeHeroExitAnims) {
      try { anim?.cancel(); } catch {}
    }
    activeHeroExitAnims = [];
    document.documentElement.classList.remove("transition-hero-about", "transition-about-hero");
    isAboutTransitioning = false;
  }

  async function transitionHeroToAbout(entering = true) {
    if (reducedMotion.matches) {
      const targetHash = entering ? "#about" : "#top";
      if (location.hash !== targetHash) history.pushState(null, "", targetHash);
      document.documentElement.dataset.screen = entering ? "about" : "hero";
      renderRoute(false);
      return;
    }

    const html = document.documentElement;
    const heroTitle = document.querySelector("#hero-title");
    const heroBottom = document.querySelector(".hero-bottom");
    const aboutPanel = document.querySelector(".about-sweep-panel");

    if (entering) {
      cancelHeroAboutAnims();
      // Dismiss intro if active
      const skipBtn = document.querySelector(".intro-skip:not([hidden])");
      if (skipBtn) skipBtn.click();

      html.classList.add("is-transitioning", "transition-hero-about");
      if (location.hash !== "#about") {
        history.pushState(null, "", "#about");
      }

      // 1. Hero text glides/fades out smoothly during the 300ms film fade-in
      const heroTitleAnim = heroTitle?.animate([
        { transform: "translate3d(0, 0, 0)", opacity: 1, filter: "blur(0px)" },
        { transform: "translate3d(0, -48px, 0)", opacity: 0, filter: "blur(8px)" }
      ], {
        duration: 550,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      const heroBottomAnim = heroBottom?.animate([
        { transform: "translate3d(0, 0, 0)", opacity: 1 },
        { transform: "translate3d(0, 24px, 0)", opacity: 0 }
      ], {
        duration: 420,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      activeHeroExitAnims = [heroTitleAnim, heroBottomAnim];

      // 2. Switch route immediately so body.route() launches the synced sitting video
      renderRoute(true);

      await Promise.all([
        heroTitleAnim?.finished.catch(() => {}),
        heroBottomAnim?.finished.catch(() => {})
      ]);
      for (const anim of activeHeroExitAnims) {
        try { anim?.cancel(); } catch {}
      }
      activeHeroExitAnims = [];
    } else {
      if (isAboutTransitioning) return;
      isAboutTransitioning = true;
      html.classList.add("is-transitioning", "transition-about-hero");
      if (location.hash !== "#top" && location.hash !== "") {
        if (location.hash !== "#top") history.pushState(null, "", "#top");
      }

      const panelAnim = aboutPanel?.animate([
        { transform: "translateX(0%)" },
        { transform: "translateX(102%)" }
      ], {
        duration: 750,
        easing: "cubic-bezier(0.4, 0, 0.2, 1)",
        fill: "forwards"
      });

      const heroTitleAnim = heroTitle?.animate([
        { transform: "translate3d(0, -40px, 0)", opacity: 0, filter: "blur(8px)" },
        { transform: "translate3d(0, 0, 0)", opacity: 1, filter: "blur(0px)" }
      ], {
        duration: 800,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      const heroBottomAnim = heroBottom?.animate([
        { transform: "translate3d(0, 24px, 0)", opacity: 0 },
        { transform: "translate3d(0, 0, 0)", opacity: 1 }
      ], {
        duration: 800,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      await Promise.all([
        panelAnim?.finished.catch(() => {}),
        heroTitleAnim?.finished.catch(() => {})
      ]);

      html.dataset.screen = "hero";
      html.classList.remove("is-transitioning", "transition-about-hero");

      panelAnim?.cancel();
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

    // Smooth transition from hero to about (plays sitting film cleanly)
    if (currentScreen === "hero" && hash === "#about") {
      transitionHeroToAbout(true);
      return;
    }

    // Cancel any in-progress hero->about transition cleanly if navigating elsewhere mid-film
    cancelHeroAboutAnims();
    document.documentElement.classList.remove("is-transitioning");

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
    routeVersion++;
    returning = false;
    mediaAnimation?.cancel();
    caseAnimation?.cancel();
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

  function cardTransform(source, target) {
    return `translate(${source.x-target.x}px,${source.y-target.y}px) scale(${source.width/target.width},${source.height/target.height})`;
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

    if (!reducedMotion.matches) {
      if (entryRect && entryRect.width > 0) {
        mediaAnimation = artClone.animate([
          {transform:cardTransform(entryRect, artClone.getBoundingClientRect())}, {transform:"none"}
        ], {duration:caseTiming.morphMs / caseTiming.timelineSpeed, easing:"linear"});
      } else {
        mediaAnimation = casePreview.animate([{opacity:0, translate:"0 10%"},{opacity:1, translate:"0 0"}],
          {duration:1600 / caseTiming.timelineSpeed, easing:"linear"});
      }
    }
    entryRect = undefined;
    // Animate side panel slide in with quartic power3.out curve matching 0.910s measurement
    if (!reducedMotion.matches && caseSide) {
      caseAnimation?.cancel();
      const slideFrames = Array.from({ length: 45 }, (_, step) => {
        const factor = (1 - step / 44) ** 4;
        return { transform: narrowCase.matches ? `translateY(${factor * 100}%)` : `translateX(${factor * 100}%)` };
      });
      caseAnimation = caseSide.animate(slideFrames, {
        duration: portfolioMotion.case.panelMs / portfolioMotion.case.timelineSpeed,
        fill: "forwards"
      });
    }
  }

  async function leaveCase(toGallery) {
    if (returning) return;
    returning = true;
    const version = routeVersion;
    const destination = toGallery ? "#work" : nextProject.hash;
    const current = projectLinks.find(link => link.hash === location.hash);
    if (toGallery && current && !current.parentElement.hidden && list.dataset.layout === "strip") {
      const visible = projects.filter(project => !project.hidden);
      gallery.goTo(visible.indexOf(current.parentElement), true);
      await new Promise(requestAnimationFrame);
    }
    if (!reducedMotion.matches && version === routeVersion) {
      const duration = 800 / caseTiming.timelineSpeed;
      const target = current?.getBoundingClientRect();
      const picture = casePreview.firstElementChild;
      const frames = toGallery && target?.width && caseMediaStage.scrollTop === 0
        ? [{transform:"none"},{transform:cardTransform(target,picture.getBoundingClientRect())}]
        : [{translate:"0 0",opacity:1},{translate:"0 -10%",opacity:0}];
      mediaAnimation?.cancel();
      mediaAnimation = picture.animate(frames,{duration, easing:"ease-in", fill:"forwards"});
      caseAnimation?.cancel();
      caseAnimation = caseSide.animate([{transform:"none"},{
        transform:narrowCase.matches ? "translateY(100%)" : "translateX(100%)"
      }], {duration, easing:"ease-in", fill:"forwards"});
      await caseAnimation.finished.catch(() => {});
    }
    if (version !== routeVersion) return;
    history.pushState(null,"",destination);
    renderRoute(!toGallery);
    if (toGallery) current?.focus({preventScroll:true});
  }

  nextProject.addEventListener("click", event => {
    if (!isUnmodifiedClick(event)) return;
    event.preventDefault();
    leaveCase(false);
  });

  closeProject.addEventListener("click", (event) => {
    event.preventDefault();
    leaveCase(true);
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && document.documentElement.dataset.screen === "case") {
      event.preventDefault();
      leaveCase(true);
    }
  });

  // Project card button click -> Open Case
  for (const link of projectLinks) {
    link.addEventListener("click", (event) => {
      if (!isUnmodifiedClick(event)) return;
      event.preventDefault();
      entryRect = link.getBoundingClientRect();
      history.pushState(null, "", link.hash);
      renderRoute(true);
    });
  }

  // Header and navigation link clicks + warm About film on hover/focus from Home
  const warmAboutFilm = () => {
    if (document.documentElement.dataset.screen !== "hero") return;
    const film = document.querySelector(".about-film");
    if (film && film.preload !== "auto") {
      film.preload = "auto";
      film.load();
    }
  };
  for (const link of document.querySelectorAll('.site-header a[href^="#"], .hero-work-link, .brand-group a[href^="#"]')) {
    if (link.getAttribute("href") === "#about") {
      link.addEventListener("pointerenter", warmAboutFilm, { passive: true });
      link.addEventListener("focus", warmAboutFilm, { passive: true });
    }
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
