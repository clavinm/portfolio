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
window.addEventListener("hashchange", renderRoute);
renderRoute();
