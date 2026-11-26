const list = document.querySelector("#projects");
const projects = [...list.querySelectorAll(".project")];
const filters = [...document.querySelectorAll("[data-filter]")];
const layouts = [...document.querySelectorAll("[data-view]")];
const count = document.querySelector("#project-count");
const dialog = document.querySelector("#project-dialog");
const dialogPreview = document.querySelector("#dialog-preview");
const dialogContent = document.querySelector("#dialog-content");
const nextProject = document.querySelector("#next-project");
const closeProject = document.querySelector("#close-project");
const caseSide = dialog.querySelector(".case-side");
const caseMedia = dialog.querySelector(".case-media");
const navigation = [...document.querySelectorAll(".masthead nav a")];
const pageTitle = document.title;
const projectLinks = projects.map((project) => project.querySelector(".project-button"));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const shutter = document.querySelector(".route-shutter");
const gallery = createGalleryMotion({ list, projects, controls: document.querySelector(".gallery-nav") });
const cursor = createMotionCursor();
createHeroTrail();
let galleryLink;
let caseAnimations = [];
let returning = false;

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
  button.addEventListener("click", () => {
    if (list.dataset.layout === button.dataset.view) return;
    setPressed(layouts, button);
    list.dataset.layout = button.dataset.view;
    gallery.refresh({ reset: true });
    if (!reducedMotion.matches && list.dataset.layout === "grid") {
      projects.filter((project) => !project.hidden).forEach((project, index) => {
        project.animate([{ translate: "0 1.25rem", opacity: 0 }, { translate: "0 0", opacity: 1 }], {
          duration: portfolioMotion.grid.entryMs, delay: index * portfolioMotion.grid.entryStaggerMs, easing: "ease-out", fill: "backwards"
        });
      });
    }
  });
}

function isUnmodifiedClick(event) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

let routeRun = 0;
let routeAnimation;

async function navigateSection(hash, moveFocus) {
  const target = document.getElementById(hash.slice(1));
  if (!target) return;
  const run = ++routeRun;
  routeAnimation?.cancel();
  const animate = !reducedMotion.matches && !document.hidden && location.hash !== hash;
  const timing = portfolioMotion.route;
  if (animate) {
    shutter.hidden = false;
    routeAnimation = shutter.animate([{ translate: "-102% 0" }, { translate: "0 0" }], {
      duration: timing.cutMs / timing.speed, easing: "cubic-bezier(.5,0,.85,.8)", fill: "forwards"
    });
    await routeAnimation.finished.catch(() => {});
    if (run !== routeRun) return;
  }

  if (location.hash !== hash) history.pushState(null, "", hash);
  renderRoute();
  document.querySelector(".intro-skip:not([hidden])")?.click();
  if (hash === "#top") window.scrollTo({ top: 0, behavior: "instant" });
  else target.scrollIntoView({ block: "start", behavior: "instant" });
  if (moveFocus) {
    const heading = target.querySelector("h1, h2");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }

  if (animate && !reducedMotion.matches) {
    routeAnimation.cancel();
    routeAnimation = shutter.animate([{ translate: "0 0" }, { translate: "102% 0" }], {
      duration: (timing.flyThroughMs - timing.cutMs) / timing.speed,
      easing: "cubic-bezier(.2,.65,.2,1)", fill: "forwards"
    });
    await routeAnimation.finished.catch(() => {});
  }
  if (run === routeRun) clearRouteMotion();
}

function clearRouteMotion() {
  routeRun += 1;
  routeAnimation?.cancel();
  shutter.hidden = true;
}

for (const link of document.querySelectorAll('.site-header a[href^="#"], .hero-work-link, .footer-line a[href="#top"]')) {
  link.addEventListener("click", (event) => {
    if (!isUnmodifiedClick(event)) return;
    event.preventDefault();
    navigateSection(link.hash, event.detail === 0);
  });
}
reducedMotion.addEventListener("change", () => {
  if (!reducedMotion.matches) return;
  routeAnimation?.finish();
  cancelCaseMotion();
});

