(() => {
  const form = document.querySelector("#contact-form");
  if (!form) return;
  const replyInput = form.querySelector("#contact-reply");
  const rotatingEl = form.querySelector(".rotating-placeholder");
  const status = form.querySelector(".contact-status");
  const preview = form.querySelector(".recording-preview");
  const stopBtn = form.querySelector("[data-stop]");
  const recordButtons = [...form.querySelectorAll("[data-record]")];
  const channelTabs = [...document.querySelectorAll(".channel-tab")];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const canRecord = Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  const { replyExampleMs } = portfolioMotion.contact;

  let recorder;
  let mediaStream;
  let recordingUrl;
  let capturedMode;
  let pending = false;
  let recordTimer;
  let rotationTimer;

  // Channel Tabs
  const channelPlaceholders = {
    telegram: "@telegram",
    instagram: "@instagram_username",
    linkedin: "https://linkedin.com/in/your-profile",
    email: "name@example.com"
  };

  channelTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      channelTabs.forEach((t) => {
        t.classList.remove("is-active");
        t.setAttribute("aria-selected", "false");
      });
      tab.classList.add("is-active");
      tab.setAttribute("aria-selected", "true");

      const channel = tab.dataset.channel;
      if (channel && channelPlaceholders[channel]) {
        replyInput.placeholder = channelPlaceholders[channel];
      }
    });
  });

  // Animated rotating placeholder (every 2.6s matching reference)
  const examples = ["@telegram", "name@example.com", "https://linkedin.com/in/username", "+1 234 567 890"];
  let exampleIndex = 0;

  function cyclePlaceholder() {
    if (motion.matches || document.activeElement === replyInput || replyInput.value) return;
    exampleIndex = (exampleIndex + 1) % examples.length;
    replyInput.placeholder = examples[exampleIndex];
  }

  function startRotation() {
    clearInterval(rotationTimer);
    rotationTimer = setInterval(cyclePlaceholder, replyExampleMs);
  }
  startRotation();

  replyInput.addEventListener("focus", () => clearInterval(rotationTimer));
  replyInput.addEventListener("blur", () => {
    if (!replyInput.value) startRotation();
  });

  // Recording functionality
  function setRecorderControls(active) {
    recordButtons.forEach((btn) => { btn.disabled = active; });
    if (stopBtn) stopBtn.hidden = !active || !recorder;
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
    const recordingBlob = new Blob(chunks, { type: mimeType });
    recordingUrl = URL.createObjectURL(recordingBlob);

    const player = document.createElement(mode === "voice" ? "audio" : "video");
    player.controls = true;
    player.preload = "metadata";
    player.src = recordingUrl;

    const downloadLink = document.createElement("a");
    const extension = mimeType.includes("mp4") ? (mode === "voice" ? "m4a" : "mp4")
      : mimeType.includes("ogg") ? "ogg" : "webm";
    downloadLink.href = recordingUrl;
    downloadLink.download = `message-${mode}.${extension}`;
    downloadLink.textContent = "Download recording";
    downloadLink.className = "contact-link";
    downloadLink.style.marginLeft = "1rem";

    const discardBtn = document.createElement("button");
    discardBtn.type = "button";
    discardBtn.textContent = "Discard";
    discardBtn.className = "media-btn";
    discardBtn.style.marginLeft = "1rem";
    discardBtn.addEventListener("click", () => {
      removePreview();
      status.textContent = "Recording discarded.";
    });

    preview.append(player, downloadLink, discardBtn);
    preview.hidden = false;
    status.textContent = "Recording ready. You can review or download it.";
  }

  function stopRecording() {
    clearTimeout(recordTimer);
    if (recorder?.state === "recording") recorder.stop();
    mediaStream?.getTracks().forEach((track) => track.stop());
  }

  async function startRecording(mode) {
    if (pending || recorder || !canRecord) return;
    pending = true;
    setRecorderControls(true);
    status.textContent = mode === "video" ? "Requesting camera and microphone access..." : "Requesting microphone access...";

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: mode === "video" });
      recorder = new MediaRecorder(mediaStream);
      const chunks = [];

      recorder.addEventListener("dataavailable", ({ data }) => {
        if (data.size) chunks.push(data);
      });

      recorder.addEventListener("stop", () => {
        const mimeType = recorder.mimeType;
        mediaStream?.getTracks().forEach((track) => track.stop());
        mediaStream = undefined;
        recorder = undefined;
        clearTimeout(recordTimer);
        setRecorderControls(false);
        pending = false;
        offerRecording(mode, chunks, mimeType);
      }, { once: true });

      recorder.addEventListener("error", stopRecording, { once: true });
      recorder.start();
      setRecorderControls(true);
      pending = false;
      status.textContent = mode === "video" ? "Recording video... Tap Stop when finished." : "Recording audio... Tap Stop when finished.";

      // Max 2 minutes
      recordTimer = setTimeout(stopRecording, 120000);
    } catch (err) {
      pending = false;
      setRecorderControls(false);
      status.textContent = "Media device access was denied or is unavailable.";
    }
  }

  recordButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      startRecording(btn.dataset.record);
    });
  });

  if (stopBtn) {
    stopBtn.addEventListener("click", stopRecording);
  }

  // Form submission
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const nameVal = form.elements.name.value.trim();
    const replyVal = form.elements.reply.value.trim();
    const msgVal = form.elements.message.value.trim();

    if (!nameVal || !replyVal) {
      status.textContent = "Please fill in your name and reply contact.";
      return;
    }

    const draftText = `Hi Clavin,\n\nName: ${nameVal}\nReply to: ${replyVal}\n\n${msgVal}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(draftText).catch(() => {});
    }

    status.textContent = "Message prepared and copied to clipboard! Opening LinkedIn...";
    setTimeout(() => {
      window.open("https://www.linkedin.com/in/clavin28", "_blank", "noopener,noreferrer");
    }, 600);
  });
})();
