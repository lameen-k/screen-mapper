// One function per Trailhead screen. `data-to` marks what leads to another screen; its box becomes the hotspot.
import { avatar, button, chip, elevation, empty, field, icon, map, photo, row, section, stat, to, toggle, trailCard } from "./parts.mjs";

const nav = (title, back, action = "") =>
  `<header class="nav"><span class="back" ${back ? to(back) : ""}>${icon("chevron-left", 26)}</span><h1>${title}</h1><span class="act">${action}</span></header>`;
const large = (title, action = "") => `<header class="large"><h1>${title}</h1><span>${action}</span></header>`;
const page = (content, options = {}) => ({ content, ...options });
const sheet = (under, title, content) => ({ content: screens[under]().content, tab: screens[under]().tab, sheet: { title, content } });
const modal = (title, action, content, target) => ({
  content: `<header class="nav"><span class="cancel">Cancel</span><h1>${title}</h1><span class="act"><a ${target ? to(target) : ""}>${action}</a></span></header><div class="pad">${content}</div>`,
  modal: true,
});
const searchField = (text, target, muted = true) =>
  `<div class="search ${muted ? "" : "typed"}" ${target ? to(target) : ""}>${icon("search", 18)}<span>${text}</span></div>`;

const hikes = [
  row("mountain", "Heron Lake Loop", "Sat 12 Jul · 8.4 km · 2 h 51 min", "profile.hike"),
  row("mountain", "Stonegate Ridge", "Sun 29 Jun · 14.2 km · 5 h 08 min"),
  row("mountain", "Fern Hollow", "Wed 18 Jun · 5.1 km · 1 h 32 min"),
];