function renderRoute() {
  const projectIndex = projectLinks.findIndex((link) => link.hash === location.hash);
  const inProject = projectIndex !== -1;
  const section = inProject ? "#work" : location.hash;

  for (const link of navigation) {
    if (link.hash === section) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }

  if (!inProject) {
    document.title = pageTitle;
    if (dialog.open) {
      cancelCaseMotion();
      returning = false;
      dialog.close();
      galleryLink?.focus({ preventScroll: true });
      galleryLink = undefined;
    }
    return;
  }

  const project = projects[projectIndex];
  const source = galleryLink?.closest(".project") === project ?
    project.querySelector(".project-art").getBoundingClientRect() : null;
  cursor.hide();
  const following = projectLinks[(projectIndex + 1) % projects.length];
  const details = project.querySelector(".project-details");
  dialogPreview.replaceChildren(project.querySelector(".project-art").cloneNode(true));
  dialogContent.replaceChildren(details.content.cloneNode(true));
  const title = dialogContent.querySelector("h2");
  nextProject.href = following.hash;
  nextProject.querySelector("strong").textContent = following.querySelector(".project-caption strong").textContent;
  document.title = `${title.textContent} | Clavin Moras`;

  const wasOpen = dialog.open;
  if (wasOpen) {
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  } else {
    dialog.showModal();
  }
  dialog.scrollTop = 0;
  caseSide.scrollTop = 0;
  if (!reducedMotion.matches) animateCase(wasOpen ? null : source, wasOpen);
}

function cancelCaseMotion() {
  caseAnimations.forEach((animation) => animation.cancel());
  caseAnimations = [];
}

function animateCase(source, wasOpen) {
  cancelCaseMotion();
  const { panelMs, morphMs, timelineSpeed } = portfolioMotion.case;
  const art = dialogPreview.firstElementChild;
  const end = art.getBoundingClientRect();
  const onScreen = source && source.width && source.height && source.bottom > 0 && source.top < innerHeight;
  if (onScreen && end.width && end.height) {
    const from = `translate(${source.left - end.left}px, ${source.top - end.top}px) scale(${source.width / end.width}, ${source.height / end.height})`;
    caseAnimations.push(art.animate([{ transform: from }, { transform: "none" }], {
      duration: morphMs / timelineSpeed, easing: "cubic-bezier(.16,.7,.28,1)"
    }));
  } else {
    caseAnimations.push(caseMedia.animate([{ opacity: .18, translate: "0 .8rem" }, { opacity: 1, translate: "none" }], {
      duration: panelMs / timelineSpeed, easing: "ease-out"
    }));
  }
  if (wasOpen) return;
  const vertical = matchMedia("(max-width: 760px)").matches;
  const slide = Array.from({ length: 49 }, (_, index) => {
    const distance = 100 * (1 - index / 48) ** 4;
    return { translate: vertical ? `0 ${distance}%` : `${distance}% 0` };
  });
  caseAnimations.push(caseSide.animate(slide, { duration: panelMs / timelineSpeed }));
}

for (const link of projectLinks) {
  link.addEventListener("click", (event) => {
    if (!isUnmodifiedClick(event)) return;
    event.preventDefault();
    galleryLink = link;
    history.pushState({ fromProjectGallery: true }, "", link.hash);
    renderRoute();
  });
}

nextProject.addEventListener("click", (event) => {
  if (!isUnmodifiedClick(event)) return;
  event.preventDefault();
  if (returning) return;
  history.replaceState(history.state, "", nextProject.hash);
  renderRoute();
});

async function returnToWork() {
  if (returning) return;
  returning = true;
  cancelCaseMotion();
  if (!reducedMotion.matches) {
    const side = caseSide.animate([{ opacity: 1, translate: "none" }, { opacity: .2, translate: "4rem 0" }], {
      duration: portfolioMotion.route.cutMs, easing: "ease-in", fill: "forwards"
    });
    caseAnimations.push(side);
    await side.finished.catch(() => {});
    if (!returning || !dialog.open) return;
  }
  if (history.state?.fromProjectGallery) {
    history.back();
    return;
  }
  history.replaceState(null, "", "#work");
  renderRoute();
  const work = document.querySelector("#work-title");
  work.tabIndex = -1;
  work.focus({ preventScroll: true });
  work.scrollIntoView({ block: "start" });
}

closeProject.addEventListener("click", returnToWork);
dialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  returnToWork();
});
window.addEventListener("hashchange", () => {
  clearRouteMotion();
  renderRoute();
});
renderRoute();
