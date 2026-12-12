const ARTBOARD = { x: 0, y: 0, width: 1512, height: 982 };
const GALLERY_VERSION = "20261212.4";

// For portrait photos, focus is the horizontal object-position (%) and
// optional height limits are in vw. Screenshots without a crop stay intact.
const projects = [
  {
    slug: "amourlinen",
    name: "AmourLinen",
    firstDate: "2025-2026",
    secondDate: "2025-2026",
    description: "brand identity & visual collateral",
    frames: [
      { file: "amourlinen-1.html", focus: 81, minHeight: 142 },
      { file: "amourlinen-2.html", sheet: "shop" },
      { file: "amourlinen-3.html", sheet: "campaign" },
      { file: "amourlinen-4.html", focus: 53 },
      { file: "amourlinen-5.html", sheet: "campaign" },
    ],
  },
  {
    slug: "lamu-slenis",
    name: "Lamu Slenis",
    firstDate: "2025",
    secondDate: "2026",
    description: "digital publication design",
    frames: [
      { file: "lamu-slenis-1.html", sheet: "covers" },
      { file: "lamu-slenis-2.html", sheet: "feature" },
      { file: "lamu-slenis-3.html", sheet: "spread" },
      { file: "lamu-slenis-4.html", sheet: "spread" },
      { file: "lamu-slenis-5.html", sheet: "spread" },
    ],
  },
  {
    slug: "sadria-metals",
    name: "Sadria Metals",
    firstDate: "2024-2025",
    secondDate: "2024-2025",
    description: "creative direction & brand identity",
    frames: [
      { file: "sadria-metals-1.html", focus: 100 },
      { file: "sadria-metals-2.html", sheet: "pair" },
      { file: "sadria-metals-3.html", focus: 50 },
      { file: "sadria-metals-4.html", sheet: "pair" },
      { file: "sadria-metals-5.html", focus: 54, minHeight: 148 },
      { file: "sadria-metals-6.html", focus: 50 },
      { file: "sadria-metals-7.html" },
    ],
  },
  {
    slug: "hc-andersen",
    name: "HC Andersen",
    firstDate: "2025",
    secondDate: "2025",
    description: "digital design & illustration",
    frames: [
      { file: "hc-andersen-1.html", sheet: "stories" },
      { file: "hc-andersen-2.html", sheet: "reader" },
      { file: "hc-andersen-3.html", sheet: "book" },
      { file: "hc-andersen-4.html", focus: 48, maxHeight: 130 },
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
      { file: "eddies-1.html", focus: 59 },
      { file: "eddies-2.html", focus: 49 },
      { file: "eddies-3.html", focus: 50, maxHeight: 153 },
      { file: "eddies-4.html", focus: 52 },
      { file: "eddies-5.html" },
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
const pendingUpgrades = new Map();
// Only decode full-size photos that are visible in the viewport.
const visiblePhotos = new IntersectionObserver((changes, observer) => {
  for (const { target, isIntersecting } of changes) {
    if (!isIntersecting) continue;
    observer.unobserve(target);
    const src = target.dataset.displaySrc;
    if (!target.dataset.displayLoaded && !pendingUpgrades.has(src)) void upgradeImage(target);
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

// Match the mobile layout in styles.css even if Safari runs this script
// before the stylesheet arrives. The opening photo must not depend on CSS timing.
const mobileGallery = window.matchMedia(
  "(max-width: 800px), (pointer: coarse) and (max-width: 1000px) and (max-height: 510px)"
);

// Keep paired photos together. For single images, trim the desktop space
// reserved for navigation and copy, leaving a small border around inset art.
function mobileArtworkBounds(root) {
  const images = root.querySelectorAll("img[data-display-src]");
  if (images.length !== 1) return ARTBOARD;
  const board = root.getBoundingClientRect();
  const image = images[0].getBoundingClientRect();
  const inset = image.height < board.height - 1 ? 20 : 0;
  const x = Math.max(0, image.left - board.left - inset);
  const y = Math.max(0, image.top - board.top - inset);
  const right = Math.min(board.width, image.right - board.left + inset);
  const bottom = Math.min(board.height, image.bottom - board.top + inset);
  return { x, y, width: right - x, height: bottom - y };
}

// In portrait, fill the space below the menu with a focal crop, or stack
// intact panels along the original artwork's gutters. Landscape keeps the spread.
const portraitPhone = window.matchMedia("(max-width: 600px) and (orientation: portrait)");

function createPhoneLayout(frame, slide, root) {
  const doc = root.ownerDocument;
  const sources = root.querySelectorAll("img[data-display-src]");
  const sheet = doc.createElement("div");
  sheet.className = "phone-sheet";

  function photo(index = 0) {
    const source = sources[index];
    const image = doc.createElement("img");
    image.alt = sheet.childElementCount && sources.length === 1 ? "" : source.alt;
    image.draggable = false;
    image.dataset.displaySrc = source.dataset.displaySrc;
    if (source.dataset.displayLoaded) image.dataset.displayLoaded = "true";
    image.src = source.src;
    return image;
  }

  if (slide.focus != null) {
    const image = photo();
    image.style.objectPosition = `${slide.focus}% center`;
    sheet.append(image);
    frame.style.setProperty("--min-photo-height", `${slide.minHeight ?? 129}vw`);
    frame.style.setProperty("--max-photo-height", `${slide.maxHeight ?? 182}vw`);
    return sheet;
  }

  // Crops are [left, top, right, bottom] in source pixels. Layout units are
  // percentages of the screen width, so previews and originals align exactly.
  const gap = 2.4;
  const bleed = { x: 0, width: 100, space: 0 };
  let height = 0;
  function panel([w, h], crop, { x = gap, width = 100 - 2 * gap, space = gap, index = 0 } = {}) {
    const [left, top, right, bottom] = crop ?? [0, 0, w, h];
    const scale = width / (right - left);
    const tile = doc.createElement("div");
    const image = photo(index);
    const tileHeight = (bottom - top) * scale;
    tile.style.cssText = `left:${x}vw; top:${height + space}vw; width:${width}vw; height:${tileHeight}vw`;
    image.style.cssText = `left:${-left * scale}vw; top:${-top * scale}vw; width:${w * scale}vw; height:${h * scale}vw`;
    tile.append(image);
    sheet.append(tile);
    height += space + tileHeight;
  }

  switch (slide.sheet) {
    case "shop":
      for (const y of [0, 1115]) {
        for (const x of [0, 1702]) panel([3369, 2195], [x, y, x + 1667, y + 1079]);
      }
      height += gap;
      break;
    case "campaign":
      for (const x of [0, 2223]) panel([4416, 1546], [x, 0, x + 2193, 1546]);
      height += gap;
      break;
    case "covers":
      panel([1190, 1514], null, { x: 0, width: 80, space: 0, index: 1 });
      panel([2283, 2946], null, { x: 14, width: 86 });
      break;
    case "feature":
      panel([4536, 2946], [2444, 0, 4536, 2946], bleed);
      panel([4536, 2946], [0, 0, 2442, 2946], bleed);
      break;
    case "spread":
      for (const x of [0, 1622]) panel([3244, 2107], [x, 0, x + 1622, 2107], bleed);
      break;
    case "pair":
      panel([1554, 2155], null, { x: 14, width: 72, space: 0 });
      panel([2283, 2946], null, { x: 0, width: 100, index: 1 });
      break;
    case "stories":
      for (const x of [0, 2236]) panel([4420, 2179], [x, 0, x + 2184, 2179]);
      height += gap;
      break;
    case "reader":
      panel([4284, 1815], [0, 0, 1695, 1815]);
      panel([4284, 1815], [1725, 0, 4284, 1815]);
      height += gap;
      break;
    case "book":
      panel([4419, 2233], [0, 0, 2184, 1415]);
      panel([4419, 2233], [2227, 0, 4419, 2233]);
      height += gap;
      break;
  }
  frame.style.setProperty("--sheet-ratio", 100 / height);
  return sheet;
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
    [data-mobile-crop] img { object-fit: cover; }
    .phone-sheet { position: absolute; inset: 0; overflow: hidden; }
    .phone-sheet > img { inset: 0; width: 100%; height: 100%; }
    .phone-sheet > div { position: absolute; overflow: hidden; }
    .phone-sheet img { position: absolute; display: block; max-width: none; object-fit: cover; }
    [data-portrait] { display: none; }
    /* Some exports leave the old number column outside their grouped menu. */
    [data-mobile-crop] > p[class~="w-[7px]"] { visibility: hidden; }
  `;
  frameDocument.head.append(interactionStyle);
  for (const image of frameDocument.images) image.draggable = false;
  frameDocument.addEventListener("dragstart", (event) => event.preventDefault());

  const frameWindow = frame.contentWindow;
  const background = frameWindow.getComputedStyle(root).backgroundColor;
  frame.style.setProperty("--paper-color", background);
  for (const surface of [frameDocument.documentElement, frameDocument.body, root.parentElement]) {
    surface.style.backgroundColor = background;
  }
  root.style.width = `${ARTBOARD.width}px`;
  root.style.height = `${ARTBOARD.height}px`;
  root.style.position = "absolute";
  // The embedded Figma exports can already be scaled when the frame loads.
  root.style.transform = "none";
  const artwork = mobileArtworkBounds(root);
  frame.style.setProperty("--art-ratio", artwork.width / artwork.height);

  let sheet;
  const fit = () => {
    const mobile = mobileGallery.matches;
    const portrait = portraitPhone.matches && (slide.sheet != null || slide.focus != null);
    if (portrait && !sheet) {
      sheet = createPhoneLayout(frame, slide, root);
      frameDocument.body.append(sheet);
    }
    if (sheet) sheet.hidden = !portrait;
    root.toggleAttribute("data-portrait", portrait);
    frame.toggleAttribute("data-photo", portrait && !slide.sheet);
    frame.toggleAttribute("data-sheet", portrait && !!slide.sheet);
    root.toggleAttribute("data-mobile-crop", mobile);
    // Scale uniformly: show the whole work on phones, keep the desktop crop.
    const scale = mobile ? frameWindow.innerWidth / artwork.width : Math.max(
      frameWindow.innerWidth / ARTBOARD.width,
      frameWindow.innerHeight / ARTBOARD.height,
    );
    root.style.left = mobile ? `${-artwork.x * scale}px` : "50%";
    root.style.top = mobile ? `${-artwork.y * scale}px` : "50%";
    root.style.transformOrigin = mobile ? "top left" : "center center";
    root.style.transform = mobile ? `scale(${scale})` : `translate(-50%, -50%) scale(${scale})`;
    root.dataset.frameScale = String(scale);
    if (visibleEntry?.frame === frame) layoutFrameCopy(frame);
  };

  const groupedMenu = root.querySelector(":scope > .table")
    || root.querySelector(":scope > div > [data-project-row]")?.parentElement;
  if (groupedMenu) {
    groupedMenu.style.display = "none";
  } else {
    // Older exports place menu labels directly on the artboard. Nested text is artwork.
    const rootTop = root.getBoundingClientRect().top;
    const menuTops = [14.78, 48.69, 67.69, 86.69, 105.69, 124.69, 143.69, 162.69];
    for (const paragraph of root.querySelectorAll(":scope > p, :scope > [data-project-row] > p")) {
      const logicalTop = paragraph.getBoundingClientRect().top - rootTop;
      if (menuTops.some((top) => Math.abs(logicalTop - top) < 2.5)) paragraph.style.visibility = "hidden";
    }
    root.querySelector(':scope > div[class~="bg-[#710b0b]"][class~="w-[1472px]"]')?.setAttribute("hidden", "");
  }
  fit();
  frameWindow.addEventListener("resize", fit);
  frameWindow.visualViewport?.addEventListener("resize", fit);
  return fit;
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
  for (const image of pendingUpgrades.values()) image.removeAttribute("src");
  pendingUpgrades.clear();
}

async function upgradeImage(preview) {
  // Decode in the same document without clearing the preview (notably in Safari).
  const image = preview.cloneNode();
  const src = preview.dataset.displaySrc;
  pendingUpgrades.set(src, image);
  image.fetchPriority = "high";
  image.src = src;
  try {
    await image.decode();
    if (pendingUpgrades.get(src) !== image || !preview.isConnected) return;
    // The copy layout may have resized the artwork during the download.
    image.style.cssText = preview.style.cssText;
    image.dataset.displayLoaded = "true";
    preview.replaceWith(image);
    // One decode for all pieces of a spread and for the rotated layout.
    for (const copy of image.ownerDocument.images) {
      if (copy === image || copy.dataset.displaySrc !== src) continue;
      visiblePhotos.unobserve(copy);
      copy.src = src;
      copy.dataset.displayLoaded = "true";
    }
  } catch {
    // A cancelled or failed download leaves the preview in place.
  } finally {
    if (pendingUpgrades.get(src) === image) pendingUpgrades.delete(src);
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
      entry.fit = prepareFrameInteractions(frame, slide);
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
  requestedFile = project.frames[frameIndex].file;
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
    stageArt.toggleAttribute("data-has-copy", !galleryCopy.hidden);
    stageArt.style.setProperty("--art-background", entry.frame.style.getPropertyValue("--paper-color"));
    layoutFrameCopy(entry.frame);
    // A previous slide's notes may have scrolled the new photo above the viewport.
    if (mobileGallery.matches && entry.frame.getBoundingClientRect().top < 0) {
      entry.frame.scrollIntoView({ block: "start" });
    }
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
  stageArt.hidden = true;
  stageArt.removeAttribute("data-has-copy");
  stageArt.style.removeProperty("--art-background");
  stageArt.style.removeProperty("--copy-offset");
  stageArt.style.removeProperty("--copy-height");
  galleryCopy.hidden = true;
  stage.removeAttribute("data-project");
  document.querySelectorAll(".project-row[data-slug]").forEach((row) => row.setAttribute("aria-pressed", "false"));
  if (focusRow) selectedRow?.focus({ preventScroll: true });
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

// Keep native scrolling, pinch zoom and text selection. Only a deliberate
// horizontal swipe on the artwork changes slides.
let swipeStart = null;
stageArt.addEventListener("touchstart", (event) => {
  swipeStart = mobileGallery.matches && event.touches.length === 1 && !galleryCopy.contains(event.target)
    ? event.touches[0] : null;
}, { passive: true });
stageArt.addEventListener("touchend", (event) => {
  const start = swipeStart;
  swipeStart = null;
  if (!start || event.touches.length || window.visualViewport?.scale > 1) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - start.clientX;
  const dy = end.clientY - start.clientY;
  if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  event.preventDefault(); // Don't also advance on a synthesized tap.
  renderFrame(frameIndex + (dx < 0 ? 1 : -1));
}, { passive: false });

stageArt.addEventListener("click", (event) => {
  if (!activeSlug) return;
  if (mobileGallery.matches && galleryCopy.contains(event.target)) return;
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

mobileGallery.addEventListener("change", (event) => syncHomeLayout(event.matches));
// WebKit can deliver the iframe resize before the parent changes orientation.
portraitPhone.addEventListener("change", () => {
  for (const entry of frameCache.values()) entry.fit?.();
  if (visibleEntry?.file === requestedFile) {
    clearTimeout(upgradeTimer);
    upgradeFrameImages(visibleEntry);
  }
});

const preview = new URLSearchParams(location.search);
const previewProject = projects.find((project) => project.slug === preview.get("project"));
if (previewProject) {
  const index = Number(preview.get("frame")) - 1;
  selectProject(previewProject, Number.isInteger(index) && index >= 0 && index < previewProject.frames.length ? index : 0);
} else {
  syncHomeLayout(mobileGallery.matches);
}