export const screens = {
  "onboarding.splash": () =>
    page(`<div class="splash">${icon("mountain-snow", 84)}<h1>Trailhead</h1><p>Find your next hike</p></div>`, { dark: true }),
  "onboarding.welcome": () =>
    page(`<div class="hero">${photo(3)}</div><div class="pad center"><h1 class="big">Every trail starts here</h1><p class="lead">Discover hikes nearby, plan with friends and record every step, even without signal.</p><div class="dots"><i class="on"></i><i></i><i></i></div>${button("Get started", "onboarding.sign-up")}${button("I have an account", "onboarding.sign-in", "plain")}</div>`),
  "onboarding.sign-up": () =>
    page(`${nav("", "onboarding.welcome")}<div class="pad"><h1 class="big">Create account</h1><p class="lead">Save trails and keep a record of your hikes.</p>${field("Name", "Maya Lindqvist")}${field("Email", "maya@example.com")}${field("Password", "••••••••••")}${button("Create account", "onboarding.level")}<p class="fine">By continuing you agree to the terms and privacy policy.</p></div>`),
  "onboarding.sign-in": (state) =>
    page(`${nav("", "onboarding.welcome")}<div class="pad"><h1 class="big">Welcome back</h1><p class="lead">Sign in to see your plans and hikes.</p>${field("Email", "maya@example.com")}${field("Password", "••••••••", state === "error" ? "That password is not right. Try again." : "")}<p class="right"><a ${to("onboarding.forgot")}>Forgot password?</a></p>${button("Sign in", "explore.home")}<div class="or">or</div>${button(`${icon("apple", 18)} Continue with Apple`, null, "line")}</div>`),
  "onboarding.forgot": () =>
    page(`${nav("", "onboarding.sign-in")}<div class="pad"><h1 class="big">Reset password</h1><p class="lead">Enter your email and we will send you a link to choose a new one.</p>${field("Email", "maya@example.com")}${button("Send link")}</div>`),
  "onboarding.level": () => {
    const level = (name, text, on) => `<div class="option ${on ? "on" : ""}"><b>${name}</b><small>${text}</small></div>`;
    return page(`${nav("", "onboarding.sign-up")}<div class="pad"><h1 class="big">How do you hike?</h1><p class="lead">We use this to suggest trails you will enjoy.</p>${level("Easy walks", "Flat paths, up to 6 km")}${level("Day hikes", "Some climbing, 6 to 15 km", true)}${level("Long and steep", "Big climbs, over 15 km")}${level("Multi-day", "Overnight with a pack")}<div class="gap"></div>${button("Continue", "onboarding.location")}</div>`);
  },
  "onboarding.location": () =>
    page(`<div class="hero">${map({ pins: [[230, 220, "8"], [130, 500, "3"]] })}</div><div class="pad center"><h1 class="big">Find trails near you</h1><p class="lead">Trailhead uses your location to suggest hikes and to keep you on the path. It is never shared.</p>${button("Allow location", "explore.home")}${button("Not now", null, "plain")}</div>`),

  "explore.home": (state) =>
    page(
      `${large("Explore", icon("bell"))}<div class="pad">${searchField("Search trails and parks", "explore.search")}<div class="chips">${chip("Near you", true)}${chip("Waterfalls")}${chip("Dog friendly")}${chip("Summits")}</div>${
        state === "error"
          ? empty("cloud-off", "Could not load trails", "Check your connection. Downloaded maps still work.", button("Try again", null, "line"))
          : `${section("Good for this weekend", "See all")}<div class="cards">${trailCard(1, "Heron Lake Loop", "8.4 km · 310 m · Moderate", "4.8", "explore.trail")}${trailCard(2, "Fern Hollow", "5.1 km · 120 m · Easy", "4.6")}${trailCard(0, "Stonegate Ridge", "14.2 km · 890 m · Hard", "4.9")}${trailCard(4, "Miller's Pass", "11 km · 540 m · Moderate", "4.5")}</div>`
      }</div>`,
      { tab: 0 },
    ),
  "explore.search": (state) =>
    page(
      `${nav("Search", "explore.home", `<a ${to("explore.filters")}>${icon("sliders-horizontal")}</a>`)}<div class="pad">${
        state === "empty"
          ? `${searchField("zzyzx canyon", null, false)}${empty("search-x", "No trails found", "Try a shorter name, or remove some filters.", button("Clear filters", null, "line"))}`
          : `${searchField("lake", null, false)}<p class="fine left">18 trails</p><div class="list">${row("map-pin", "Heron Lake Loop", "8.4 km · Moderate · 12 km away", "explore.trail")}${row("map-pin", "Lake Tarn Trail", "6.2 km · Easy · 18 km away")}${row("map-pin", "Three Lakes Traverse", "19 km · Hard · 24 km away")}${row("map-pin", "Mirror Lake Path", "3.4 km · Easy · 31 km away")}${row("trees", "Lakeside State Park", "9 trails · 40 km away")}</div>${section("Recent")}<div class="list">${row("history", "waterfalls near me")}${row("history", "stonegate")}</div>`
      }</div>`,
    ),
  "explore.filters": () =>
    sheet("explore.search", "Filters", `<h3>Difficulty</h3><div class="chips">${chip("Easy", true)}${chip("Moderate", true)}${chip("Hard")}</div><h3>Length</h3><div class="slider"><i></i></div><p class="fine left">3 to 15 km</p><h3>Features</h3><div class="chips wrap">${chip("Waterfall")}${chip("Lake", true)}${chip("Viewpoint", true)}${chip("Dog friendly")}${chip("Pushchair")}</div>${button("Show 18 trails", "explore.search")}`),
  "explore.trail": () =>
    page(`<div class="cover">${photo(1)}<span class="float" ${to("explore.home")}>${icon("chevron-left")}</span><span class="float r">${icon("bookmark", 20)}</span><span class="count" ${to("explore.photos")}>${icon("image", 15)} 214</span></div><div class="pad"><h1 class="big">Heron Lake Loop</h1><p class="meta"><a ${to("explore.reviews")}>${icon("star", 15)} 4.8 (1,204)</a> · Pinewood Reserve</p><div class="stats">${stat("8.4 km", "Length")}${stat("310 m", "Climb")}${stat("2 h 45", "Time")}</div><p>A quiet loop around the lake with one steep climb to a wide viewpoint. Best from May to October.</p><div class="list">${row("cloud-sun", "Conditions", "Dry, 19° · no closures", "explore.conditions")}</div>${elevation(70)}<div class="pair">${button("Plan", "plan.new", "line")}${button("Start hike", "record.live")}</div></div>`),
  "explore.photos": () =>
    page(`${nav("Photos", "explore.trail", icon("plus"))}<div class="pad"><div class="chips">${chip("All", true)}${chip("Views")}${chip("Path")}${chip("Winter")}</div><div class="grid">${[1, 4, 2, 0, 3, 6, 7, 9, 5, 8, 11, 12, 14, 13, 10].map((n) => photo(n)).join("")}</div></div>`),
  "explore.conditions": () =>
    page(`${nav("Conditions", "explore.trail")}<div class="pad"><div class="weather"><div><b>19°</b><span>Mostly sunny</span></div>${icon("cloud-sun", 58)}</div><div class="hours">${["10", "12", "14", "16", "18"].map((h, i) => `<div><small>${h}:00</small>${icon(["sun", "sun", "cloud-sun", "cloud", "cloud-rain"][i], 20)}<b>${[16, 19, 20, 18, 15][i]}°</b></div>`).join("")}</div>${section("Reports")}<div class="list">${row("triangle-alert", "Fallen tree at 3.2 km", "Easy to walk around · yesterday", null, "")}${row("droplets", "Muddy near the bridge", "Bring boots · 2 days ago", null, "")}${row("circle-check", "Car park open", "Updated this morning", null, "")}</div>${button("Report a condition", null, "line")}</div>`),
  "explore.reviews": () => {
    const review = (initials, color, name, date, text) => `<div class="review"><p>${avatar(initials, color, 36)}<span><b>${name}</b><small>★★★★★ · ${date}</small></span></p><p>${text}</p></div>`;
    const bar = (n, w) => `<p>${n}<i><u style="width:${w}%"></u></i></p>`;
    return page(`${nav("Reviews", "explore.trail")}<div class="pad"><div class="score"><b>4.8</b><div>${bar(5, 82)}${bar(4, 12)}${bar(3, 4)}${bar(2, 1)}${bar(1, 1)}</div></div>${button("Write a review", "explore.write-review", "line")}${review("JO", "#7a5ea8", "Jonas O.", "3 days ago", "The climb is short and worth it. We had the viewpoint to ourselves at eight in the morning.")}${review("AK", "#c2683c", "Aiko K.", "1 week ago", "Well marked the whole way round. The bridge was slippery after rain.")}${review("TB", "#3b7ea1", "Tom B.", "2 weeks ago", "Good for older children. Bring a picnic for the north shore.")}</div>`);
  },

  "map.home": () =>
    page(`<div class="full">${map({ pins: [[230, 220, "4", to("map.waypoint")], [130, 500, "9"], [330, 90, "2"], [345, 440, "6"]] })}</div><div class="over">${searchField("Search this area")}</div><div class="tools"><span ${to("map.layers")}>${icon("layers")}</span><span>${icon("locate-fixed")}</span></div><div class="pill" ${to("map.offline")}>${icon("download", 17)} Offline maps</div>`, { tab: 1 }),
  "map.layers": () =>
    sheet("map.home", "Map layers", `<div class="layers">${["Terrain", "Satellite", "Snow"].map((n, i) => `<div class="${i ? "" : "on"}">${i === 0 ? map({ progress: 0, height: "74px" }) : photo(i === 1 ? 2 : 1, "height:74px")}<b>${n}</b></div>`).join("")}</div><div class="list">${row("route", "Trails", "", null, toggle(true))}${row("tent", "Campsites", "", null, toggle(true))}${row("flame", "Fire warnings", "", null, toggle(false))}${row("users", "Friends", "", null, toggle(false))}</div>`),
  "map.waypoint": () =>
    sheet("map.home", "Heron viewpoint", `${photo(1, "height:130px;border-radius:14px")}<p class="meta">612 m · on Heron Lake Loop · 3.9 km from the car park</p><p>Wide view over the lake. A bench and a little shade.</p><div class="pair">${button("Directions", null, "line")}${button("View trail", "explore.trail")}</div>`),
  "map.offline": () =>
    page(`${nav("Offline maps", "map.home")}<div class="pad"><div class="usage"><p><b>1.2 GB</b> used of 5 GB</p><i><u style="width:24%"></u></i></div>${section("Downloaded")}<div class="list">${row("map", "Pinewood Reserve", "420 MB · updated 2 days ago")}${row("map", "Stonegate North", "510 MB · updated last week")}${row("map", "Coastal Path", "270 MB · update available")}</div>${button(`${icon("plus", 18)} Add region`, "map.download")}</div>`),
  "map.download": () =>
    modal("Download region", "Save", `<div class="crop">${map({ progress: 1 })}<i></i></div>${field("Name", "Miller's Valley")}<div class="list">${row("hard-drive", "Size", "", null, "about 380 MB")}${row("mountain", "Include terrain", "", null, toggle(true))}</div>${button("Download")}`),

  "record.start": () =>
    page(`${large("Start a hike")}<div class="pad"><div class="mini">${map({ progress: 0 })}</div>${section("Trail", "Change")}<div class="list">${row("mountain", "Heron Lake Loop", "8.4 km · Moderate")}</div><div class="list">${row("share-2", "Share live location", "With Jonas and Aiko", null, toggle(true))}${row("pause", "Pause automatically", "", null, toggle(true))}</div><div class="go" ${to("record.live")}>Start</div></div>`, { tab: 2 }),
  "record.live": () =>
    page(`<div class="full">${map({ progress: 0.55 })}</div><div class="panel"><p class="live"><i></i> Recording</p><b class="time">1:24:36</b><div class="stats">${stat("4.6 km", "Distance")}${stat("186 m", "Climb")}${stat("18:23", "Pace /km")}</div>${elevation(46, "#8fd0ab")}<div class="controls"><span class="sos" ${to("record.sos")}>SOS</span><span class="pause" ${to("record.paused")}>${icon("pause", 34)}</span><span class="finish" ${to("record.summary")}>${icon("square", 20)}</span></div></div>`, { dark: true }),
  "record.paused": () =>
    sheet("record.live", "Hike paused", `<p class="lead">You have been still for 6 minutes at Heron viewpoint.</p><div class="stats">${stat("4.6 km", "Distance")}${stat("1:24:36", "Moving")}${stat("186 m", "Climb")}</div>${button("Resume", "record.live")}${button("Finish hike", "record.summary", "line")}${button("Discard", null, "plain danger")}`),
  "record.sos": () =>
    page(`<div class="sospage"><h1 class="big">Emergency</h1><p>Your location will be sent to emergency contacts and local rescue.</p><div class="ring"><b>5</b><span>Sending in</span></div><p class="coords">47.6205° N, 11.4021° E<br><small>Accurate to 6 metres</small></p>${button("Call 112 now", null, "white")}${button("Cancel", "record.live", "ghost")}</div>`, { dark: true, modal: true, red: true }),
  "record.summary": () =>
    page(`${nav("Hike summary", null, icon("share"))}<div class="mini tall">${map({ progress: 1 })}</div><div class="pad"><h1 class="big">Heron Lake Loop</h1><p class="meta">Today, 08:12 to 11:03</p><div class="stats">${stat("8.4 km", "Distance")}${stat("2:51", "Time")}${stat("312 m", "Climb")}</div><h3>Elevation</h3>${elevation(84)}<h3>Splits</h3><div class="splits">${[78, 92, 64].map((w, i) => `<p>${i + 1} km<i><u style="width:${w}%"></u></i>${[17, 19, 22][i]}:0${i}</p>`).join("")}</div>${button("Save hike", "record.save")}</div>`),
  "record.save": () =>
    modal("Save hike", "Save", `${field("Title", "Morning at Heron Lake")}${field("Notes", "Low mist on the water until nine. Saw two herons by the north shore.")}<h3>Photos</h3><div class="grid small">${[1, 6, 11].map((n) => photo(n)).join("")}<div class="add">${icon("plus")}</div></div><h3>How was it?</h3><div class="chips">${chip("Easy")}${chip("Just right", true)}${chip("Tough")}</div><div class="list">${row("eye", "Who can see this", "", null, "Friends")}</div>`, "profile.hike"),

  "plan.list": (state) =>
    page(`${nav("My plans", "profile.home", `<a ${to("plan.new")}>${icon("plus")}</a>`)}<div class="pad">${
      state === "empty"
        ? empty("calendar-days", "No plans yet", "Pick a trail and a day, then invite friends.", button("New plan", "plan.new"))
        : `${section("Upcoming")}<div class="cards one">${trailCard(0, "Stonegate sunrise", "Sat 26 Jul · 06:00 · 4 people", "Hard", "plan.detail")}${trailCard(2, "Family walk at Fern Hollow", "Sun 10 Aug · 10:30 · 6 people", "Easy")}</div>${section("Past")}<div class="list">${row("calendar-check", "Heron Lake with Jonas", "12 July")}${row("calendar-check", "Coastal Path, day one", "24 May")}</div>`
    }</div>`),
  "plan.new": () =>
    modal("New plan", "Next", `${field("Name", "Stonegate sunrise")}<div class="list">${row("mountain", "Trail", "", null, "Stonegate Ridge")}${row("calendar", "Date", "", null, "Sat 26 Jul")}${row("clock", "Start", "", null, "06:00")}${row("users", "Group size", "", null, "4")}</div><div class="calendar">${Array.from({ length: 31 }, (_, i) => `<i class="${i === 25 ? "on" : ""}">${i + 1}</i>`).join("")}</div>${button("Create plan", "plan.detail")}`),
  "plan.detail": () =>
    page(`<div class="cover low">${photo(0)}<span class="float" ${to("plan.list")}>${icon("chevron-left")}</span></div><div class="pad"><h1 class="big">Stonegate sunrise</h1><p class="meta">Saturday 26 July · 06:00</p><p class="people">${avatar("ML", "#2f6b4a")}${avatar("JO", "#7a5ea8")}${avatar("AK", "#c2683c")}${avatar("TB", "#3b7ea1")}<a ${to("plan.invite")}>Invite</a></p><div class="list">${row("backpack", "Gear checklist", "9 of 14 packed", "plan.gear")}${row("cloud-sun", "Weather", "11° at the start, clear", null)}${row("car", "Getting there", "Meet at North Gate car park", null)}</div>${section("Itinerary")}<div class="timeline"><p><b>06:00</b> North Gate car park</p><p><b>07:15</b> First ridge, breakfast</p><p><b>09:40</b> Summit, 1,840 m</p><p><b>13:00</b> Back at the cars</p></div></div>`),
  "plan.gear": () => {
    const item = (name, who, on) => `<p class="check ${on ? "on" : ""}"><i>${on ? icon("check", 15) : ""}</i><span>${name}</span><small>${who}</small></p>`;
    return page(`${nav("Gear checklist", "plan.detail", icon("plus"))}<div class="pad"><div class="usage"><p><b>9 of 14</b> packed</p><i><u style="width:64%"></u></i></div><h3>Essentials</h3>${item("Water, 2 litres each", "Everyone", true)}${item("First aid kit", "Maya", true)}${item("Head torches", "Jonas", true)}${item("Map and compass", "Maya", true)}${item("Rain jackets", "Everyone", false)}<h3>Food</h3>${item("Breakfast rolls", "Aiko", true)}${item("Stove and gas", "Tom", false)}${item("Coffee", "Jonas", true)}${item("Trail mix", "Aiko", false)}<h3>Extras</h3>${item("Camera", "Tom", true)}${item("Sit mats", "Maya", false)}</div>`);
  },
  "plan.invite": () =>
    sheet("plan.detail", "Invite friends", `${searchField("Search contacts")}<div class="list">${[["JO", "#7a5ea8", "Jonas Oberg", "Going"], ["AK", "#c2683c", "Aiko Kimura", "Going"], ["SR", "#a34564", "Sara Reyes", "Invite"], ["PN", "#4d6fb3", "Priya Nair", "Invite"]].map(([i, c, n, s]) => `<div class="row">${avatar(i, c, 36)}<div><b>${n}</b></div><span class="end">${s === "Invite" ? "<a>Invite</a>" : s}</span></div>`).join("")}</div>${button(`${icon("link", 18)} Copy link`, null, "line")}`),

  "community.feed": () =>
    page(`${large("Community", `<a ${to("community.create")}>${icon("square-pen")}</a>`)}<div class="pad"><div class="chips">${chip("Following", true)}${chip("Nearby")}<span class="chip" ${to("community.clubs")}>Clubs</span></div><div class="cards one"><div class="card post" ${to("community.post")}><p>${avatar("JO", "#7a5ea8", 36)}<span><b>Jonas Oberg</b><small>2 hours ago · Stonegate Ridge</small></span></p>${photo(3)}<div class="body">First light from the ridge. Cold hands, warm coffee.<p class="acts">${icon("heart", 18)} 48 ${icon("message-circle", 18)} 12</p></div></div><div class="card post"><p>${avatar("AK", "#c2683c", 36)}<span><b>Aiko Kimura</b><small>Yesterday · Fern Hollow</small></span></p>${photo(7)}<div class="body">The ferns are taller than me now.</div></div></div></div>`, { tab: 3 }),
  "community.post": () =>
    page(`${nav("Post", "community.feed", icon("ellipsis"))}<div class="pad flush"><p class="who">${avatar("JO", "#7a5ea8", 40)}<span><b>Jonas Oberg</b><small>2 hours ago</small></span></p></div>${photo(3, "height:300px")}<div class="pad"><p>First light from the ridge. Cold hands, warm coffee. We left at five and had the summit to ourselves for an hour.</p><div class="list">${row("mountain", "Stonegate Ridge", "14.2 km · 890 m · Hard", "explore.trail")}</div><div class="stats">${stat("5:08", "Time")}${stat("14.2 km", "Distance")}${stat("890 m", "Climb")}</div><p class="acts" >${icon("heart", 20)} 48 <span ${to("community.comments")}>${icon("message-circle", 20)} 12 comments</span></p></div>`),
  "community.comments": () => {
    const comment = (i, c, n, t) => `<div class="review"><p>${avatar(i, c, 32)}<span><b>${n}</b><small>${t}</small></span></p></div>`;
    return sheet("community.post", "Comments", `${comment("AK", "#c2683c", "Aiko Kimura", "What time did you start?")}${comment("JO", "#7a5ea8", "Jonas Oberg", "Five. Worth every yawn.")}${comment("SR", "#a34564", "Sara Reyes", "Adding this to my list for August.")}${comment("TB", "#3b7ea1", "Tom Brandt", "Was there still snow near the top?")}<div class="search"><span>Add a comment</span></div>`);
  },
  "community.create": () =>
    modal("New post", "Post", `<p class="who">${avatar("ML", "#2f6b4a", 40)}<span><b>Maya Lindqvist</b><small>Friends can see this</small></span></p><p class="typing">Low mist on the lake this morning, and two herons right by the path<u></u></p>${photo(1, "height:210px;border-radius:14px")}<div class="list">${row("mountain", "Morning at Heron Lake", "8.4 km · 2 h 51 min", null, icon("x", 16))}</div><div class="chips">${chip("Photo")}${chip("Hike", true)}${chip("Place")}</div>`),
  "community.clubs": () =>
    page(`${nav("Clubs", "community.feed")}<div class="pad">${searchField("Search clubs")}${section("Your clubs")}<div class="cards one">${trailCard(9, "Pinewood Ramblers", "284 members · Sundays", "Joined", "community.club")}</div>${section("Near you")}<div class="list">${row("users", "Early Summit Crew", "96 members · before work")}${row("users", "Slow Hikers", "512 members · easy pace")}${row("users", "Trail Parents", "148 members · with children")}${row("users", "Winter Walkers", "73 members · snowshoes")}</div></div>`),

  "profile.home": () =>
    page(`${large("Profile", `<a ${to("settings.home")}>${icon("settings")}</a>`)}<div class="pad"><p class="who">${avatar("ML", "#2f6b4a", 64)}<span><b class="name">Maya Lindqvist</b><small>Hiking since 2021 · 84 friends</small></span></p><div class="stats">${stat("63", "Hikes")}${stat("512 km", "Distance")}${stat("21.4 km", "Climb")}</div><div class="list">${row("chart-column", "Statistics", "", "profile.stats")}${row("award", "Achievements", "14 earned", "profile.badges")}${row("calendar-days", "My plans", "2 upcoming", "plan.list")}</div>${section("Recent hikes", "See all hikes", "profile.history")}<div class="list">${hikes.join("").replaceAll('data-to="profile.hike"', "")}</div></div>`, { tab: 4 }),
  "profile.history": (state) =>
    page(`${nav("Hike history", "profile.home")}<div class="pad">${
      state === "empty"
        ? empty("footprints", "No hikes yet", "Your recorded hikes will show up here.", button("Start a hike"))
        : `${section("July 2025")}<div class="list">${hikes[0]}${row("mountain", "Evening on Miller's Pass", "Thu 3 Jul · 11 km · 3 h 40 min")}</div>${section("June 2025")}<div class="list">${hikes[1]}${hikes[2]}${row("mountain", "Mirror Lake Path", "Sun 1 Jun · 3.4 km · 58 min")}</div>${section("May 2025")}<div class="list">${row("mountain", "Coastal Path, day one", "Sat 24 May · 18.7 km · 6 h 12 min")}${row("mountain", "Coastal Path, day two", "Sun 25 May · 16.1 km · 5 h 20 min")}</div>`
    }</div>`),
  "profile.hike": () =>
    page(`${nav("Heron Lake", "profile.history", `<a ${to("community.create")}>${icon("share")}</a>`)}<div class="mini tall">${map({ progress: 1 })}</div><div class="pad"><h1 class="big">Morning at Heron Lake</h1><p class="meta">Saturday 12 July 2025</p><div class="stats">${stat("8.4 km", "Distance")}${stat("2:51", "Time")}${stat("312 m", "Climb")}</div>${elevation(80)}<div class="grid small">${[1, 6, 11, 4].map((n) => photo(n)).join("")}</div><p>Low mist on the water until nine. Saw two herons by the north shore.</p></div>`),
  "profile.stats": () => {
    const bars = [22, 30, 18, 46, 64, 58, 82, 40, 0, 0, 0, 0];
    return page(`${nav("Statistics", "profile.home")}<div class="pad"><div class="seg"><b>Year</b><span>Month</span><span>Week</span></div><p class="meta">Distance in 2025</p><b class="huge">312 km</b><div class="bars">${bars.map((h, i) => `<div><i style="height:${h + 3}%"></i><small>${"JFMAMJJASOND"[i]}</small></div>`).join("")}</div><div class="cards two">${stat("38", "Hikes")}${stat("12.9 km", "Climb")}${stat("18.7 km", "Longest hike")}${stat("1,840 m", "Highest point")}</div></div>`);
  },
  "profile.badges": () => {
    const badge = (name, text, iconName, color) => `<div class="badge ${color ? "" : "off"}"><span style="background:${color || "#d9ddd5"}">${icon(iconName, 30)}</span><b>${name}</b><small>${text}</small></div>`;
    return page(`${nav("Achievements", "profile.home")}<div class="pad"><p class="lead">14 of 32 earned</p><div class="badges">${badge("First steps", "First hike", "footprints", "#2f6b4a")}${badge("Early bird", "Before 6:00", "sunrise", "#d98a2b")}${badge("500 km", "In total", "route", "#3b7ea1")}${badge("Summit", "Over 1,500 m", "mountain", "#7a5ea8")}${badge("Rain or shine", "Hike in rain", "cloud-rain", "#4d6fb3")}${badge("Good company", "5 friends", "users", "#a34564")}${badge("Night walk", "After sunset", "moon", "")}${badge("Four seasons", "All in a year", "snowflake", "")}${badge("1,000 km", "In total", "globe", "")}</div></div>`);
  },

  "settings.home": () =>
    page(`${nav("Settings", "profile.home")}<div class="pad"><div class="plus" ${to("settings.plus")}><div><b>Trailhead Plus</b><small>Unlimited offline maps and live tracking</small></div>${icon("chevron-right", 18)}</div><div class="list">${row("user", "Account", "", "settings.account")}${row("bell", "Notifications", "", "settings.notifications")}${row("ruler", "Units", "Kilometres, metres", "settings.units")}</div><div class="list">${row("lock", "Privacy", "")}${row("phone-call", "Emergency contacts", "2 contacts")}${row("download", "Downloads", "Wi-Fi only")}</div><div class="list">${row("life-buoy", "Help centre", "", "settings.help", icon("external-link", 17))}${row("info", "About", "Version 4.2.0")}</div></div>`),
  "settings.account": () =>
    page(`${nav("Account", "settings.home", "<a>Save</a>")}<div class="pad"><p class="center">${avatar("ML", "#2f6b4a", 84)}</p>${field("Name", "Maya Lindqvist")}${field("Email", "maya@example.com")}<div class="list">${row("key-round", "Change password")}${row("apple", "Apple account", "Connected")}${row("file-down", "Export my data")}</div>${button("Sign out", "onboarding.welcome", "line")}${button("Delete account", null, "plain danger")}</div>`),
  "settings.notifications": () =>
    page(`${nav("Notifications", "settings.home")}<div class="pad"><h3>Hikes</h3><div class="list">${row("", "Plan reminders", "The evening before", null, toggle(true))}${row("", "Weather changes", "For upcoming plans", null, toggle(true))}${row("", "Trail closures", "For saved trails", null, toggle(true))}</div><h3>Community</h3><div class="list">${row("", "Likes", "", null, toggle(false))}${row("", "Comments", "", null, toggle(true))}${row("", "New friends", "", null, toggle(true))}${row("", "Club events", "", null, toggle(false))}</div><h3>Email</h3><div class="list">${row("", "Weekly summary", "Every Monday", null, toggle(true))}${row("", "News and offers", "", null, toggle(false))}</div></div>`),
  "settings.plus": () => {
    const perk = (iconName, title, text) => `<div class="perk"><span>${icon(iconName, 20)}</span><div><b>${title}</b><small>${text}</small></div></div>`;
    return page(`<div class="cover low">${photo(3)}<span class="float r">${icon("x", 20)}</span></div><div class="pad"><h1 class="big center">Trailhead Plus</h1><p class="lead center">Go further, with a safety net.</p>${perk("download", "Unlimited offline maps", "Every region, always up to date")}${perk("radio", "Live tracking", "Friends can follow along")}${perk("cloud-lightning", "Storm alerts", "Warnings while you are out")}<div class="pair plans"><div class="option on"><b>Yearly</b><small>€29.99, save 40%</small></div><div class="option"><b>Monthly</b><small>€3.99</small></div></div>${button("Try 7 days free")}<p class="fine">Cancel at any time.</p></div>`, { modal: true });
  },
  "settings.help": () =>
    page(`<div class="browser">${icon("lock", 13)} help.trailhead.example</div><div class="pad web"><h1 class="big">How can we help?</h1>${searchField("Search articles")}<h3>Popular</h3><div class="list">${row("", "Using maps without signal")}${row("", "Fixing a gap in a recording")}${row("", "Sharing your live location")}${row("", "Moving to a new phone")}${row("", "Cancelling Trailhead Plus")}</div><h3>Topics</h3><div class="cards two">${["Recording", "Maps", "Plans", "Billing"].map((t) => `<div class="topic"><b>${t}</b><small>${t.length + 4} articles</small></div>`).join("")}</div></div>`),
};
