const ARTBOARD = { width: 1512, height: 982 };
const GALLERY_VERSION = "20261212.4";

const projects = [
  {
    slug: "amourlinen",
    name: "AmourLinen",
    firstDate: "2025-2026",
    secondDate: "2025-2026",
    description: "brand identity & visual collateral",
    frames: [
      { file: "amourlinen-1.html", focusX: .69, lightFooter: "both" },
      { file: "amourlinen-2.html", focusX: .20 },
      { file: "amourlinen-3.html", focusX: .58 },
      { file: "amourlinen-4.html", focusX: .77 },
      { file: "amourlinen-5.html", focusX: .17 },
    ],
  },
  {
    slug: "lamu-slenis",
    name: "Lamu Slenis",
    firstDate: "2025",
    secondDate: "2026",
    description: "digital publication design",
    frames: [
      { file: "lamu-slenis-1.html", focusX: .25 },
      { file: "lamu-slenis-2.html", focusX: .74, lightFooter: "both" },
      { file: "lamu-slenis-3.html", focusX: .27 },
      { file: "lamu-slenis-4.html", focusX: .325 },
      { file: "lamu-slenis-5.html", focusX: .32 },
    ],
  },
  {
    slug: "sadria-metals",
    name: "Sadria Metals",
    firstDate: "2024-2025",
    secondDate: "2024-2025",
    description: "creative direction & brand identity",
    frames: [
      { file: "sadria-metals-1.html", focusX: .79, lightMenu: true },
      { file: "sadria-metals-2.html", focusX: .79, lightFooter: "both" },
      { file: "sadria-metals-3.html", focusX: .735, lightMenu: true, lightFooter: "both" },
      { file: "sadria-metals-4.html", focusX: .79, lightFooter: "both" },
      { file: "sadria-metals-5.html", focusX: .48 },
      { file: "sadria-metals-6.html", focusX: .76 },
      { file: "sadria-metals-7.html", focusX: .82 },
    ],
  },
  {
    slug: "hc-andersen",
    name: "HC Andersen",
    firstDate: "2025",
    secondDate: "2025",
    description: "digital design & illustration",
    frames: [
      { file: "hc-andersen-1.html", focusX: .375, lightMenu: true, lightFooter: "right" },
      { file: "hc-andersen-2.html", focusX: .31, lightMenu: true, lightFooter: "both" },
      { file: "hc-andersen-3.html", focusX: .33, lightMenu: true, lightFooter: "both" },
      { file: "hc-andersen-4.html", focusX: .46, lightMenu: true },
    ],
  },
  {
    slug: "eddies",
    name: "Eddie’s",
    firstDate: "2025",
    secondDate: "2025",
    description: "brand identity & packaging",
    // Brand introduction from the Eddie’s guidelines in Figma (4044:2790).
    galleryDescription: "At Eddie’s, our branding is inspired by a sense of playfulness and nostalgia—like a childhood daydream, but with a refined twist. We believe chocolate should bring a little joy, not just in taste but in the experience of unwrapping it. That’s why every detail, from our packaging to our playful messaging, is designed to spark curiosity and a smile.",
    frames: [
      { file: "eddies-1.html", focusX: .75 },
      { file: "eddies-2.html", focusX: .74 },
      { file: "eddies-3.html", focusX: .765 },
      { file: "eddies-4.html", focusX: .77 },
      { file: "eddies-5.html", focusX: .76 },
    ],
  },
];

const interactiveRows = new Set(projects.map((_, index) => index));
const list = document.querySelector("#project-list");
const stage = document.querySelector(".stage");
const stageArt = document.querySelector("#stage-art");
const galleryCopy = document.querySelector("#gallery-copy");
const infoView = document.querySelector("#info-view");
let activeSlug = null;
let showingMobileHome = false;
let frameIndex = 0;
let returnFocus = null;
let frameRequestId = 0;
// Keep the visible frame and a few decoded neighbours ready for instant swaps.
const frameCache = new Map();
const MAX_CACHED_FRAMES = 4;
const pendingUpgrades = new Set();
// A phone crop may show only one of two side-by-side photos. Watch the
// other preview too, in case rotating the phone brings it into view.
const visiblePhotos = new IntersectionObserver((changes, observer) => {
  for (const { target, isIntersecting } of changes) {
    if (!isIntersecting) continue;
    observer.unobserve(target);
    void upgradeImage(target);
  }
});
let upgradeTimer;
let visibleEntry = null;
let requestedFile = null;
let nextFile = null;
let hoverTimer = null;

