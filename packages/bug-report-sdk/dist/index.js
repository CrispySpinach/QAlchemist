// src/api.ts
var DEFAULT_BASE = "https://api.qalchemist.app";
function collectMetadata() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "unknown";
  return {
    page_url: typeof location !== "undefined" ? location.href : "",
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    browser: ua,
    viewport: typeof window !== "undefined" ? `${window.innerWidth}x${window.innerHeight}` : "0x0"
  };
}
function validateSubmission(description, screenshot) {
  if (!description.trim()) return "Please describe the problem.";
  if (description.length > 5e4) return "Description is too long (max 50,000 characters).";
  if (screenshot && !["image/png", "image/jpeg", "image/webp"].includes(screenshot.type)) {
    return "Screenshot must be a PNG, JPEG, or WebP image.";
  }
  if (screenshot && screenshot.size > 10 * 1024 * 1024) return "Screenshot is too large (max 10 MB).";
  return null;
}
function buildPayload(input, metadata) {
  const form = new FormData();
  form.append("payload", JSON.stringify({
    title: input.title.slice(0, 200) || input.description.slice(0, 60),
    description: input.description,
    client_metadata: metadata
  }));
  if (input.screenshot) form.append("screenshot", input.screenshot);
  return form;
}
async function submitReport(config, input) {
  const base = (config.apiBaseUrl || DEFAULT_BASE).replace(/\/$/, "");
  const res = await fetch(`${base}/api/public/widget/reports`, {
    method: "POST",
    headers: { "x-qalchemist-key": config.projectKey },
    body: buildPayload(input, collectMetadata())
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const code = body?.error?.code ?? "REQUEST_FAILED";
    throw new Error(body?.error?.message ?? `Submit failed (${res.status})`);
  }
}

// src/widget.ts
var STYLES = `
  :host { all: initial; }
  * { box-sizing: border-box; font-family: system-ui, sans-serif; }
  .fab {
    position: fixed; right: 20px; bottom: 20px; z-index: 2147483000;
    padding: 10px 16px; border: 0; border-radius: 999px; cursor: pointer;
    background: #14b8a6; color: #04211d; font-size: 14px; font-weight: 600;
    box-shadow: 0 4px 12px rgba(0,0,0,.25);
  }
  .panel {
    position: fixed; right: 20px; bottom: 76px; z-index: 2147483001;
    width: 320px; max-width: calc(100vw - 40px);
    background: #ffffff; color: #111827; border-radius: 12px;
    box-shadow: 0 12px 32px rgba(0,0,0,.3); padding: 16px;
  }
  .panel h3 { margin: 0 0 8px; font-size: 15px; }
  .panel textarea { width: 100%; min-height: 90px; margin: 4px 0 8px; padding: 8px;
    border: 1px solid #d1d5db; border-radius: 8px; font-size: 13px; resize: vertical; }
  .panel input[type=file] { font-size: 12px; margin: 4px 0 8px; width: 100%; }
  .disclosure { font-size: 11px; color: #6b7280; line-height: 1.4; margin: 0 0 10px; }
  .error { color: #dc2626; font-size: 12px; margin: 0 0 8px; }
  .row { display: flex; gap: 8px; justify-content: flex-end; }
  button.act { padding: 8px 14px; border-radius: 8px; font-size: 13px; cursor: pointer; border: 1px solid #d1d5db; background: #fff; }
  button.act.primary { background: #14b8a6; border-color: #14b8a6; color: #04211d; font-weight: 600; }
  button.act:disabled { opacity: .6; cursor: default; }
  .success { text-align: center; font-size: 13px; padding: 8px 0; color: #047857; }
`;
function createQAlchemistWidget(config) {
  if (!config.projectKey) throw new Error("createQAlchemistWidget: projectKey is required");
  const host = document.createElement("div");
  host.setAttribute("data-qalchemist-widget", "");
  const shadow = host.attachShadow({ mode: "closed" });
  const style = document.createElement("style");
  style.textContent = STYLES;
  shadow.appendChild(style);
  const fab = document.createElement("button");
  fab.className = "fab";
  fab.type = "button";
  fab.textContent = config.buttonLabel ?? "Report Bug";
  shadow.appendChild(fab);
  let panel = null;
  let destroyed = false;
  const close = () => {
    panel?.remove();
    panel = null;
  };
  const openForm = () => {
    if (panel || destroyed) return;
    panel = document.createElement("div");
    panel.className = "panel";
    const title = document.createElement("h3");
    title.textContent = "Report a bug";
    const desc = document.createElement("textarea");
    desc.placeholder = "What happened? What did you expect to happen?";
    const shot = document.createElement("input");
    shot.type = "file";
    shot.accept = "image/png,image/jpeg,image/webp";
    const disclosure = document.createElement("p");
    disclosure.className = "disclosure";
    disclosure.textContent = "Submitting sends your description, the chosen screenshot (if any), and limited page metadata (page URL, time, browser, viewport). Nothing else is collected.";
    const err = document.createElement("p");
    err.className = "error";
    err.setAttribute("role", "alert");
    err.hidden = true;
    const row = document.createElement("div");
    row.className = "row";
    const cancel = document.createElement("button");
    cancel.className = "act";
    cancel.type = "button";
    cancel.textContent = "Cancel";
    const send = document.createElement("button");
    send.className = "act primary";
    send.type = "button";
    send.textContent = "Submit";
    row.append(cancel, send);
    panel.append(title, desc, shot, disclosure, err, row);
    shadow.appendChild(panel);
    cancel.addEventListener("click", close);
    send.addEventListener("click", () => {
      const screenshot = shot.files?.[0] ?? null;
      const problem = validateSubmission(desc.value, screenshot);
      if (problem) {
        err.textContent = problem;
        err.hidden = false;
        return;
      }
      err.hidden = true;
      send.disabled = true;
      cancel.disabled = true;
      send.textContent = "Sending\u2026";
      const input = { title: "", description: desc.value, screenshot };
      submitReport(config, input).then(() => {
        panel.innerHTML = '<p class="success">Thanks! Your bug report was received.</p>';
        setTimeout(close, 2500);
      }).catch((e) => {
        send.disabled = false;
        cancel.disabled = false;
        send.textContent = "Submit";
        err.textContent = e.message || "Something went wrong sending the report. Please try again.";
        err.hidden = false;
      });
    });
  };
  fab.addEventListener("click", openForm);
  document.body.appendChild(host);
  return {
    destroy() {
      destroyed = true;
      close();
      host.remove();
    }
  };
}
export {
  buildPayload,
  collectMetadata,
  createQAlchemistWidget,
  submitReport,
  validateSubmission
};
//# sourceMappingURL=index.js.map