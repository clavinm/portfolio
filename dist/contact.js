(() => {
  const form = document.querySelector(".contact-form");
  const contact = form.closest(".contact");
  const portrait = contact.querySelector(".contact-portrait");
  const { name, reply, message } = form.elements;
  const draft = form.querySelector(".contact-draft");
  const status = form.querySelector(".contact-status");
  const preview = form.querySelector(".recording-preview");
  const stop = form.querySelector("[data-stop]");
  const buttons = [...form.querySelectorAll("[data-record]")];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const canRecord = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  const { replyExampleMs, revealMs } = portfolioMotion.contact;

  let inView = false;
  let revealed = false;
  let revealAnimations = [];
  let rotation;
  let recorder;
  let media;
  let recordingUrl;
  let capturedMode;
  let pending = false;
  let recordTimer;

  form.hidden = false;
  if (!canRecord) {
    const actions = stop.parentElement;
    const note = actions.parentElement.querySelector(".recording-preview + .contact-note");
    actions.hidden = true;
    note.hidden = true;
  }

  const examples = ["name@example.com", "https://www.linkedin.com/in/your-name"];
  let example = 0;
  function updateRotation() {
    clearInterval(rotation);
    if (!inView || motion.matches || document.hidden) return;
    rotation = setInterval(() => {
      if (reply.value || document.activeElement === reply) return;
      example = (example + 1) % examples.length;
      reply.placeholder = examples[example];
    }, replyExampleMs);
  }

  const observer = new IntersectionObserver(([entry]) => {
    if (inView && !entry.isIntersecting) stopRecording();
    inView = entry.isIntersecting;
    updateRotation();
    if (!inView || revealed || motion.matches) return;
    revealed = true;
    revealAnimations = [
      portrait.animate([{ clipPath: "inset(34% 46%)" }, { clipPath: "inset(0 0)" }],
        { duration: revealMs, easing: "cubic-bezier(.2,.7,.15,1)" }),
      portrait.querySelector("img").animate([{ scale: 3.6 }, { scale: 2.5 }],
        { duration: revealMs, easing: "cubic-bezier(.2,.7,.15,1)" }),
      form.animate([{ opacity: .25, translate: "0 1.5rem" }, { opacity: 1, translate: "none" }],
        { duration: revealMs, easing: "cubic-bezier(.2,.7,.15,1)" })
    ];
  }, { threshold: .17 });
  observer.observe(contact);
  motion.addEventListener("change", () => {
    if (motion.matches) revealAnimations.forEach((animation) => animation.cancel());
    updateRotation();
  });

  function setRecorderControls(active) {
    buttons.forEach((button) => { button.disabled = active; });
    stop.hidden = !active || !recorder;
  }

  function removePreview() {
    if (recordingUrl) URL.revokeObjectURL(recordingUrl);
    recordingUrl = undefined;
    capturedMode = undefined;
    preview.replaceChildren();
    preview.hidden = true;
  }

  function offerRecording(mode, chunks, mimeType) {
    if (!chunks.length) {
      status.textContent = "The recording is empty. Try again.";
      return;
    }
    removePreview();
    capturedMode = mode;
    message.setCustomValidity("");
    const recording = new Blob(chunks, { type: mimeType });
    recordingUrl = URL.createObjectURL(recording);
    const player = document.createElement(mode === "voice" ? "audio" : "video");
    player.controls = true;
    player.preload = "metadata";
    player.src = recordingUrl;
    const download = document.createElement("a");
    const extension = mimeType.includes("mp4") ? (mode === "voice" ? "m4a" : "mp4")
      : mimeType.includes("ogg") ? "ogg" : "webm";
    download.href = recordingUrl;
    download.download = `project-${mode}.${extension}`;
    download.textContent = "Download recording";
    const discard = document.createElement("button");
    discard.type = "button";
    discard.textContent = "Discard";
    discard.addEventListener("click", () => {
      removePreview();
      buttons[mode === "voice" ? 0 : 1].focus();
      status.textContent = "Recording discarded.";
    });
    preview.append(player, download, discard);
    preview.hidden = false;
    status.textContent = "Recording ready. Download it to share separately.";
  }

  function stopRecording() {
    clearTimeout(recordTimer);
    if (recorder?.state === "recording") recorder.stop();
    media?.getTracks().forEach((track) => track.stop());
  }

  async function startRecording(mode) {
    if (pending || recorder) return;
    pending = true;
    const requestedHash = location.hash;
    setRecorderControls(true);
    status.textContent = mode === "video" ? "Waiting for camera and microphone permission." : "Waiting for microphone permission.";
    try {
      media = await navigator.mediaDevices.getUserMedia({ audio: true, video: mode === "video" });
      if (document.hidden || location.hash !== requestedHash) {
        stopRecording();
        media = undefined;
        setRecorderControls(false);
        status.textContent = "Recording cancelled.";
        return;
      }
      recorder = new MediaRecorder(media);
      const chunks = [];
      recorder.addEventListener("dataavailable", ({ data }) => { if (data.size) chunks.push(data); });
      recorder.addEventListener("stop", () => {
        const mimeType = recorder.mimeType;
        media?.getTracks().forEach((track) => track.stop());
        media = undefined;
        recorder = undefined;
        clearTimeout(recordTimer);
        const restoreFocus = document.activeElement === stop;
        setRecorderControls(false);
        if (restoreFocus) buttons[mode === "voice" ? 0 : 1].focus();
        offerRecording(mode, chunks, mimeType);
      }, { once: true });
      recorder.addEventListener("error", stopRecording, { once: true });
      recorder.start();
      setRecorderControls(true);
      stop.focus();
      recordTimer = setTimeout(stopRecording, 60_000);
      status.textContent = "Recording. The limit is 60 seconds.";
    } catch {
      stopRecording();
      recorder = undefined;
      media = undefined;
      setRecorderControls(false);
      status.textContent = "Recording is unavailable. You can still write a message.";
    } finally {
      pending = false;
    }
  }

  buttons.forEach((button) => button.addEventListener("click", () => startRecording(button.dataset.record)));
  stop.addEventListener("click", stopRecording);
  window.addEventListener("hashchange", stopRecording);
  window.addEventListener("popstate", stopRecording);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopRecording();
    updateRotation();
  });
  window.addEventListener("pagehide", ({ persisted }) => {
    stopRecording();
    if (!persisted && recordingUrl) URL.revokeObjectURL(recordingUrl);
  });

  for (const field of [name, reply, message]) {
    field.addEventListener("input", () => { field.setCustomValidity(""); });
  }
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const from = name.value.trim();
    const address = reply.value.trim();
    const text = message.value.trim();
    const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const linkedIn = /^https:\/\/(?:www\.)?linkedin\.com\/in\/[\w%.-]+\/?$/i;
    name.setCustomValidity(from ? "" : "Enter your name.");
    reply.setCustomValidity(email.test(address) || linkedIn.test(address) ? "" : "Enter an email address or a LinkedIn profile URL.");
    message.setCustomValidity(text || capturedMode ? "" : "Write a message or record one.");
    if (!form.reportValidity()) return;

    const content = [text, capturedMode && `I have a ${capturedMode} recording to share.`, `From ${from}`, `Reply to ${address}`].filter(Boolean).join("\n\n");
    try {
      await navigator.clipboard.writeText(content);
      draft.hidden = true;
      status.textContent = "Message copied. Open LinkedIn and paste it into a message to Clavin.";
    } catch {
      const output = draft.querySelector("textarea");
      output.value = content;
      draft.hidden = false;
      output.focus();
      output.select();
      status.textContent = "Copy this draft, then paste it into a LinkedIn message.";
    }
  });
})();
