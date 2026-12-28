const header = document.querySelector("[data-header]");
const toggle = document.querySelector(".nav-toggle");
const nav = document.querySelector("#site-nav");
const form = document.querySelector("[data-quote-form]");
const note = document.querySelector("[data-form-note]");

function syncHeader() {
  header.classList.toggle("is-scrolled", window.scrollY > 16);
}

syncHeader();
window.addEventListener("scroll", syncHeader, { passive: true });

toggle.addEventListener("click", () => {
  const isOpen = toggle.getAttribute("aria-expanded") === "true";
  toggle.setAttribute("aria-expanded", String(!isOpen));
  header.classList.toggle("nav-active", !isOpen);
  document.body.classList.toggle("nav-open", !isOpen);
});

nav.addEventListener("click", (event) => {
  if (!event.target.matches("a")) return;
  toggle.setAttribute("aria-expanded", "false");
  header.classList.remove("nav-active");
  document.body.classList.remove("nav-open");
});

if (form) {
  const serviceChoices = [...form.querySelectorAll('input[name="services"]')];
  function validateServices() {
    const selected = serviceChoices.some(box => box.checked);
    if (serviceChoices[0]) serviceChoices[0].setCustomValidity(selected ? "" : "Please select at least one service.");
    return selected;
  }
  serviceChoices.forEach(box => box.addEventListener("change", validateServices));
  validateServices();
  const careFrequency = document.querySelector("#care-frequency");
  const careQuote = document.querySelector("[data-care-quote]");
  if (careFrequency && careQuote) {
    careQuote.addEventListener("click", () => {
      const monitoring = serviceChoices.find(box => box.value === "Property monitoring");
      if (monitoring) monitoring.checked = true;
      validateServices();
      form.elements.frequency.value = careFrequency.value;
    });
  }

  const submit = form.querySelector('button[type="submit"]');
  let widgetId = null;
  let token = "";
  let sending = false;
  const resetVerification = () => {
    token = "";
    submit.disabled = true;
    if (widgetId !== null && window.turnstile) window.turnstile.reset(widgetId);
  };

  async function initializeQuoteForm() {
    try {
      const config = await fetch("/api/quote", {cache:"no-store", credentials:"same-origin"});
      if (!config.ok) throw new Error("unavailable");
      const {siteKey} = await config.json();
      if (!siteKey) throw new Error("unavailable");
      await new Promise((resolve,reject) => {
        const script = document.createElement("script");
        script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      });
      // The dynamically inserted script has already fired onload. Calling ready() with an async script throws.
      if (!window.turnstile?.render) throw new Error("verification unavailable");
      widgetId = window.turnstile.render(form.querySelector("[data-turnstile]"), {
        sitekey:siteKey, action:"quote", size:"flexible",
        callback: (value) => { token=value; submit.disabled=sending; if (!sending && note.textContent.startsWith("Preparing")) note.textContent=""; },
        "expired-callback": () => {if (!sending) resetVerification();},
        "error-callback": () => {token="";submit.disabled=true;note.textContent="Verification could not load. Please refresh or contact us directly.";}
      });
    } catch {
      note.textContent="The online quote form is temporarily unavailable. Please email or call us directly.";
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!validateServices()) { form.reportValidity(); return; }
    if (sending || !token) {note.textContent="Please wait for verification to complete."; return;}
    sending=true;submit.disabled=true;
    note.textContent="Sending your request…";
    const data = new FormData(form);
    const payload = Object.fromEntries(["name","email","phone","location","frequency","details","website"].map(k=>[k,String(data.get(k) || "")]));
    payload.services=data.getAll("services").map(String);
    payload.token=token;
    try {
      const response = await fetch("/api/quote", {method:"POST",headers:{"Content-Type":"application/json"},credentials:"same-origin",body:JSON.stringify(payload)});
      const result = await response.json();
      if (!response.ok || result.ok !== true) throw new Error(result.error || "Unable to send your request.");
      form.reset();
      validateServices();
      note.textContent="Thank you! Your quote request has been sent. We'll be in touch.";
    } catch (error) {
      note.textContent=error.message && error.message !== "Failed to fetch" ? error.message : "Unable to send your request. Please try again or contact us directly.";
    } finally {
      sending=false;
      resetVerification();
    }
  });
  initializeQuoteForm();
}
