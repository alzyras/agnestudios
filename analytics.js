(() => {
  if (location.hostname !== "agnesiup.com") return;

  const measurementId = "G-HSL37E30MQ";
  const preferenceKey = "agnesiup.analytics";
  const disableKey = `ga-disable-${measurementId}`;
  const panel = document.querySelector("#analytics-panel");
  const about = document.querySelector("#info-view");
  const settings = document.querySelectorAll("[data-analytics-settings]");
  const entryUrl = `${location.origin}/`;
  const referrer = document.referrer ? new URL(document.referrer) : null;
  const entryReferrer = referrer && /^https?:$/.test(referrer.protocol) ? referrer.origin : "";
  const denied = {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  };
  let choice;
  let frame;
  let tagAdded = false;
  let galleryScrolled = false;
  let aboutScrolled = false;

  function gtag() {
    window.dataLayer ||= [];
    window.dataLayer.push(arguments);
  }

  function track(name, parameters) {
    if (choice === "allow") gtag("event", name, parameters);
  }

  function trackFrame(project, slide, projectChanged) {
    if (projectChanged) track("view_project", { project_name: project });
    track("view_project_frame", { project_name: project, frame_number: slide });
  }

  function cleanPageAddress() {
    const url = new URL(location.href);
    const project = url.searchParams.get("project");
    const slide = url.searchParams.get("frame");
    const knownProject = [...document.querySelectorAll(".project-row[data-slug]")]
      .some((row) => row.dataset.slug === project);
    url.search = "";
    url.hash = "";
    if (knownProject) {
      url.searchParams.set("project", project);
      if (/^[1-9]$/.test(slide)) url.searchParams.set("frame", slide);
    }
    if (url.href !== location.href) history.replaceState(history.state, "", url);
  }

  function applyChoice(nextChoice) {
    if (nextChoice === choice) return;
    choice = nextChoice;
    window[disableKey] = choice !== "allow";
    if (choice === "allow") {
      // The tag is only loaded after opt-in. Set consent before its first hit.
      gtag("consent", tagAdded ? "update" : "default", { ...denied, analytics_storage: "granted" });
      if (!tagAdded) gtag("js", new Date());
      gtag("config", measurementId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: entryUrl,
        page_referrer: entryReferrer,
        cookie_expires: 15552000,
        cookie_update: false,
      });
      track("page_view", { page_location: entryUrl, page_referrer: entryReferrer });
      if (frame) trackFrame(frame.project, frame.slide, true);
      if (!about.hidden) track("view_about");
      if (!tagAdded) {
        const tag = document.createElement("script");
        tag.async = true;
        tag.referrerPolicy = "no-referrer";
        tag.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
        document.head.append(tag);
        tagAdded = true;
      }
    } else {
      if (tagAdded) gtag("consent", "update", denied);
      for (const cookie of ["_ga", `_ga_${measurementId.slice(2)}`]) {
        const expired = `${cookie}=; Max-Age=0; Path=/; Secure; SameSite=Lax`;
        document.cookie = expired;
        document.cookie = `${expired}; Domain=${location.hostname}`;
      }
    }
  }

  function readChoice(value) {
    return value === "allow" || value === "decline" ? value : null;
  }

  window.portfolioAnalytics = {
    showFrame(project, slide) {
      if (frame?.project === project && frame.slide === slide) return;
      const projectChanged = frame?.project !== project;
      frame = { project, slide };
      trackFrame(project, slide, projectChanged);
    },
    clearFrame() {
      frame = undefined;
    },
    showAbout() {
      aboutScrolled = false;
      track("view_about");
    },
  };

  function hasScrolled(element) {
    const distance = element.scrollHeight - element.clientHeight;
    return distance >= 64 && element.scrollTop >= distance * .9;
  }

  window.addEventListener("scroll", () => {
    if (choice !== "allow" || !about.hidden || galleryScrolled || !hasScrolled(document.scrollingElement)) return;
    galleryScrolled = true;
    track("scroll_depth", { section_name: "portfolio", percent_scrolled: 90 });
  }, { passive: true });

  about.addEventListener("scroll", () => {
    if (choice !== "allow" || aboutScrolled || !hasScrolled(about)) return;
    aboutScrolled = true;
    track("scroll_depth", { section_name: "about", percent_scrolled: 90 });
  }, { passive: true });

  document.addEventListener("click", (event) => {
    const method = event.target.closest("[data-contact-method]")?.dataset.contactMethod;
    if (method) track("contact_click", { contact_method: method });
  });

  for (const button of settings) {
    button.hidden = false;
    button.addEventListener("click", () => {
      if (panel.open) panel.close();
      panel.showModal();
    });
  }

  panel.addEventListener("submit", (event) => {
    event.preventDefault();
    const nextChoice = readChoice(event.submitter?.value);
    if (!nextChoice) return;
    applyChoice(nextChoice);
    try { localStorage.setItem(preferenceKey, nextChoice); } catch { /* Session-only if storage is blocked. */ }
    panel.close();
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== preferenceKey && event.key !== null) return;
    const nextChoice = readChoice(event.newValue);
    applyChoice(nextChoice);
    if (!nextChoice) panel.open = true;
    else if (panel.open) panel.close();
  });

  // Wait for app.js to read deep links and render the known project names.
  document.addEventListener("DOMContentLoaded", () => {
    cleanPageAddress();
    let savedChoice = null;
    try { savedChoice = readChoice(localStorage.getItem(preferenceKey)); } catch { /* No stored preference. */ }
    applyChoice(savedChoice);
    if (!savedChoice) panel.show();
  }, { once: true });
})();
