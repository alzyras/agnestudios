const ARTBOARD = { x: 0, y: 0, width: 1512, height: 982 };
const GALLERY_VERSION = "20261217.9";

// On phones, focus is the horizontal object-position (%) for full-bleed photos.
// Editorial sheets keep their individual panels intact.
const projects = [
  {
    slug: "elle",
    name: "ELLE",
    date: "2026",
    location: "Vilnius",
    description: "editorial design & layout",
    frames: [
      { file: "elle-1.html", sheet: "cover" },
      { file: "elle-2.html", sheet: "editorial", pages: 2 },
      { file: "elle-3.html", sheet: "cover" },
      { file: "elle-4.html", sheet: "editorial", pages: 2 },
    ],
  },
  {
    slug: "amourlinen",
    name: "AmourLinen",
    date: "2025-2026",
    location: "Vilnius",
    description: "brand identity & visual collateral",
    frames: [
      { file: "amourlinen-1.html", focus: 81 },
      { file: "amourlinen-2.html", sheet: "shop", pages: 2 },
      { file: "amourlinen-3.html", sheet: "campaign" },
      { file: "amourlinen-4.html", focus: 53 },
      { file: "amourlinen-5.html", sheet: "campaign", stripHeight: 1264 },
    ],
  },
  {
    slug: "lamu-slenis",
    name: "Lamu Slenis",
    date: "2025",
    location: "Vilnius",
    description: "digital publication design",
    frames: [
      { file: "lamu-slenis-1.html", sheet: "covers", pages: 2 },
      { file: "lamu-slenis-2.html", sheet: "feature", pages: 2 },
      { file: "lamu-slenis-3.html", sheet: "spread", pages: 2 },
      { file: "lamu-slenis-4.html", sheet: "spread", pages: 2 },
      { file: "lamu-slenis-5.html", sheet: "spread", pages: 2 },
    ],
  },
  {
    slug: "sadria-metals",
    name: "Sadria Metals",
    date: "2024-2025",
    location: "Copenhagen",
    description: "creative direction & brand identity",
    frames: [
      { file: "sadria-metals-1.html", sheet: "studio", film: "assets/video/sadria-clara" },
      { file: "sadria-metals-2.html", sheet: "pair" },
      { file: "sadria-metals-3.html", focus: 50 },
      { file: "sadria-metals-4.html", sheet: "pair" },
      { file: "sadria-metals-5.html", focus: 60 },
      { file: "sadria-metals-6.html", focus: 50 },
      { file: "sadria-metals-7.html" },
    ],
  },
  {
    slug: "hc-andersen",
    name: "HC Andersen",
    date: "2025",
    location: "Copenhagen",
    description: "digital design & illustration",
    frames: [
      { file: "hc-andersen-1.html", sheet: "stories" },
      { file: "hc-andersen-2.html", sheet: "reader", pages: 3 },
      { file: "hc-andersen-3.html", sheet: "book" },
      { file: "hc-andersen-4.html", sheet: "site" },
    ],
  },
  {
    slug: "eddies",
    name: "Eddie’s",
    date: "2025",
    location: "Copenhagen",
    description: "brand identity & packaging",
    // Brand introduction from the Eddie’s guidelines in Figma (4044:2790).
    galleryDescription: "At Eddie’s, our branding is inspired by a sense of playfulness and nostalgia—like a childhood daydream, but with a refined twist. We believe chocolate should bring a little joy, not just in taste but in the experience of unwrapping it. That’s why every detail, from our packaging to our playful messaging, is designed to spark curiosity and a smile.",
    frames: [
      { file: "eddies-1.html", focus: 59 },
      { file: "eddies-2.html", focus: 49 },
      { file: "eddies-3.html", focus: 50 },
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
let frameIndex = 0;
let returnFocus = null;
let frameRequestId = 0;
// Keep the visible frame and a few decoded neighbours ready for instant swaps.
const frameCache = new Map();
const MAX_CACHED_FRAMES = 5;
const saveData = navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType);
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
        aria-describedby="date-${project.slug} service-${project.slug} location-${project.slug}"
        ${project.frames ? `data-slug="${project.slug}"` : ""}
        ${interactiveRows.has(index) ? `aria-label="Select ${project.name}" aria-pressed="false"` : 'aria-disabled="true"'}>
        <span class="project-line">
          <span class="project-cell project-number">${index + 1}</span>
          <span class="project-cell project-name">${project.name}</span>
          <span id="date-${project.slug}" class="project-cell project-date">${project.date}</span>
          <span id="service-${project.slug}" class="project-cell project-description">${project.description}</span>
          <span id="location-${project.slug}" class="project-cell project-location">${project.location}</span>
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
  stageArt.style.setProperty("--copy-height", `${galleryCopy.offsetHeight}px`);
  const layout = getComputedStyle(stageArt);
  const stacked = layout.getPropertyValue("--copy-stacked").trim() === "1";
  const gap = 12;
  // Fit each cover inside its own half, clear of the menu and left-hand copy.
  const covers = frame.contentDocument.querySelectorAll("[data-cover]");
  if (covers.length && !mobileGallery.matches) {
    const board = frameRoot(frame.contentDocument).getBoundingClientRect();
    const top = list.offsetTop + list.offsetHeight + 20;
    const half = frame.clientWidth / 2;
    for (const cover of covers) {
      const left = cover.dataset.cover === "left";
      const notes = left && !stacked ? galleryCopy.offsetHeight + gap : 0;
      const space = Math.max(1, frame.clientHeight - top - notes - parseFloat(layout.paddingBottom));
      const width = half * (left ? .6 : .9);
      cover.style.left = `${(half * (left ? .5 : 1.5) - width / 2 - board.left) / scale}px`;
      cover.style.top = `${(top - board.top) / scale}px`;
      cover.style.width = `${width / scale}px`;
      cover.style.height = `${space / scale}px`;
    }
  }
  // These single spreads must fit between the menu and the notes, even on
  // wide displays where the full-bleed artboard extends past the viewport.
  const spread = frame.contentDocument.querySelector("[data-fit-stage]");
  if (spread) {
    spread.style.removeProperty("transform");
    if (!mobileGallery.matches) {
      const rect = spread.getBoundingClientRect();
      const top = list.offsetTop + list.offsetHeight + 20;
      const reserve = stacked || galleryCopy.hidden ? 0 : galleryCopy.offsetHeight + gap;
      const space = Math.max(1, frame.clientHeight - top - reserve - parseFloat(layout.paddingBottom));
      const ratio = Math.min(1, (frame.clientWidth - 40) / rect.width, space / rect.height);
      const dy = (top + space / 2 - (rect.top + rect.height / 2)) / scale;
      spread.style.transform = `translateY(${dy}px) scale(${ratio})`;
    }
  }
  const boundary = frame.contentDocument.querySelector("[data-copy-boundary]");
  const artwork = boundary?.closest("[data-fit-copy]");
  if (artwork) {
    artwork.style.removeProperty("transform");
    if (!stacked) {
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

// A phone page is a view of an existing slide, not a second download.
// Keep desktop frame numbers stable for direct links and rotation.
const portraitPhone = window.matchMedia("(max-width: 600px) and (orientation: portrait)");
const phoneOrder = {
  "sadria-metals": [[0], [1, 0], [1, 1], [2], [3, 0], [3, 1], [5], [4], [6]],
};
let phonePage = 0;

function advanceFrame(direction) {
  const project = activeProject();
  if (!project) return;
  if (!portraitPhone.matches) return renderFrame(frameIndex + direction);
  const order = phoneOrder[project.slug] ?? project.frames.flatMap((slide, i) =>
    Array.from({ length: slide.pages ?? 1 }, (_, page) => [i, page]));
  const current = order.findIndex(([i, page = 0]) => i === frameIndex && page === phonePage);
  const [i, page = 0] = order[(current + direction + order.length) % order.length];
  renderFrame(i, page);
}

function createPhoneLayout(frame, slide, root, page) {
  const doc = root.ownerDocument;
  const sources = root.querySelectorAll("img[data-display-src]");
  const sheet = doc.createElement("div");
  sheet.className = "phone-sheet";
  function photo(index = 0) {
    const image = doc.createElement("img");
    image.alt = sources[index].alt;
    image.draggable = false;
    image.src = sources[index].src;
    return image;
  }
  if (slide.focus != null || (slide.sheet === "pair" && page)) {
    // Keep art-directed sources responsive when the phone rotates.
    const picture = sources[0].closest("picture")?.cloneNode(true);
    const image = picture ? picture.querySelector("img") : photo(slide.sheet === "pair" ? 1 : 0);
    if (picture) image.removeAttribute("style");
    image.style.objectPosition = `${slide.focus ?? 50}% center`;
    sheet.append(picture ?? image);
    return sheet;
  }

  if (slide.sheet === "cover") {
    sheet.classList.add("single-cover");
    sheet.append(photo());
    return sheet;
  }

  // Keep the entire magazine spread on one moving surface, including its gutter.
  if (["covers", "feature", "spread", "editorial"].includes(slide.sheet)) {
    const strip = doc.createElement("div");
    strip.className = "magazine-strip";
    if (slide.sheet === "covers") {
      strip.classList.add("magazine-covers");
      strip.append(photo(1), photo(0));
    } else {
      const image = photo();
      const aspect = sources[0].naturalWidth / sources[0].naturalHeight || 1512 / 982;
      // A single, consistent scale on both sides, including the unequal feature pages.
      const width = slide.sheet === "editorial" ? 180 : 200;
      strip.style.width = `min(${width}vw, ${aspect * 100}vh)`;
      strip.append(image);
    }
    sheet.append(strip);
    return sheet;
  }

  // Crop in source coordinates. Each group scales uniformly to the space
  // between the two menus, even on shorter phones.
  const group = doc.createElement("div");
  sheet.append(group);
  let height = 0;
  function panel([w, h], [left, top, right, bottom] = [0, 0, w, h], x = 0, width = 100, y = height, index = 0) {
    const tile = doc.createElement("div");
    const image = photo(index);
    const scale = width / (right - left);
    const tileHeight = (bottom - top) * scale;
    tile.style.cssText = `left:${x}cqw;top:${y}cqw;width:${width}cqw;height:${tileHeight}cqw`;
    image.style.cssText = `left:${-left * scale}cqw;top:${-top * scale}cqw;width:${w * scale}cqw;height:${h * scale}cqw`;
    tile.append(image);
    group.append(tile);
    height = Math.max(height, y + tileHeight);
  }
  let width = 100;
  switch (slide.sheet) {
    case "studio":
      sheet.classList.add("studio");
      sheet.replaceChildren(photo());
      return sheet;
    case "pair":
      panel([1554, 2155]);
      break;
    case "shop": {
      width = 91;
      const x = page * 1702;
      for (const y of [0, 1115]) panel([3369, 2195], [x, y, x + 1667, y + 1079], 0, 100, y ? height + 2 : 0);
      break;
    }
    case "campaign": {
      const h = slide.stripHeight ?? 1546;
      for (const x of [0, 2223]) panel([4416, h], [x, 0, x + 2193, h], 0, 100, x ? height + 2 : 0);
      break;
    }
    case "stories":
      width = 90.5;
      for (const x of [0, 2236]) panel([4420, 2179], [x, 0, x + 2184, 2179], 0, 100, x ? height + 2 : 0);
      break;
    case "reader":
      width = 90.5;
      for (const x of [0, 1725, 3450]) {
        const end = Math.min(x + 1695, 4284);
        panel([4284, 1815], [x, 0, end, 1815], (x / 1725 - page) * 102.5 + (x === 3450 ? 25 : 0), (end - x) / 16.95, 0);
      }
      break;
    case "book":
      width = 90.5;
      panel([4419, 2233], [0, 0, 2184, 1415]);
      panel([4419, 2233], [2227, 0, 4419, 2233], 0, 100, height + 2);
      break;
    case "site": {
      const forest = photo();
      forest.alt = "";
      forest.style.objectPosition = "left center";
      sheet.prepend(forest);
      width = 90.5;
      panel([2400, 1180], [786, 152, 1560, 1026]);
      break;
    }
  }
  group.style.cssText = `width:min(${width}vw, ${10000 / height}vh);aspect-ratio:100/${height}`;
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
    .phone-sheet > img, .phone-sheet > picture > img { inset: 0; width: 100%; height: 100%; }
    .phone-sheet:not([hidden]) { display: grid; place-items: center; }
    .phone-sheet > div { position: relative; container-type: inline-size; }
    .phone-sheet > div > div { position: absolute; overflow: hidden; }
    .phone-sheet img { position: absolute; display: block; max-width: none; object-fit: cover; }
    .phone-sheet.single-cover > img { inset: 0 4%; width: 92%; object-fit: contain; }
    .phone-sheet > .magazine-strip {
      display: flex; justify-self: start; width: 200vw; min-width: 100vw; height: 100%;
      transform: translate3d(var(--drag, 0px), 0, 0);
      transition: transform 320ms cubic-bezier(.22,.75,.22,1);
    }
    .phone-sheet[data-page="1"] > .magazine-strip {
      transform: translate3d(calc(100vw - 100% + var(--drag, 0px)), 0, 0);
    }
    .phone-sheet .magazine-strip img { position: static; width: 100%; height: 100%; object-fit: contain; }
    .phone-sheet .magazine-covers img { flex: none; width: 85vw; margin-inline: 7.5vw; }
    .phone-sheet .magazine-strip.dragging { transition: none; }
    @media (prefers-reduced-motion: reduce) { .phone-sheet .magazine-strip { transition: none; } }
    [data-phone-layout] { display: none; }
    .campaign-film {
      position: absolute; inset: 0; width: 100%; height: 100%; max-width: none; object-fit: cover;
      pointer-events: none; opacity: 0; transition: opacity 320ms ease;
    }
    .campaign-film.playing { opacity: 1; }
    .phone-sheet.studio > img,
    .phone-sheet.studio:not([hidden]) ~ .campaign-film {
      width: 100vh; height: 100vw; top: 50%; left: 50%;
      transform: translate(-50%, -50%) rotate(90deg);
    }
    /* Some exports leave the old number column outside their grouped menu. */
    p[class~="left-[20px]"][class~="w-[7px]"] { display: none; }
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
  for (const cover of root.querySelectorAll("[data-cover]")) cover.dataset.originalStyle = cover.style.cssText;
  const artwork = mobileArtworkBounds(root);
  frame.style.setProperty("--art-ratio", artwork.width / artwork.height);

  let sheet;
  const fit = () => {
    const mobile = mobileGallery.matches;
    if (mobile && slide.sheet === "covers") {
      for (const cover of root.querySelectorAll("[data-cover]")) {
        cover.style.cssText = cover.dataset.originalStyle;
      }
    }
    const page = portraitPhone.matches ? Number(frame.dataset.page || 0) : 0;
    const paired = portraitPhone.matches && slide.sheet === "pair" && page === 1;
    const photo = mobile && (slide.focus != null || paired ||
      (portraitPhone.matches && (slide.sheet === "site" || slide.sheet === "studio")));
    const panels = portraitPhone.matches && !!slide.sheet;
    const useSheet = photo || panels;
    if (useSheet && sheet?.querySelector(".magazine-strip")) {
      sheet.dataset.page = page;
    } else if (useSheet && sheet?.dataset.page !== String(page)) {
      sheet?.remove();
      sheet = createPhoneLayout(frame, slide, root, page);
      sheet.dataset.page = page;
      frameDocument.body.insertBefore(sheet, frameDocument.querySelector(".campaign-film"));
    }
    if (sheet) sheet.hidden = !useSheet;
    root.toggleAttribute("data-phone-layout", useSheet);
    frame.toggleAttribute("data-photo", photo);
    frame.toggleAttribute("data-sheet", panels);

    root.toggleAttribute("data-mobile-crop", mobile);
    // Scale uniformly: show the whole work on phones, keep the desktop crop.
    const fitBoard = ["cover", "editorial"].includes(slide.sheet) ? Math.min : Math.max;
    const scale = mobile ? frameWindow.innerWidth / artwork.width : fitBoard(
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
      const inset = Number.parseFloat(source.style.left) / ARTBOARD.width * 100;
      credit.style.setProperty("--credit-inset", `${inset}vw`);
      credit.append(paragraph);
    }
    block.remove();
  }
  if (!description.childElementCount && fallbackDescription) appendDescription(fallbackDescription);
  return [description, credit].filter((block) => block.childElementCount > 0);
}

async function decodePhoto(image) {
  // Use one sharp source from the first paint. Only fetch the tiny preview
  // if the network or decoder fails, never as a visible intermediate step.
  try {
    await image.decode();
  } catch {
    if (!image.isConnected || !image.dataset.preview) return;
    image.src = image.dataset.preview;
    await image.decode().catch(() => {});
  }
}

function trimFrameCache() {
  for (const [file, entry] of frameCache) {
    if (frameCache.size <= MAX_CACHED_FRAMES) break;
    if (entry === visibleEntry || file === requestedFile || file === nextFile) continue;
    entry.frame.remove();
    frameCache.delete(file);
  }
}

// Keep a single player above the still in both phone views. Cached frames
// only get a video source when actually shown, never on hover or preload.
function syncFilm() {
  const entry = visibleEntry;
  if (!entry) return;
  const { film } = entry.project.frames[entry.index];
  if (!film) return;
  if (document.hidden || !infoView.hidden) {
    entry.video?.pause();
    return;
  }
  if (!entry.video) {
    const doc = entry.frame.contentDocument;
    const video = doc.createElement("video");
    video.className = "campaign-film";
    video.setAttribute("aria-label", "Sadria Metals studio campaign");
    video.muted = video.defaultMuted = true;
    video.loop = video.playsInline = true;
    video.addEventListener("playing", () => video.classList.add("playing"));
    video.addEventListener("error", () => video.classList.remove("playing"));
    doc.body.append(video);
    video.src = `${film}-${mobileGallery.matches || saveData ? 1280 : 1920}.mp4`;
    entry.video = video;
  }
  // Muted playback may still be blocked in low power mode. Keep the still.
  entry.video.play().catch(() => {});
}

document.addEventListener("visibilitychange", syncFilm);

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
      await Promise.all([...frame.contentDocument.images].map(decodePhoto));
      if (frameCache.get(file) !== entry) return resolve(false);
      entry.fit = prepareFrameInteractions(frame, slide);
      entry.copy = readFrameCopy(frame, project.galleryDescription);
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

function renderFrame(index = 0, page = 0) {
  phonePage = page;
  const project = activeProject();
  if (!project?.frames?.length) return;
  frameIndex = (index + project.frames.length) % project.frames.length;
  requestedFile = project.frames[frameIndex].file;
  nextFile = project.frames[(frameIndex + 1) % project.frames.length].file;
  const requestId = ++frameRequestId;
  stageArt.hidden = false;
  stageArt.setAttribute("aria-busy", "true");
  const entry = prepareFrame(project, frameIndex);
  const show = () => {
    if (requestId !== frameRequestId || frameCache.get(entry.file) !== entry) return;
    if (visibleEntry && visibleEntry !== entry) {
      visibleEntry.video?.pause();
      visibleEntry.frame.classList.remove("is-ready");
      visibleEntry.frame.setAttribute("aria-hidden", "true");
    }
    visibleEntry = entry;
    if (Number(entry.frame.dataset.page || 0) !== page) {
      entry.frame.dataset.page = page;
      entry.fit();
    }
    entry.frame.classList.add("is-ready");
    syncFilm();
    entry.frame.removeAttribute("aria-hidden");
    galleryCopy.replaceChildren(...entry.copy);
    galleryCopy.hidden = entry.copy.length === 0;
    stageArt.toggleAttribute("data-has-copy", !galleryCopy.hidden);
    stageArt.style.setProperty("--art-background", entry.frame.style.getPropertyValue("--paper-color"));
    layoutFrameCopy(entry.frame);
    // A previous spread may have scrolled the new photo above the viewport.
    if (mobileGallery.matches && window.scrollY > 0) window.scrollTo(0, 0);
    stageArt.setAttribute("aria-busy", "false");
    window.portfolioAnalytics?.showFrame(project.slug, entry.index + 1);
    if (!saveData) prepareFrame(project, (entry.index + 1) % project.frames.length);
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
  frameIndex = 0;
  frameRequestId += 1;
  requestedFile = nextFile = null;
  visibleEntry?.video?.pause();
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
  syncFilm();
  document.body.classList.add("is-view-open");
  infoView.scrollTop = 0;
  infoView.querySelector("#info-title")?.focus();
  window.portfolioAnalytics?.showAbout();
}

function closeInfo() {
  infoView.hidden = true;
  syncFilm();
  document.body.classList.remove("is-view-open");
  if (returnFocus instanceof HTMLElement && document.contains(returnFocus)) returnFocus.focus();
  returnFocus = null;
}

renderProjectList();

// WebKit suppresses :hover on neighbouring rows during a mouse drag.
for (const row of document.querySelectorAll(".project-row, .about-contact a")) {
  row.draggable = false;
  row.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") row.classList.add("is-pointed");
  });
  row.addEventListener("pointerleave", () => row.classList.remove("is-pointed"));
  row.addEventListener("pointercancel", () => row.classList.remove("is-pointed"));
}

list.addEventListener("pointerover", (event) => {
  if (event.pointerType === "touch") return;
  const row = event.target.closest(".project-row[data-slug]");
  if (!row || row.contains(event.relatedTarget)) return;
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => {
    const project = projects[Number(row.dataset.index)];
    if (!saveData && project.slug !== activeSlug) prepareFrame(project, 0);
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
let dragStrip = null;

function releaseStrip() {
  dragStrip?.classList.remove("dragging");
  dragStrip?.style.removeProperty("--drag");
  dragStrip = null;
}

stageArt.addEventListener("touchcancel", () => {
  swipeStart = null;
  releaseStrip();
});
stageArt.addEventListener("touchstart", (event) => {
  releaseStrip();
  swipeStart = mobileGallery.matches && event.touches.length === 1
    ? event.touches[0] : null;
}, { passive: true });
stageArt.addEventListener("touchmove", (event) => {
  if (!swipeStart || !portraitPhone.matches ||
      event.touches.length !== 1 || window.visualViewport?.scale > 1) return;
  const dx = event.touches[0].clientX - swipeStart.clientX;
  const dy = event.touches[0].clientY - swipeStart.clientY;
  if (!dragStrip) {
    if (Math.abs(dx) < 5 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    dragStrip = visibleEntry?.frame.contentDocument.querySelector(".magazine-strip");
    if (!dragStrip) return;
    dragStrip.classList.add("dragging");
  }
  const distance = dragStrip.offsetWidth - visibleEntry.frame.clientWidth;
  const offset = phonePage ? Math.min(distance, Math.max(0, dx)) : Math.max(-distance, Math.min(0, dx));
  dragStrip.style.setProperty("--drag", `${offset}px`);
}, { passive: true });

stageArt.addEventListener("touchend", (event) => {
  releaseStrip();
  const start = swipeStart;
  swipeStart = null;
  if (!start || event.touches.length || window.visualViewport?.scale > 1) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - start.clientX;
  const dy = end.clientY - start.clientY;
  if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
  event.preventDefault(); // Don't also advance on a synthesized tap.
  advanceFrame(dx < 0 ? 1 : -1);
}, { passive: false });

stageArt.addEventListener("click", () => {
  if (!activeSlug) return;
  advanceFrame(1);
});

window.addEventListener("message", (event) => {
  const frame = visibleEntry?.frame;
  if (!frame || event.source !== frame.contentWindow) return;
  const message = event.data;
  if (!message || message.source !== "agne-figma-frame") return;

  if (message.type === "next") {
    advanceFrame(1);
    return;
  }
  if (message.type === "previous") {
    advanceFrame(-1);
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
  if (event.target.closest?.("#analytics-panel")) return;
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
  if (event.key === "ArrowLeft") advanceFrame(-1);
  if (event.key === "ArrowRight") advanceFrame(1);
  if (event.key === "Escape") returnToIndex();
});

// WebKit can deliver the iframe resize before the parent changes orientation.
portraitPhone.addEventListener("change", () => {
  swipeStart = null;
  releaseStrip();
  for (const entry of frameCache.values()) entry.fit?.();
});

const preview = new URLSearchParams(location.search);
const previewProject = projects.find((project) => project.slug === preview.get("project"));
if (previewProject) {
  const index = Number(preview.get("frame")) - 1;
  selectProject(previewProject, Number.isInteger(index) && index >= 0 && index < previewProject.frames.length ? index : 0);
} else {
  // While the desktop index is idle, warm one cover at a time. Stop as soon
  // as the visitor selects a project, so navigation takes priority.
  if (!mobileGallery.matches && !saveData) {
    setTimeout(async () => {
      for (const project of projects) {
        if (activeSlug || !infoView.hidden || document.hidden) break;
        await prepareFrame(project, 0).loaded;
      }
    }, 350);
  }
}
