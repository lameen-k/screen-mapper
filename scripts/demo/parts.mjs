// Building blocks for the Trailhead screens: icons, scenery, maps and common controls.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const iconCache = new Map();

export function icon(name, size = 22) {
  if (!iconCache.has(name)) {
    const svg = readFileSync(require.resolve(`lucide-static/icons/${name}.svg`), "utf8");
    iconCache.set(name, svg.replace(/<!--.*?-->/s, "").replace(/class="[^"]*"/, 'class="i"'));
  }
  return iconCache.get(name).replace('width="24"', `width="${size}"`).replace('height="24"', `height="${size}"`);
}

function random(seed) {
  let state = seed * 2654435761;
  return () => {
    state = (state ^ (state << 13)) >>> 0;
    state = (state ^ (state >>> 17)) >>> 0;
    state = (state ^ (state << 5)) >>> 0;
    return state / 4294967296;
  };
}

const skies = [
  ["#f7c59f", "#f2dcc3", ["#b88a7d", "#8a6672", "#54506b", "#2c3550"]],
  ["#9fc9e8", "#e4f1f6", ["#9db8c4", "#6d95a0", "#3f6f6b", "#1f4a40"]],
  ["#c9dcc6", "#f3f1dc", ["#a9c2a0", "#7ba07a", "#4b7a57", "#28523c"]],
  ["#5d7ea8", "#e9b9a5", ["#7d7f9f", "#565f86", "#37446a", "#1c2846"]],
  ["#b7d9e6", "#fdf3df", ["#c2b59b", "#94957a", "#5f7a5a", "#33563f"]],
];

/** A layered mountain landscape that stands in for a photo. */
export function photo(seed, extra = "") {
  const next = random(seed + 7);
  const [top, bottom, ridges] = skies[seed % skies.length];
  const layers = ridges.map((color, index) => {
    const base = 95 + index * 32;
    const points = Array.from({ length: 11 }, (_, i) => `${i * 40},${(base - next() * (62 - index * 11)).toFixed(0)}`);
    return `<polygon fill="${color}" points="0,240 ${points.join(" ")} 400,240"/>`;
  });
  return `<div class="photo" style="${extra}"><svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="g${seed}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${top}"/><stop offset=".6" stop-color="${bottom}"/></linearGradient></defs>
    <rect width="400" height="240" fill="url(#g${seed})"/><circle cx="${90 + next() * 220}" cy="${34 + next() * 26}" r="15" fill="#fff" opacity=".75"/>${layers.join("")}</svg></div>`;
}

/** A topographic map with a trail on it. */
export function map({ pins = [], progress = 1, height = "100%" } = {}) {
  const contours = [];
  for (const [cx, cy, count] of [[120, 190, 8], [330, 420, 9], [90, 620, 7], [380, 90, 5]]) {
    for (let i = 1; i <= count; i += 1) {
      const r = i * 24;
      contours.push(
        `<path d="M${cx - r},${cy} C${cx - r},${cy - r * 0.8} ${cx + r * 0.4},${cy - r * 1.1} ${cx + r * 0.9},${cy - r * 0.2} S${cx + r * 0.3},${cy + r} ${cx - r * 0.2},${cy + r * 0.8} S${cx - r},${cy + r * 0.5} ${cx - r},${cy}Z"/>`,
      );
    }
  }
  const trail = "M70,700 C110,620 60,560 130,500 S260,470 250,380 S170,290 230,220 S340,170 330,90";
  const marks = pins.map(
    ([x, y, label, attrs = ""]) =>
      `<g transform="translate(${x},${y})" ${attrs}><circle r="17" fill="#fff"/><circle r="14" fill="#2f6b4a"/><text text-anchor="middle" y="4.5" font-size="12" font-weight="700" fill="#fff">${label}</text></g>`,
  );
  return `<div class="map" style="height:${height}"><svg viewBox="0 0 430 760" preserveAspectRatio="xMidYMid slice">
    <rect width="430" height="760" fill="#e9eddc"/><path d="M0,0H180C140,80 60,90 0,150Z" fill="#cfe0bf"/><path d="M430,300C340,330 300,520 430,600Z" fill="#cfe0bf"/>
    <path d="M250,760C270,690 360,640 430,650V760Z" fill="#a9d0e2"/><path d="M430,220C330,240 200,330 0,310" stroke="#a9d0e2" stroke-width="7" fill="none"/>
    <g fill="none" stroke="#b9b58d" stroke-width="1" opacity=".75">${contours.join("")}</g>
    <path d="M0,470C120,440 260,560 430,520" stroke="#fff" stroke-width="7" fill="none"/>
    <path d="${trail}" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/>
    <path d="${trail}" pathLength="1" stroke="#d9542b" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-dasharray="${progress} 1"/>
    ${marks.join("")}</svg></div>`;
}

export const to = (key) => `data-to="${key}"`;
export const button = (label, target, style = "") => `<button class="btn ${style}" ${target ? to(target) : ""}>${label}</button>`;
export const chip = (label, active) => `<span class="chip ${active ? "on" : ""}">${label}</span>`;
export const field = (label, value, note = "") =>
  `<div class="field ${note ? "bad" : ""}"><label>${label}</label><div>${value}</div>${note ? `<em>${note}</em>` : ""}</div>`;
export const section = (title, action = "", target) =>
  `<div class="section"><h2>${title}</h2>${action ? `<a ${target ? to(target) : ""}>${action}</a>` : ""}</div>`;
export const stat = (value, label) => `<div class="stat"><b>${value}</b><span>${label}</span></div>`;
export const avatar = (initials, color, size = 40) =>
  `<i class="avatar" style="background:${color};width:${size}px;height:${size}px;font-size:${size * 0.36}px">${initials}</i>`;
export const row = (iconName, title, detail = "", target, end = icon("chevron-right", 18)) =>
  `<div class="row" ${target ? to(target) : ""}>${iconName ? `<span class="ricon">${icon(iconName, 19)}</span>` : ""}<div><b>${title}</b>${detail ? `<small>${detail}</small>` : ""}</div><span class="end">${end}</span></div>`;
export const toggle = (on) => `<i class="toggle ${on ? "on" : ""}"></i>`;
export const empty = (iconName, title, text, action = "") =>
  `<div class="empty"><span>${icon(iconName, 34)}</span><h2>${title}</h2><p>${text}</p>${action}</div>`;

export const elevation = (height = 90, fill = "#2f6b4a") =>
  `<svg class="chart" viewBox="0 0 340 90" preserveAspectRatio="none" style="height:${height}px"><path d="M0,78 C30,70 45,60 70,58 S110,30 140,34 S180,8 205,12 S250,40 275,42 S320,66 340,70 V90 H0Z" fill="${fill}" opacity=".18"/><path d="M0,78 C30,70 45,60 70,58 S110,30 140,34 S180,8 205,12 S250,40 275,42 S320,66 340,70" fill="none" stroke="${fill}" stroke-width="2.5"/></svg>`;

export function trailCard(seed, name, detail, rating, target) {
  return `<div class="card trail" ${target ? to(target) : ""}>${photo(seed)}<div class="body"><b>${name}</b><small>${detail}</small><span class="rate">${icon("star", 14)} ${rating}</span></div></div>`;
}
