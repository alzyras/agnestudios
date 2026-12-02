if (window.top === window) {
  const frame = /\/([a-z-]+)-(\d+)\.html$/.exec(location.pathname);
  if (frame) {
    const gallery = new URL(document.baseURI);
    gallery.searchParams.set("project", frame[1]);
    gallery.searchParams.set("frame", frame[2]);
    location.replace(gallery);
  }
}
