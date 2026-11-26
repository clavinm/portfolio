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
const navigation = [...document.querySelectorAll(".masthead nav a")];
const pageTitle = document.title;
const projectLinks = projects.map((project) => project.querySelector(".project-button"));
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const shutter = document.querySelector(".route-shutter");
const gallery = createGalleryMotion({ list, projects, controls: document.querySelector(".gallery-nav") });
const cursor = createMotionCursor();
createHeroTrail();
let galleryLink;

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
    setPressed(layouts, button);
    list.dataset.layout = button.dataset.view;
    gallery.refresh({ reset: true });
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
reducedMotion.addEventListener("change", () => { if (reducedMotion.matches) routeAnimation?.finish(); });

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
      dialog.close();
      galleryLink?.focus({ preventScroll: true });
      galleryLink = undefined;
    }
    return;
  }

  const project = projects[projectIndex];
  cursor.hide();
  const following = projectLinks[(projectIndex + 1) % projects.length];
  const details = project.querySelector(".project-details");
  dialogPreview.replaceChildren(project.querySelector(".project-art").cloneNode(true));
  dialogContent.replaceChildren(details.content.cloneNode(true));
  const title = dialogContent.querySelector("h2");
  nextProject.href = following.hash;
  nextProject.querySelector("strong").textContent = following.querySelector(".project-caption strong").textContent;
  document.title = `${title.textContent} | Clavin Moras`;

  if (dialog.open) {
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  } else {
    dialog.showModal();
  }
  dialog.scrollTop = 0;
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
  history.replaceState(history.state, "", nextProject.hash);
  renderRoute();
});

function returnToWork() {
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