function renderProjectList() {
  stage.style.setProperty("--project-count", projects.length);
  list.innerHTML = `
    ${projects.map((project, index) => `
      <${interactiveRows.has(index) ? "button" : "div"}
        class="project-row${interactiveRows.has(index) ? " is-selectable" : ""}"
        ${interactiveRows.has(index) ? 'type="button"' : ""}
        data-index="${index}"
        aria-describedby="date-${project.slug} service-${project.slug}"
        ${project.frames ? `data-slug="${project.slug}"` : ""}
        ${interactiveRows.has(index) ? `aria-label="Select ${project.name}" aria-pressed="false"` : 'aria-disabled="true"'}>
        <span class="project-line">
          <span class="project-cell project-number">${index + 1}</span>
          <span class="project-cell project-name">${project.name}</span>
          <span id="date-${project.slug}" class="project-cell project-date">${project.firstDate}${project.firstDate !== project.secondDate ? `<span class="mobile-date-end">–${project.secondDate}</span>` : ""}</span>
          <span class="project-cell project-end">${project.secondDate}</span>
          <span id="service-${project.slug}" class="project-cell project-description">${project.description}</span>
        </span>
      </${interactiveRows.has(index) ? "button" : "div"}>
    `).join("")}
  `;
}

function activeProject() {
  return projects.find((project) => project.slug === activeSlug) || null;
}

function frameRoot(frameDocument) {
  return frameDocument.querySelector("[data-frame-scale]")
    || frameDocument.querySelector("#board")
    || frameDocument.querySelector("#figmaCanvas > div")
    || frameDocument.querySelector("#canvas > #board");
}

function layoutFrameCopy(frame) {
  const scale = Number(frameRoot(frame.contentDocument)?.dataset.frameScale) || 1;
  galleryCopy.style.setProperty("--copy-scale", Math.max(1, scale));
  stageArt.style.setProperty("--copy-height", `${galleryCopy.offsetHeight}px`);
  const boundary = frame.contentDocument.querySelector("[data-copy-boundary]");
  const artwork = boundary?.closest("[data-fit-copy]");
  const gap = 12;
  if (artwork) {
    artwork.style.removeProperty("transform");
    const layout = getComputedStyle(stageArt);
    if (layout.getPropertyValue("--copy-stacked") !== "1") {
      const art = boundary.getBoundingClientRect();
      const availableBottom = frame.clientHeight - galleryCopy.offsetHeight - parseFloat(layout.paddingBottom) - gap;
      const scaleToFit = Math.min(1, Math.max(.7, (availableBottom - art.top) / art.height));
      if (scaleToFit < 1) {
        const transform = frame.contentWindow.getComputedStyle(artwork).transform;
        const origin = (art.top - artwork.getBoundingClientRect().top) / scale;
        artwork.style.transformOrigin = `center ${origin}px`;
        artwork.style.transform = `${transform === "none" ? "" : transform} scale(${scaleToFit})`;
      }
    }
  }
  const bottom = boundary ? Math.min(frame.clientHeight, boundary.getBoundingClientRect().bottom + gap) : 0;
  stageArt.style.setProperty("--copy-offset", `${bottom}px`);
}

function isMobileGallery() {
  return getComputedStyle(stage).getPropertyValue("--mobile-gallery").trim() === "1";
}

