(() => {
  const form = document.querySelector("#contact-form");
  if (!form) return;

  const name = form.elements.namedItem("name");
  const reply = form.elements.namedItem("reply");
  const message = form.elements.namedItem("message");
  const submit = form.querySelector('[type="submit"]');
  const status = form.querySelector(".contact-status");
  const action = form.querySelector("#contact-action");
  const draft = form.querySelector(".contact-draft");
  const prepared = draft.querySelector("textarea");
  const open = draft.querySelector("[data-open]");
  const channels = [...document.querySelectorAll(".channel-tab")];
  const linkedIn = document.querySelector('.channel-tab[data-channel="linkedin"]').dataset.profile;
  const address = form.action.slice("mailto:".length);
  const preview = form.querySelector(".recording-preview");
  const stop = form.querySelector("[data-stop]");
  const recordButtons = [...form.querySelectorAll("[data-record]")];
  const canRecord = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

  let email = true;
  let version = 0;
  let recorder;
  let stream;
  let timer;
  let recordingUrl;
  let requestId = 0;

  function clearDraft() {
    version++;
    action.hidden = false;
    draft.hidden = prepared.hidden = true;
    prepared.value = "";
    open.removeAttribute("href");
    if (!submit.disabled) status.textContent = "";
  }

  function selectChannel(tab) {
    clearDraft();
    for (const button of channels) {
      button.classList.toggle("is-active", button === tab);
      button.setAttribute("aria-pressed", String(button === tab));
    }
    email = tab.dataset.channel === "email";
    reply.type = email ? "email" : "text";
    reply.placeholder = email ? "Your email" : "Your email or profile URL";
    reply.autocomplete = email ? "email" : "off";
    reply.setCustomValidity("");
    action.textContent = email
      ? `Review and send your draft to ${address} in your email app.`
      : "This copies your message and opens Clavin’s LinkedIn profile. Paste it there to send.";
  }

  channels.forEach(tab => tab.addEventListener("click", () => selectChannel(tab)));
  selectChannel(channels.find(tab => tab.getAttribute("aria-pressed") === "true"));
  for (const field of [name, reply, message]) {
    field.addEventListener("input", () => {
      field.setCustomValidity("");
      clearDraft();
    });
  }

  async function copyMessage() {
    const current = ++version;
    try {
      await navigator.clipboard.writeText(prepared.value);
      if (current !== version) return;
      prepared.hidden = true;
      status.textContent = email ? "Message copied." : "Message copied. Paste it into a LinkedIn message to Clavin.";
    } catch {
      if (current !== version) return;
      prepared.hidden = false;
      status.textContent = "Copy the text below manually, then paste it into your message.";
      prepared.focus();
      prepared.select();
    }
  }

  draft.querySelector("[data-copy]").addEventListener("click", copyMessage);
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (submit.disabled) return;
    for (const field of [name, reply, message]) {
      if (field.required && !field.value.trim()) {
        field.setCustomValidity("Please fill in this field.");
        field.reportValidity();
        return;
      }
    }

    const sender = name.value.trim();
    const text = message.value.trim() || "I’ve recorded a message for you.";
    prepared.value = `Hi Clavin,\n\n${text}\n\n${sender}\nReply to: ${reply.value.trim()}`;
    draft.hidden = false;
    action.hidden = true;
    prepared.hidden = true;
    if (email) {
      const subject = encodeURIComponent(`Portfolio enquiry from ${sender}`);
      const body = encodeURIComponent(prepared.value.replace(/\n/g, "\r\n"));
      open.href = `${form.action}?subject=${subject}&body=${body}`;
      open.target = "_self";
      open.textContent = "Reopen email draft";
      status.textContent = `If your email app didn’t open, copy your message and email ${address}.`;
    } else {
      open.href = linkedIn;
      open.target = "_blank";
      open.textContent = "Open LinkedIn";
      status.textContent = "Opening Clavin’s LinkedIn profile…";
      // Start both operations during the click, before browser activation expires.
      copyMessage();
    }
    open.click();
    draft.scrollIntoView({ block: "nearest" });
  });

  // The external composers cannot attach a local blob automatically.
  function discard() {
    if (recordingUrl) URL.revokeObjectURL(recordingUrl);
    recordingUrl = undefined;
    preview.replaceChildren();
    preview.hidden = true;
    message.required = true;
    clearDraft();
  }

  function showRecording(mode, chunks, mimeType) {
    if (!chunks.length) {
      status.textContent = "No recording was captured. Please try again.";
      return;
    }
    discard();
    message.required = false;
    message.setCustomValidity("");
    recordingUrl = URL.createObjectURL(new Blob(chunks, { type: mimeType }));
    const player = document.createElement(mode === "voice" ? "audio" : "video");
    player.controls = true;
    player.playsInline = true;
    player.src = recordingUrl;

    const extension = mimeType.includes("mp4") ? (mode === "voice" ? "m4a" : "mp4")
      : mimeType.includes("ogg") ? "ogg" : "webm";
    const download = document.createElement("a");
    download.href = recordingUrl;
    download.download = `message-${mode}.${extension}`;
    download.textContent = "Download recording";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "Discard";
    remove.addEventListener("click", discard);
    const note = document.createElement("p");
    note.textContent = "Download your recording and attach it in your email or LinkedIn message before sending.";
    preview.append(player, note, download, remove);
    preview.hidden = false;
  }

  function setRecording(active) {
    submit.disabled = active;
    recordButtons.forEach(button => { button.hidden = active; });
    stop.hidden = !active || !recorder;
    if (!preview.hidden) preview.querySelector("button").disabled = active;
  }

  function stopRecording() {
    clearTimeout(timer);
    if (recorder?.state === "recording") recorder.stop();
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
  }

  async function startRecording(mode) {
    if (submit.disabled) return;
    const id = ++requestId;
    clearDraft();
    setRecording(true);
    status.textContent = mode === "video" ? "Waiting for camera and microphone access…" : "Waiting for microphone access…";
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true, video: mode === "video" });
      if (id !== requestId) {
        media.getTracks().forEach(track => track.stop());
        return;
      }
      stream = media;
      const capture = new MediaRecorder(media);
      recorder = capture;
      const chunks = [];
      capture.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      capture.onstop = () => {
        stopRecording();
        recorder = undefined;
        setRecording(false);
        showRecording(mode, chunks, capture.mimeType || chunks[0]?.type || "video/webm");
      };
      capture.start();
      setRecording(true);
      status.textContent = "Recording… Tap Stop recording when you’re done.";
      timer = setTimeout(stopRecording, 120000);
    } catch {
      if (id !== requestId) return;
      stopRecording();
      recorder = undefined;
      setRecording(false);
      status.textContent = "Recording is unavailable. Check your device permissions or type a message.";
    }
  }

  if (canRecord) {
    recordButtons.forEach(button => button.addEventListener("click", () => startRecording(button.dataset.record)));
    stop.addEventListener("click", stopRecording);
    const leave = () => {
      requestId++;
      stopRecording();
      if (!recorder && submit.disabled) {
        setRecording(false);
        status.textContent = "";
      }
      preview.querySelector("audio,video")?.pause();
    };
    new MutationObserver(() => {
      if (document.documentElement.dataset.screen !== "contacts") leave();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-screen"] });
    window.addEventListener("pagehide", leave);
  } else {
    form.querySelector(".media-buttons").hidden = true;
    form.querySelector(".media-hint").hidden = true;
  }
})();
