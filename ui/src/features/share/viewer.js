// Runs inside the shared page, on its own: pan, zoom, and follow the flow from screen to screen.
// Text from the map is only ever set as textContent.
const { screens, links, bounds, frame } = JSON.parse(document.getElementById("data").textContent);
const canvas = document.getElementById("canvas");
const scene = document.getElementById("scene");
const details = document.getElementById("details");
const percent = document.getElementById("percent");
const byId = new Map(screens.map((screen) => [screen.id, screen]));
const nodes = new Map([...document.querySelectorAll(".screen")].map((node) => [node.dataset.id, node]));
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const MIN = 0.04;
const MAX = 3;

let view = { x: 0, y: 0, zoom: 1 };
let flight = 0;

function show(next) {
  view = next;
  scene.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.zoom})`);
  canvas.style.setProperty("--scale", Math.min(5, Math.max(1, 0.8 / view.zoom)).toFixed(1));
  canvas.classList.toggle("close", view.zoom > 0.42);
  percent.textContent = `${Math.round(view.zoom * 100)}%`;
}

/** Moves there in a short animation, or at once if the person prefers that. */
function fly(target) {
  cancelAnimationFrame(flight);
  if (calm.matches) return show(target);
  const from = view;
  const start = performance.now();
  const step = (now) => {
    const time = Math.min(1, (now - start) / 380);
    const part = 1 - (1 - time) ** 3;
    const mix = (key) => from[key] + (target[key] - from[key]) * part;
    show({ x: mix("x"), y: mix("y"), zoom: mix("zoom") });
    if (time < 1) flight = requestAnimationFrame(step);
  };
  flight = requestAnimationFrame(step);
}

function fit(box, most) {
  const width = innerWidth - (details.hidden ? 0 : details.offsetWidth);
  // The name is at the top and the buttons are at the bottom.
  const top = 72;
  const height = innerHeight - top - 48;
  const zoom = Math.max(MIN, Math.min(most, (width - 24) / box.width, height / box.height));
  return { zoom, x: (width - box.width * zoom) / 2 - box.x * zoom, y: top + (height - box.height * zoom) / 2 - box.y * zoom };
}

function zoomAt(x, y, factor) {
  cancelAnimationFrame(flight);
  const zoom = Math.min(MAX, Math.max(MIN, view.zoom * factor));
  const change = zoom / view.zoom;
  show({ zoom, x: x - (x - view.x) * change, y: y - (y - view.y) * change });
}

// ---- Following the flow ----

function select(id) {
  const screen = byId.get(id);
  const near = new Set([id]);
  for (const { from, to } of links) {
    if (from === id) near.add(to);
    if (to === id) near.add(from);
  }
  canvas.classList.toggle("focus", Boolean(screen));
  details.hidden = !screen;
  for (const [key, node] of nodes) {
    node.classList.toggle("near", near.has(key));
    node.classList.toggle("selected", key === id);
  }
  for (const part of document.querySelectorAll(".arrow, .label")) {
    part.classList.toggle("near", part.dataset.from === id || part.dataset.to === id);
  }
  if (!screen) return;
  describe(screen);
  fly(fit({ x: screen.x - 40, y: screen.y - 100, width: frame.width + 80, height: frame.height + 140 }, 0.75));
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function describe(screen) {
  const parts = [element("h1", screen.title), element("p", screen.description, "muted")];
  const picture = nodes.get(screen.id).querySelector("image");
  if (picture) {
    const image = element("img");
    image.alt = "";
    image.src = picture.getAttribute("href");
    parts.push(image);
  }
  const list = (title, found, end) => {
    parts.push(element("h2", title));
    if (found.length === 0) parts.push(element("p", "Nothing.", "muted"));
    const items = element("ul");
    for (const link of found) {
      const button = element("button");
      button.append(element("span", byId.get(link[end]).title), element("span", link.about, "muted"));
      button.addEventListener("click", () => select(link[end]));
      const item = element("li");
      item.append(button);
      items.append(item);
    }
    parts.push(items);
  };
  list("Leads to", links.filter((link) => link.from === screen.id), "to");
  list("Reached from", links.filter((link) => link.to === screen.id), "from");
  const close = element("button", "✕");
  close.id = "close";
  close.setAttribute("aria-label", "Close");
  close.addEventListener("click", () => select());
  details.replaceChildren(...parts, close);
  details.scrollTop = 0;
}

// ---- Mouse, touch and keyboard ----

const pointers = new Map();
let moved = false;
const middle = () => {
  const all = [...pointers.values()];
  const [a, b = a] = all;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) };
};
canvas.addEventListener("pointerdown", (event) => {
  cancelAnimationFrame(flight);
  if (pointers.size === 0) moved = false;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
});
addEventListener("pointermove", (event) => {
  if (!pointers.has(event.pointerId)) return;
  const before = middle();
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const after = middle();
  if (!moved && Math.hypot(after.x - before.x, after.y - before.y) < 1 && pointers.size === 1) return;
  moved = true;
  show({ ...view, x: view.x + after.x - before.x, y: view.y + after.y - before.y });
  if (before.apart && after.apart) zoomAt(after.x, after.y, after.apart / before.apart);
});
for (const name of ["pointerup", "pointercancel"]) addEventListener(name, (event) => pointers.delete(event.pointerId));
canvas.addEventListener("click", (event) => {
  if (!moved) select(event.target.closest(".screen")?.dataset.id);
});
canvas.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    if (event.ctrlKey || event.metaKey) return zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * 0.01));
    cancelAnimationFrame(flight);
    show({ ...view, x: view.x - event.deltaX, y: view.y - event.deltaY });
  },
  { passive: false },
);
addEventListener("keydown", (event) => {
  if (event.key === "Escape") select();
  const node = event.target.closest?.(".screen");
  if (!node || (event.key !== "Enter" && event.key !== " ")) return;
  event.preventDefault();
  select(node.dataset.id);
});
document.getElementById("tools").addEventListener("click", (event) => {
  const action = event.target.closest("button")?.dataset.do;
  if (action === "in") zoomAt(innerWidth / 2, innerHeight / 2, 1.35);
  if (action === "out") zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.35);
  if (action === "fit") fly(fit(bounds, 1));
  if (action === "theme") document.documentElement.classList.toggle("dark");
});

document.documentElement.classList.toggle("dark", matchMedia("(prefers-color-scheme: dark)").matches);
show(fit(bounds, 1));