function prepareFrameInteractions(frame, slide) {
  let frameDocument;
  try {
    frameDocument = frame.contentDocument;
  } catch {
    return;
  }
  const root = frameRoot(frameDocument);
  if (!root) return;

  // Browsing artwork uses repeated clicks, which must not select or drag it.
  // Parent styles cannot cross the iframe document boundary.
  const interactionStyle = frameDocument.createElement("style");
  interactionStyle.textContent = `
    html, body, body * { -webkit-user-select: none !important; user-select: none !important; }
    img { -webkit-user-drag: none; }
    /* Some exports leave the old number column outside their grouped menu. */
    [data-mobile-crop] > p[class~="w-[7px]"] { visibility: hidden; }
  `;
  frameDocument.head.append(interactionStyle);
  for (const image of frameDocument.images) image.draggable = false;
  frameDocument.addEventListener("dragstart", (event) => event.preventDefault());

  const frameWindow = frame.contentWindow;
  const background = frameWindow.getComputedStyle(root).backgroundColor;
  for (const surface of [frameDocument.documentElement, frameDocument.body, root.parentElement]) {
    surface.style.backgroundColor = background;
  }
  // Center the desktop board. On phones keep the chosen subject in the crop.
  const fit = () => {
    const mobile = isMobileGallery();
    root.toggleAttribute("data-mobile-crop", mobile);
    const scale = Math.max(
      frameWindow.innerWidth / ARTBOARD.width,
      frameWindow.innerHeight / ARTBOARD.height,
    );
    root.style.width = `${ARTBOARD.width}px`;
    root.style.height = `${ARTBOARD.height}px`;
    root.style.position = "absolute";
    root.style.left = "50%";
    if (mobile) {
      const width = ARTBOARD.width * scale;
      const maxShift = Math.max(0, (width - frameWindow.innerWidth) / 2);
      const shift = Math.min(maxShift, Math.max(-maxShift, (.5 - slide.focusX) * width));
      root.style.left = `${frameWindow.innerWidth / 2 + shift}px`;
    }
    root.style.top = "50%";
    root.style.transform = `translate(-50%, -50%) scale(${scale})`;
    root.style.transformOrigin = "center center";
    root.dataset.frameScale = String(scale);
    if (visibleEntry?.frame === frame) layoutFrameCopy(frame);
  };

  fit();
  const groupedMenu = root.querySelector(":scope > .table")
    || root.querySelector(":scope > div > [data-project-row]")?.parentElement;
  if (groupedMenu) {
    groupedMenu.style.display = "none";
  } else {
    // Older exports place menu labels directly on the artboard. Nested text is artwork.
    const scale = Number(root.dataset.frameScale);
    const rootTop = root.getBoundingClientRect().top;
    const menuTops = [14.78, 48.69, 67.69, 86.69, 105.69, 124.69, 143.69, 162.69];
    for (const paragraph of root.querySelectorAll(":scope > p, :scope > [data-project-row] > p")) {
      const logicalTop = (paragraph.getBoundingClientRect().top - rootTop) / scale;
      if (menuTops.some((top) => Math.abs(logicalTop - top) < 2.5)) paragraph.style.visibility = "hidden";
    }
    root.querySelector(':scope > div[class~="bg-[#710b0b]"][class~="w-[1472px]"]')?.setAttribute("hidden", "");
  }
  frameWindow.addEventListener("resize", fit);
  frameWindow.visualViewport?.addEventListener("resize", fit);
}

function readFrameCopy(frame, fallbackDescription) {
  const description = document.createElement("div");
  description.className = "gallery-description";
  const credit = document.createElement("div");
  credit.className = "gallery-credit";

  // Figma exports paragraph breaks as separate elements or blank lines.
  function appendDescription(text, ink) {
    for (const part of text.trim().split(/\n\s*\n/)) {
      const paragraph = document.createElement("p");
      paragraph.textContent = part.trim();
      if (ink) paragraph.style.setProperty("--copy-ink", ink);
      description.append(paragraph);
    }
  }

  for (const block of frame.contentDocument.querySelectorAll("[data-project-copy]")) {
    const paragraphs = block.matches("p") ? [block] : block.querySelectorAll("p");
    for (const source of paragraphs) {
      const type = frame.contentWindow.getComputedStyle(source);
      if (!source.classList.contains("credit")) {
        appendDescription(source.textContent, type.color);
        continue;
      }

      const paragraph = document.createElement("p");
      paragraph.textContent = source.textContent.trim();
      paragraph.style.setProperty("--copy-ink", type.color);
      paragraph.style.setProperty("--copy-size", type.fontSize);
      paragraph.style.setProperty("--copy-family", type.fontFamily);
      paragraph.style.setProperty("--copy-weight", type.fontWeight);
      paragraph.style.setProperty("--copy-style", type.fontStyle);
      paragraph.style.setProperty("--copy-leading", type.lineHeight === "normal"
        ? "normal"
        : String(parseFloat(type.lineHeight) / parseFloat(type.fontSize)));
      const inset = Number.parseFloat(source.style.left) / ARTBOARD.width * 100;
      credit.style.setProperty("--credit-inset", `${inset}vw`);
      credit.append(paragraph);
    }
    block.remove();
  }
  if (!description.childElementCount && fallbackDescription) appendDescription(fallbackDescription);
  return [description, credit].filter((block) => block.childElementCount > 0);
}

