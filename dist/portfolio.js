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
  const pageTitle = document.title;
  const projectLinks = projects.map((project) => project.querySelector(".project-button"));
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const gallery = createGalleryMotion({ list, projects, controls: document.querySelector(".gallery-nav") });
  const cursor = createMotionCursor();
  const body = createBodyMotion();
  const eyes = createContactEyes();
  attachPanelScrolling(body);
  const root = document.documentElement;
  let queuedFocus = false;

  let caseAnimation;
  let returning = false;
  let entryRect;
  let mediaAnimation;
  let routeVersion = 0;
  let layoutVersion = 0;
  const caseTiming = portfolioMotion.case;
  const narrowCase = matchMedia("(max-width: 900px)");

  for (const project of projects) {
    const video = document.createElement("video");
    video.className = "project-peek";
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "none";
    video.setAttribute("aria-hidden", "true");
    project.querySelector(".project-art").after(video);
  }

  let activePreview = null;
  function syncGalleryFilm() {
    const canPlay = root.dataset.screen === "portfolio" && list.dataset.layout === "strip" &&
      !list.hasAttribute("data-filtering") && !document.hidden && !reducedMotion.matches;
    const card = canPlay && list.querySelector('.project[data-preview="true"]:not([hidden])');
    const video = card ? card.querySelector("video") : null;
    if (activePreview === video) return;
    if (activePreview) {
      activePreview.pause();
      activePreview.classList.remove("playing");
    }
    activePreview = video;
    if (!video) return;
    if (!video.hasAttribute("src")) video.src = card.dataset.film;
    video.play().then(() => {
      if (activePreview === video) video.classList.add("playing");
    }).catch(() => {}); // Keep the cover visible if autoplay is unavailable.
  }

  const previewChanges = new MutationObserver(syncGalleryFilm);
  previewChanges.observe(root, {attributes: true, attributeFilter: ["data-screen"]});
  previewChanges.observe(list, {subtree: true, attributes: true, attributeFilter: ["data-preview", "data-layout", "data-filtering", "hidden"]});
  document.addEventListener("visibilitychange", syncGalleryFilm);
  reducedMotion.addEventListener("change", syncGalleryFilm);

  function setPressed(buttons, active) {
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button === active));
    }
  }

  let selectedFilter = null;
  let filterVersion = 0;
  let filterFades = [];
  const empty = document.querySelector(".gallery-empty");
  const footer = document.querySelector(".gallery-footer");
  const filterLayers = [list.parentElement, footer];

  for (const button of filters) {
    button.addEventListener("click", async () => {
      const version = ++filterVersion;
      selectedFilter = selectedFilter === button ? null : button;
      setPressed(filters, selectedFilter);
      list.dataset.filtering = "";
      const opacity = filterLayers.map(layer => getComputedStyle(layer).opacity);
      filterFades.forEach(fade => fade.cancel());
      if (!reducedMotion.matches) {
        filterFades = filterLayers.map((layer, i) => layer.animate(
          [{opacity: opacity[i]}, {opacity: 0}], {duration: 145, easing: "ease-in", fill: "both"}
        ));
        await Promise.all(filterFades.map(fade => fade.finished.catch(() => {})));
        if (version !== filterVersion) return;
        filterFades.forEach(fade => fade.cancel());
      }
      const category = selectedFilter?.dataset.filter;
      for (const project of projects) {
        project.hidden = Boolean(category && !project.dataset.category.split(" ").includes(category));
      }
      const visible = projects.filter(project => !project.hidden).length;
      count.textContent = visible === 1 ? "1 project" : `${visible} projects`;
      empty.hidden = visible > 0;
      footer.hidden = !visible;
      gallery.refresh({reset: true});
      if (!reducedMotion.matches) {
        filterFades = filterLayers.map(layer => layer.animate(
          [{opacity: 0}, {opacity: 1}], {duration: 240, easing: "ease-out"}
        ));
        await Promise.all(filterFades.map(fade => fade.finished.catch(() => {})));
      }
      if (version === filterVersion) delete list.dataset.filtering;
    });
  }

  for (const button of layouts) {
    button.addEventListener("click", async () => {
      const version = ++layoutVersion;
      const view = button.dataset.view;
      setPressed(layouts, button);
      const viewport = list.parentElement;
      projects.forEach(project => project.getAnimations().forEach(animation => animation.cancel()));
      viewport.getAnimations().forEach(animation => animation.cancel());
      if (list.dataset.layout === view) return;
      if (!reducedMotion.matches) {
        const departure = viewport.animate([{opacity:1, scale:1}, {opacity:0, scale:.97}], {
          duration:175, easing:"cubic-bezier(.55,0,1,.45)", fill:"both"
        });
        await departure.finished.catch(() => {});
        departure.cancel();
        if (version !== layoutVersion) return;
      }
      list.dataset.layout = view;
      gallery.refresh({reset:true});
      if (reducedMotion.matches) return;
      viewport.animate([{opacity:0},{opacity:1}], {duration:290, easing:"ease-out"});
      if (view === "grid") {
        projects.filter(project => !project.hidden).forEach((project,index) => {
          project.animate([{translate:"0 1rem", opacity:0}, {translate:"0 0",opacity:1}], {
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

  let galleryTransition;

  function cancelGalleryTransition() {
    if (!galleryTransition) return;
    for (const animation of galleryTransition.animations) animation.cancel();
    document.documentElement.classList.remove("is-transitioning", "transition-hero-portfolio", "transition-portfolio-hero");
    galleryTransition = undefined;
  }

  async function transitionHeroToPortfolio(toWork) {
    const html = document.documentElement;
    if (html.dataset.homeContact) return;
    const target = toWork ? "portfolio" : "hero";
    const hash = toWork ? "#work" : "#top";
    if (galleryTransition?.target === target) return;
    cancelGalleryTransition();
    if (html.dataset.screen === target) return;
    document.querySelector(".intro-skip:not([hidden])")?.click();
    if ((location.hash || "#top") !== hash) history.pushState(null, "", hash);
    if (reducedMotion.matches) {
      renderRoute();
      return;
    }

    const transition = {target, animations: []};
    galleryTransition = transition;
    html.classList.add("is-transitioning", toWork ? "transition-hero-portfolio" : "transition-portfolio-hero");
    for (const link of navigation) {
      if (link.getAttribute("href") === hash) link.setAttribute("aria-current","page");
      else link.removeAttribute("aria-current");
    }
    const animate = (selector, frames, timing) => {
      const node = document.querySelector(selector);
      transition.animations.push(node.animate(frames, {...timing, fill:"both"}));
    };
    const easeOut = "cubic-bezier(.16,1,.3,1)";
    if (toWork) {
      body.recede();
      animate(".hero-stage-title", [{translate:"0 0",opacity:1,filter:"blur(0px)"},
        {translate:"0 -100px",opacity:0,filter:"blur(10px)"}], {duration:1100,easing:easeOut});
      animate(".hero-bottom", [{translate:"0 0",opacity:1},{translate:"0 30px",opacity:0}],
        {duration:600,easing:easeOut});
      const activeWidth = list.querySelector(".project:not([hidden])")?.offsetWidth || list.parentElement.clientWidth;
      const expansion = list.parentElement.clientWidth / Math.max(1,activeWidth);
      const speed = portfolioMotion.route.speed;
      animate(".gallery-viewport", [{scale:expansion,opacity:0},{scale:1,opacity:1}],
        {duration:2000/speed,delay:200/speed,easing:"cubic-bezier(.165,.84,.44,1)"});
      for (const selector of [".portfolio-bar",".gallery-footer"]) {
        animate(selector,[{opacity:0},{opacity:1}],{duration:900/speed,delay:950/speed});
      }
    } else {
      // Fade the whole gallery, including captions and focus marks, as one surface.
      animate(".work-stage", [{scale:1,translate:"0 0",opacity:1},{scale:.72,translate:"0 45px",opacity:0}],
        {duration:950,easing:"cubic-bezier(.4,0,.2,1)"});
      animate(".hero-stage-title", [{translate:"0 -40px",opacity:0},{translate:"0 0",opacity:1}],
        {duration:900,delay:150,easing:easeOut});
      animate(".hero-bottom", [{translate:"0 15px",opacity:0},{translate:"0 0",opacity:1}],
        {duration:650,delay:350,easing:easeOut});
    }
    await Promise.all(transition.animations.map(animation => animation.finished.catch(() => {})));
    if (galleryTransition === transition) renderRoute();
  }
  window.transitionHeroToPortfolio = transitionHeroToPortfolio;

  function transitionHeroToAbout(entering = true, moveFocus = false) {
    document.querySelector(".intro-skip:not([hidden])")?.click();
    const hash = entering ? "#about" : "#top";
    if ((location.hash || "#top") !== hash) history.pushState(null, "", hash);
    renderRoute(moveFocus);
  }
  window.transitionHeroToAbout = transitionHeroToAbout;

  // Central Section Navigation Router
  function navigateSection(hash, moveFocus = false) {
    if (root.dataset.homeContact) {
      if ((location.hash || "#top") !== hash) history.pushState(null, "", hash);
      queuedFocus = moveFocus;
      return;
    }
    const currentScreen = document.documentElement.dataset.screen || "hero";
    if (galleryTransition) {
      const pending = galleryTransition.target === "hero" ? "#top" : "#work";
      if (hash === pending || (hash === "#portfolio" && pending === "#work")) return;
      cancelGalleryTransition();
    }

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
      transitionHeroToAbout(true, moveFocus);
      return;
    }

    // Cancel any in-progress hero->about transition cleanly if navigating elsewhere mid-film
    document.documentElement.classList.remove("is-transitioning");

    // Smooth transition from about to hero
    if (currentScreen === "about" && (hash === "#top" || hash === "" || hash === "#")) {
      transitionHeroToAbout(false, moveFocus);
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

  // The original routes use the portrait film directly between the room and the eye strip.
  // Keep the current shot on screen while the next native media frame becomes available.
  async function homeContact(forward, entryPose, moveFocus) {
    const {speed,pullBack,overlap} = portfolioMotion.route;
    const destination = location.hash || "#top";
    const contact = document.querySelector(".contact-screen");
    const hero = document.querySelector(".hero-screen");
    const animations = [];
    function animate(element, frames, seconds, delay = 0, easing = "ease") {
      const animation = element.animate(frames,{duration:1000*seconds/speed, delay:1000*delay/speed,easing,fill:"both"});
      animations.push(animation);
      return animation.finished.catch(()=>{});
    }
    const ink = [{opacity:1,clipPath:"inset(0)"},{opacity:0,clipPath:"inset(0 0 100%)"}];
    function titles(enter) {
      const frames = enter ? [...ink].reverse() : ink;
      return Promise.all([
        ...[...hero.querySelectorAll(".title-word")].map((word,i)=>
          animate(word, frames, enter ? 1 : .7, (enter ? .25 : 0) + i*.06)),
        animate(hero.querySelector(".hero-scroll-prompt span"), frames, enter ? .6 : .4, enter ? .5 : 0),
        animate(hero.querySelector(".hero-scroll-prompt svg"), enter ? [{opacity:0},{opacity:1}] : [{opacity:1},{opacity:0}], enter ? .4 : .25, enter ? .6 : 0)
      ]);
    }
    function finishAnimations() {
      if (reducedMotion.matches) animations.forEach(a=>a.finish());
    }
    const setStage = name => {root.dataset.contactStage=name;};
    root.dataset.homeContact=forward?"in":"out";
    hero.inert=contact.inert=true;
    reducedMotion.addEventListener("change",finishAnimations);
    try {
      if (forward) {
        setStage("pull");
        const textDone=titles(false);
        const plane=document.querySelector(".shot-plane");
        await animate(plane,[{transform:entryPose},{transform:"none"}],pullBack-overlap*speed,0,"cubic-bezier(.3,0,.15,1)");
        if (!reducedMotion.matches) {
          setStage("film");
          await Promise.all([body.contactFilm(true),textDone]);
        }
        if (!reducedMotion.matches) {
          setStage("strip");
          await eyes.filmFocus(false);
        } else eyes.route(null,"contacts",null,true);
        body.leaveFilm();
      } else {
        setStage("strip");
        animate(contact.querySelector(".contact-card-wrap"),[{opacity:1},{opacity:0}],.5);
        await eyes.filmFocus(true);
        if (!reducedMotion.matches) {
          setStage("film");
          await body.contactFilm(false);
        }
        if (!reducedMotion.matches) {
          setStage("restore");
          body.restoreHome();
          await titles(true);
        }
      }
    } finally {
      reducedMotion.removeEventListener("change",finishAnimations);
      animations.forEach(a=>a.cancel());
      hero.inert=contact.inert=false;
      delete root.dataset.homeContact;
      delete root.dataset.contactStage;
      if ((location.hash || "#top") !== destination) {
        renderRoute(queuedFocus);
      } else if (moveFocus) {
        (forward ? contact.querySelector("#contact-title, .channel-tab") : hero.querySelector("h1"))?.focus({preventScroll:true});
      }
      queuedFocus=false;
    }
  }

  function renderRoute(moveFocus = false, initial = false) {
    if (root.dataset.homeContact) { queuedFocus=moveFocus; return; }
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

    const previousScreen = document.documentElement.dataset.screen;
    const direct = !initial && !reducedMotion.matches && (
      (previousScreen==="hero" && targetScreen==="contacts") ||
      (previousScreen==="contacts" && targetScreen==="hero"));
    const entryPose = direct ? getComputedStyle(document.querySelector(".shot-plane")).transform : null;
    const aboutView = previousScreen === "about" ? eyes.aboutView() : null;
    document.documentElement.dataset.screen = targetScreen;
    cancelGalleryTransition();
    const filmPending = body.route({ initial, revealAbout });
    if (targetScreen==="contacts") {
      document.querySelector(".contact-screen").style.setProperty("--contact-ink-lead",direct?".779167s":".904167s");
    }
    if (direct) homeContact(targetScreen==="contacts",entryPose,moveFocus);
    else eyes.route(previousScreen, targetScreen, aboutView, initial);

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

    const visibleLinks = project.hidden ? projectLinks : projectLinks.filter((link, i) => !projects[i].hidden);
    const caseIndex = visibleLinks.indexOf(projectLinks[index]);
    const following = visibleLinks[(caseIndex + 1) % visibleLinks.length];
    nextProject.closest(".panel-footer").hidden = visibleLinks.length < 2;
    const details = project.querySelector(".project-details");
    const rawTitle = details.content.querySelector("h2")?.textContent || "Project";
    const cover = project.querySelector(".project-art img");
    const media = [...project.querySelector(".project-media").content.querySelectorAll("img")];
    if (!media.some(image => image.src === cover.src)) {
      const first = cover.cloneNode();
      first.alt = cover.parentElement.dataset.description;
      media.unshift(first);
    }
    casePreview.replaceChildren();
    for (const image of media) {
      const link = document.createElement("a");
      link.href = image.src;
      link.target = "_blank";
      link.rel = "noopener";
      link.title = "Open full-size image";
      link.append(image.cloneNode());
      casePreview.append(link);
    }
    const firstPicture = casePreview.firstElementChild;
    document.querySelector(".case-scroll-cue").hidden = media.length < 2;

    caseContent.replaceChildren(details.content.cloneNode(true));
    caseSide.scrollTop = 0;
    const titleEl = caseContent.querySelector("h2");

    nextProject.href = following.hash;
    const nextStrong = nextProject.querySelector(".next-title");
    if (nextStrong) {
      nextStrong.textContent = following.querySelector(".project-caption strong")?.textContent || "Next";
    }

    if (caseIndexTag) {
      caseIndexTag.textContent = [caseIndex + 1, visibleLinks.length].map(n => String(n).padStart(2, "0")).join(" / ");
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
        mediaAnimation = firstPicture.animate([
          {transform:cardTransform(entryRect, firstPicture.getBoundingClientRect())}, {transform:"none"}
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

  document.querySelector(".gallery-caption").addEventListener("click", event => {
    if (!isUnmodifiedClick(event)) return;
    event.preventDefault();
    projectLinks.find(link => link.hash === event.currentTarget.hash)?.click();
  });

  // Header and navigation link clicks
  for (const link of document.querySelectorAll('.site-header a[href^="#"], .hero-work-link, .brand-group a[href^="#"]')) {
    link.addEventListener("click", (event) => {
      if (!isUnmodifiedClick(event)) return;
      event.preventDefault();
      navigateSection(link.getAttribute("href"), event.detail === 0);
    });
  }

  window.addEventListener("hashchange", () => {
    if (root.dataset.homeContact) return;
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
