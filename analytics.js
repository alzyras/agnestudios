(() => {
  if (location.hostname !== "agnesiup.com") return;

  const measurementId = "G-HSL37E30MQ";
  const about = document.querySelector("#info-view");
  const entryUrl = `${location.origin}/`;
  const referrer = document.referrer ? new URL(document.referrer) : null;
  const entryReferrer = referrer && /^https?:$/.test(referrer.protocol) ? referrer.origin : "";
  const denied = {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  };
  let enabled = false;
  let frame;
  let galleryScrolled = false;
  let aboutScrolled = false;

  function gtag() {
    window.dataLayer ||= [];
    window.dataLayer.push(arguments);
  }

  function track(name, parameters) {
    if (enabled) gtag("event", name, parameters);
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
    if (!enabled || !about.hidden || galleryScrolled || !hasScrolled(document.scrollingElement)) return;
    galleryScrolled = true;
    track("scroll_depth", { section_name: "portfolio", percent_scrolled: 90 });
  }, { passive: true });

  about.addEventListener("scroll", () => {
    if (!enabled || aboutScrolled || !hasScrolled(about)) return;
    aboutScrolled = true;
    track("scroll_depth", { section_name: "about", percent_scrolled: 90 });
  }, { passive: true });

  document.addEventListener("click", (event) => {
    const method = event.target.closest("[data-contact-method]")?.dataset.contactMethod;
    if (method) track("contact_click", { contact_method: method });
  });

  document.addEventListener("DOMContentLoaded", () => {
    // Only a missing preference (null) uses the site default. An unreadable
    // preference (undefined) or an unknown value keeps storage disabled.
    let choice;
    try {
      choice = localStorage.getItem("agnesiup.analytics");
      if (choice === "decline") return;
    } catch { /* Analytics storage remains disabled if preferences cannot be read. */ }

    cleanPageAddress();
    gtag("consent", "default", {
      ...denied,
      analytics_storage: choice === null || choice === "allow" ? "granted" : "denied",
    });
    gtag("js", new Date());
    gtag("set", { page_location: entryUrl, page_referrer: entryReferrer });
    gtag("config", measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    enabled = true;
    if (frame) trackFrame(frame.project, frame.slide, true);
    if (!about.hidden) track("view_about");

    const tag = document.createElement("script");
    tag.async = true;
    tag.referrerPolicy = "no-referrer";
    tag.src = `https://www.googletagmanager.com/gtag/js?id=${measurementId}`;
    document.head.append(tag);
  }, { once: true });
})();