function cancelImageUpgrades() {
  clearTimeout(upgradeTimer);
  visiblePhotos.disconnect();
  visiblePhotos.takeRecords();
  for (const image of pendingUpgrades) image.removeAttribute("src");
  pendingUpgrades.clear();
}

async function upgradeImage(preview) {
  // Decode in the same document without clearing the preview (notably in Safari).
  const image = preview.cloneNode();
  pendingUpgrades.add(image);
  image.fetchPriority = "high";
  image.src = preview.dataset.displaySrc;
  try {
    await image.decode();
    if (!pendingUpgrades.has(image) || !preview.isConnected) return;
    // The copy layout may have resized the artwork during the download.
    image.style.cssText = preview.style.cssText;
    image.dataset.displayLoaded = "true";
    preview.replaceWith(image);
  } catch {
    // A cancelled or failed download leaves the preview in place.
  } finally {
    pendingUpgrades.delete(image);
  }
}

function upgradeFrameImages(entry) {
  // Let the preview paint. Rapid clicks should skip full-size downloads entirely.
  upgradeTimer = setTimeout(() => {
    const previews = entry.frame.contentDocument.querySelectorAll("img[data-display-src]:not([data-display-loaded])");
    for (const preview of previews) visiblePhotos.observe(preview);
  }, 80);
}

function trimFrameCache() {
  for (const [file, entry] of frameCache) {
    if (frameCache.size <= MAX_CACHED_FRAMES) break;
    if (entry === visibleEntry || file === requestedFile || file === nextFile) continue;
    entry.frame.remove();
    frameCache.delete(file);
  }
}

function prepareFrame(project, index) {
  const slide = project.frames[index];
  const file = slide.file;
  const cached = frameCache.get(file);
  if (cached) {
    frameCache.delete(file);
    frameCache.set(file, cached);
    return cached;
  }
  const frame = document.createElement("iframe");
  frame.className = "project-frame";
  frame.title = `${project.name}, frame ${index + 1} of ${project.frames.length}`;
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  const entry = { file, frame, project, index, ready: false };
  entry.loaded = new Promise((resolve) => {
    frame.addEventListener("load", async () => {
      if (frameCache.get(file) !== entry) return resolve(false);
      prepareFrameInteractions(frame, slide);
      entry.copy = readFrameCopy(frame, project.galleryDescription);
      await Promise.all([...frame.contentDocument.images].map((image) => image.decode().catch(() => {})));
      if (frameCache.get(file) !== entry) return resolve(false);
      entry.ready = true;
      frame.dataset.prepared = "true";
      resolve(true);
    }, { once: true });
  });
  frameCache.set(file, entry);
  frame.src = `assets/figma/frames/${file}?v=${GALLERY_VERSION}`;
  stageArt.append(frame);
  trimFrameCache();
  return entry;
}

