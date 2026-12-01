// One native media clock drives the photograph, the window treatment and the paper.
function createHomeShot(root, panel, reduced) {
  const video = document.querySelector(".shot-film");
  const plane = document.querySelector(".shot-plane");
  const settings = portfolioMotion.body;
  const {fps, homeShot: shot} = settings;
  let ready;
  let callback;
  let version = 0;
  let moving = false;
  let frame = root.dataset.screen === "about" ? shot.end : 0;
  let destination = frame;
  let reveal;
  let filmDone;
  let entryMatrix;
  let entryStyle = "";

  function warm() {
    if (ready) return ready;
    ready = (async () => {
      // A local static server may not implement HTTP byte ranges. A blob
      // makes the mirrored frame seekable even on those servers.
      let url = video.dataset.src;
      if (location.protocol !== "file:") {
        const response = await fetch(url, {signal:AbortSignal.timeout(30000)});
        if (!response.ok) throw new Error("Transition media unavailable");
        url = URL.createObjectURL(await response.blob());
      }
      await new Promise((resolve, reject) => {
        const cleanup = () => {
          clearTimeout(timeout);
          video.removeEventListener("loadeddata", loaded);
          video.removeEventListener("error", failed);
        };
        function loaded() { cleanup(); resolve(); }
        function failed() { cleanup(); reject(new Error("Transition frame unavailable")); }
        const timeout = setTimeout(failed, 30000);
        video.addEventListener("loadeddata", loaded);
        video.addEventListener("error", failed);
        video.src = url;
        video.load();
      });
    })().catch(error => { ready = undefined; throw error; });
    return ready;
  }

  function stop() {
    ++version;
    if (callback !== undefined) video.cancelVideoFrameCallback(callback);
    callback = undefined;
    video.pause();
    moving = false;
  }

  function paint(n) {
    frame = Math.max(0, Math.min(shot.end, n));
    const ratio = (a,b) => Math.min(1, Math.max(0, (frame-a)/(b-a)));
    root.style.setProperty("--shot-room", 1-ratio(0,shot.push));
    root.style.setProperty("--shot-title", 1-ratio(0,shot.push));
    root.style.setProperty("--shot-adjust", ratio(0,shot.close));
    root.style.setProperty("--shot-focus-x", motionCurve(shot.eyeCenter,frame)[0]+"%");
    const paper = ratio(shot.panel,shot.panelEnd);
    root.style.setProperty("--shot-paper", 1-paper);
    panel.inert = frame <= shot.panel;
    if (reveal && !panel.inert && destination === shot.end) {
      const action = reveal;
      reveal = undefined;
      action();
    }
    if (entryMatrix) {
      const weight = 1-ratio(0,shot.push);
      plane.style.transform = frame === 0 ? entryStyle : fadeHomeMatrix(entryMatrix, weight);
    }
  }

  function settle(showFilm = false) {
    stop();
    paint(destination);
    root.dataset.homeShot = destination ? "about" : "home";
    delete root.dataset.shotFrom;
    root.toggleAttribute("data-shot-video", showFilm);
    if (destination || !entryMatrix) plane.style.removeProperty("transform");
    panel.inert = false;
    if (filmDone) {
      const done = filmDone;
      filmDone = undefined;
      done();
    }
  }

  function holdEndpoint() {
    const endpoint = destination === shot.end ? shot.end : 2*shot.end;
    settle(true);
    video.currentTime = (endpoint + .25)/fps;
  }

  async function run(id) {
    try {
      await warm();
      if (version !== id) return;
      const forward = destination === shot.end;
      const mediaFrame = forward ? frame : 2*shot.end-frame;
      if (Math.round(video.currentTime*fps) !== mediaFrame || video.seeking) {
        // One seek at a direction change. All following samples play natively.
        await new Promise((resolve, reject) => {
          const done = () => { cleanup(); resolve(); };
          const fail = () => { cleanup(); reject(new Error("Cannot seek transition")); };
          const cleanup = () => {
            clearTimeout(timer);
            video.removeEventListener("seeked", done);
            video.removeEventListener("error", fail);
          };
          const timer = setTimeout(fail,settings.aboutFilm.stallMs);
          video.addEventListener("seeked",done);
          video.addEventListener("error",fail);
          video.currentTime = mediaFrame/fps;
        });
      }
      if (version !== id) return;
      root.setAttribute("data-shot-video","");
      function present(now, meta) {
        if (version !== id) return;
        const n = Math.round(meta.mediaTime*fps);
        paint(forward ? n : 2*shot.end-n);
        if ((forward && n >= shot.end) || (!forward && n >= 2*shot.end)) {
          holdEndpoint();
        } else callback = video.requestVideoFrameCallback(present);
      }
      callback = video.requestVideoFrameCallback(present);
      await video.play();
    } catch {
      if (id === version) settle();
    }
  }

  function route(screen, animate, revealAbout, pose, rate = 1) {
    const reversing = moving;
    stop();
    video.playbackRate = rate;
    destination = screen === "about" ? shot.end : 0;
    reveal = screen === "about" && animate ? revealAbout : undefined;
    if (!animate || reduced.matches || !video.requestVideoFrameCallback || frame === destination) {
      reveal = undefined;
      const wasOnVideo = root.hasAttribute("data-shot-video");
      settle(wasOnVideo && !reduced.matches && frame === destination &&
             Math.round(video.currentTime*fps) === destination);
      if (!reduced.matches && !animate) {
        const id = version;
        warm().then(() => {
          if (id !== version) return;
          if (Math.round(video.currentTime*fps) === destination) {
            root.setAttribute("data-shot-video","");
          } else {
            video.addEventListener("seeked", () => {
              if (id === version) root.setAttribute("data-shot-video","");
            }, {once:true});
            video.currentTime = (destination + .25)/fps;
          }
        }).catch(() => {});
      }
      return false;
    }
    if (!reversing && pose !== null) {
      entryStyle = pose.css;
      entryMatrix = pose.matrix === "none" ? undefined : new DOMMatrix(pose.matrix);
    }
    moving = true;
    root.dataset.homeShot = "moving";
    if (!reversing) root.dataset.shotFrom = frame === shot.end ? "about" : "home";
    paint(frame);
    run(version);
    return true;
  }
  function leave() {
    stop();
    frame = 0;
    reveal = entryMatrix = undefined;
    root.removeAttribute("data-shot-gallery");
    delete root.dataset.homeShot;
    delete root.dataset.shotFrom;
    root.removeAttribute("data-shot-video");
    panel.inert = false;
    plane.style.removeProperty("transform");
  }
  function contactFilm(forward) {
    frame = forward ? 0 : shot.end;
    root.removeAttribute("data-shot-video");
    return new Promise(resolve => {
      filmDone = resolve;
      route(forward ? "about" : "hero", true, undefined, null, portfolioMotion.route.filmRate);
    });
  }
  video.addEventListener("error", () => { if (moving) settle(); });
  video.addEventListener("ended", () => { if (moving) holdEndpoint(); });
  video.addEventListener("waiting", () => {
    const id = version, time = video.currentTime;
    setTimeout(() => {
      if (moving && version === id && !video.seeking && video.currentTime === time) settle();
    }, settings.aboutFilm.stallMs);
  });
  reduced.addEventListener("change", () => { if (moving && reduced.matches) settle(); });
  window.addEventListener("keydown", e => { if (moving && e.key === "Escape") settle(); });
  document.addEventListener("visibilitychange", () => { if (moving && document.hidden) settle(); });
  return {route, leave, contactFilm, get moving() { return moving; }};
}