function renderFrame(index = 0) {
  const project = activeProject();
  if (!project?.frames?.length) return;
  showingMobileHome = false;
  frameIndex = (index + project.frames.length) % project.frames.length;
  const slide = project.frames[frameIndex];
  requestedFile = slide.file;
  nextFile = project.frames[(frameIndex + 1) % project.frames.length].file;
  cancelImageUpgrades();
  const requestId = ++frameRequestId;
  stageArt.hidden = false;
  stageArt.setAttribute("aria-busy", "true");
  const entry = prepareFrame(project, frameIndex);
  const show = () => {
    if (requestId !== frameRequestId || frameCache.get(entry.file) !== entry) return;
    if (visibleEntry && visibleEntry !== entry) {
      visibleEntry.frame.classList.remove("is-ready");
      visibleEntry.frame.setAttribute("aria-hidden", "true");
    }
    visibleEntry = entry;
    entry.frame.classList.add("is-ready");
    entry.frame.removeAttribute("aria-hidden");
    galleryCopy.replaceChildren(...entry.copy);
    galleryCopy.hidden = entry.copy.length === 0;
    stage.toggleAttribute("data-light-menu", Boolean(slide.lightMenu));
    stage.dataset.lightFooter = slide.lightFooter || "";
    stageArt.toggleAttribute("data-has-copy", !galleryCopy.hidden);
    layoutFrameCopy(entry.frame);
    // HC Andersen's original menu is white on the purple background.
    stage.style.setProperty("--gallery-ink", project.slug === "hc-andersen" ? "#fff" : "#2c2c2c");
    stageArt.setAttribute("aria-busy", "false");
    window.portfolioAnalytics?.showFrame(project.slug, entry.index + 1);
    upgradeFrameImages(entry);
    // Only the small previews are fetched for the next slide and hovered projects.
    prepareFrame(project, (entry.index + 1) % project.frames.length);
    trimFrameCache();
  };
  // A prepared frame switches within this click event, without loading a new
  // document, awaiting an animation, or waiting for its large images.
  if (entry.ready) show();
  else entry.loaded.then((ready) => { if (ready) show(); });
}

function selectProject(project, index = 0) {
  if (!project?.frames) return;
  activeSlug = project.slug;
  frameIndex = 0;
  stage.dataset.project = project.slug;
  document.querySelectorAll(".project-row[data-slug]").forEach((row) => {
    row.setAttribute("aria-pressed", String(row.dataset.slug === project.slug));
  });
  restoreProjectMarker();
  renderFrame(index);
}

function returnToIndex(focusRow = true) {
  const selectedRow = list.querySelector(`.project-row[data-slug="${activeSlug}"]`);
  activeSlug = null;
  showingMobileHome = false;
  frameIndex = 0;
  frameRequestId += 1;
  cancelImageUpgrades();
  requestedFile = nextFile = null;
  visibleEntry?.frame.classList.remove("is-ready");
  visibleEntry?.frame.setAttribute("aria-hidden", "true");
  visibleEntry = null;
  window.portfolioAnalytics?.clearFrame();
  stage.style.removeProperty("--gallery-ink");
  stageArt.hidden = true;
  stageArt.removeAttribute("data-has-copy");
  stageArt.style.removeProperty("--copy-offset");
  stageArt.style.removeProperty("--copy-height");
  galleryCopy.hidden = true;
  stage.removeAttribute("data-project");
  stage.removeAttribute("data-light-menu");
  stage.removeAttribute("data-light-footer");
  document.querySelectorAll(".project-row[data-slug]").forEach((row) => row.setAttribute("aria-pressed", "false"));
  list.querySelectorAll(".is-hovered").forEach((row) => row.classList.remove("is-hovered"));
  if (focusRow) selectedRow?.focus({ preventScroll: true });
}

function highlightRow(row) {
  list.querySelectorAll(".project-row").forEach((item) => item.classList.toggle("is-hovered", item === row));
}

function restoreProjectMarker() {
  highlightRow(list.querySelector('.project-row[aria-pressed="true"]'));
}

function showProjectByRow(rowIndex) {
  if (!interactiveRows.has(rowIndex)) return;
  selectProject(projects[rowIndex]);
  stageArt.focus({ preventScroll: true });
}

function openInfo() {
  if (!infoView.hidden) return;
  returnFocus = document.activeElement;
  infoView.hidden = false;
  document.body.classList.add("is-view-open");
  infoView.scrollTop = 0;
  infoView.querySelector("#info-title")?.focus();
  window.portfolioAnalytics?.showAbout();
}

function closeInfo() {
  infoView.hidden = true;
  document.body.classList.remove("is-view-open");
  if (returnFocus instanceof HTMLElement && document.contains(returnFocus)) returnFocus.focus();
  returnFocus = null;
}

renderProjectList();

list.addEventListener("pointermove", (event) => {
  if (event.pointerType === "touch") return;
  highlightRow(event.target.closest(".project-row"));
});

list.addEventListener("pointerleave", restoreProjectMarker);

list.addEventListener("pointerover", (event) => {
  if (event.pointerType === "touch") return;
  clearTimeout(hoverTimer);
  const row = event.target.closest(".project-row[data-slug]");
  if (!row || row.contains(event.relatedTarget)) return;
  hoverTimer = setTimeout(() => {
    const project = projects[Number(row.dataset.index)];
    if (project.slug !== activeSlug) prepareFrame(project, 0);
  }, 70);
});
list.addEventListener("pointerleave", () => clearTimeout(hoverTimer));
list.addEventListener("focusin", (event) => {
  const row = event.target.closest(".project-row[data-slug]");
  if (row) prepareFrame(projects[Number(row.dataset.index)], 0);
});

list.addEventListener("click", (event) => {
  const row = event.target.closest(".project-row[data-slug]");
  if (row) showProjectByRow(Number(row.dataset.index));
});

stageArt.addEventListener("click", (event) => {
  if (!activeSlug) return;
  if (isMobileGallery() && galleryCopy.contains(event.target)) return;
  renderFrame(frameIndex + 1);
});

window.addEventListener("message", (event) => {
  const frame = visibleEntry?.frame;
  if (!frame || event.source !== frame.contentWindow) return;
  const message = event.data;
  if (!message || message.source !== "agne-figma-frame") return;

  if (message.type === "next") {
    renderFrame(frameIndex + 1);
    return;
  }
  if (message.type === "previous") {
    renderFrame(frameIndex - 1);
    return;
  }
  if (message.type === "about") {
    openInfo();
    return;
  }
  if (message.type === "home") {
    returnToIndex();
    return;
  }
  if (message.type === "select") showProjectByRow(Number(message.index));
});

document.querySelector("#studio-link").addEventListener("click", openInfo);
document.querySelector("#about-link").addEventListener("click", openInfo);
document.querySelector("#info-view [data-home]").addEventListener("click", closeInfo);

window.addEventListener("keydown", (event) => {
  if (!infoView.hidden && event.key === "Escape") {
    closeInfo();
    return;
  }
  if (!infoView.hidden && event.key === "Tab") {
    const focusable = [...infoView.querySelectorAll("button, a[href]")];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const activeIndex = focusable.indexOf(document.activeElement);
    if (event.shiftKey && (document.activeElement === first || activeIndex === -1)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && (document.activeElement === last || activeIndex === -1)) {
      event.preventDefault();
      first?.focus();
    }
    return;
  }
  if (!activeSlug || !infoView.hidden) return;
  if (event.key === "ArrowLeft") renderFrame(frameIndex - 1);
  if (event.key === "ArrowRight") renderFrame(frameIndex + 1);
  if (event.key === "Escape") returnToIndex();
});

function syncHomeLayout(mobile) {
  if (mobile && !activeSlug) {
    selectProject(projects[0]);
    showingMobileHome = true;
  } else if (!mobile && showingMobileHome) {
    returnToIndex(false);
  }
}

let mobileLayout = isMobileGallery();
window.addEventListener("resize", () => {
  const mobile = isMobileGallery();
  if (mobile === mobileLayout) return;
  mobileLayout = mobile;
  syncHomeLayout(mobile);
});

const preview = new URLSearchParams(location.search);
const previewProject = projects.find((project) => project.slug === preview.get("project"));
if (previewProject) {
  const index = Number(preview.get("frame")) - 1;
  selectProject(previewProject, Number.isInteger(index) && index >= 0 && index < previewProject.frames.length ? index : 0);
} else {
  syncHomeLayout(mobileLayout);
}
