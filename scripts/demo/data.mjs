// The fictional app "Trailhead": what a coding agent would send to Screen Mapper.

export const targets = [
  { key: "iphone", name: "iPhone", platform: "ios", formFactor: "phone", width: 393, height: 852 },
  { key: "android-phone", name: "Android phone", platform: "android", formFactor: "phone", width: 412, height: 915 },
  { key: "ipad", name: "iPad", platform: "ios", formFactor: "tablet", width: 820, height: 1180 },
];

export const groups = [
  { key: "onboarding", name: "Onboarding", color: "violet" },
  { key: "explore", name: "Explore", color: "green" },
  { key: "map", name: "Map", color: "blue" },
  { key: "record", name: "Record a hike", color: "red" },
  { key: "plan", name: "Plans", color: "amber" },
  { key: "community", name: "Community", color: "pink" },
  { key: "profile", name: "Profile", color: "teal" },
  { key: "settings", name: "Settings", color: "slate" },
];

const screen = (key, title, description, extra = {}) => {
  const [group, name] = key.split(".");
  return {
    key,
    title,
    description,
    group,
    route: `/${group}/${name}`,
    sourceFiles: [`app/${group}/${name}.tsx`],
    sourceHash: `${group}-${name}-v2`,
    ...extra,
  };
};

export const screens = [
  screen("onboarding.splash", "Splash", "Logo while the app loads and checks the session.", { isEntry: true, route: "/" }),
  screen("onboarding.welcome", "Welcome", "Explains what Trailhead does and offers sign up or sign in.", { parent: "onboarding.splash" }),
  screen("onboarding.sign-up", "Create account", "Name, email and password.", { parent: "onboarding.welcome" }),
  screen("onboarding.sign-in", "Sign in", "Email and password, or Apple.", { parent: "onboarding.welcome" }),
  screen("onboarding.forgot", "Reset password", "Sends a reset link by email.", { parent: "onboarding.sign-in" }),
  screen("onboarding.level", "Experience level", "Chooses the difficulty of suggested trails.", { parent: "onboarding.sign-up" }),
  screen("onboarding.location", "Allow location", "Explains why location is needed before the system asks.", { parent: "onboarding.level" }),

  screen("explore.home", "Explore", "Suggested trails near the person.", { kind: "tab" }),
  screen("explore.search", "Search", "Search trails, parks and places, with recent searches.", { parent: "explore.home" }),
  screen("explore.filters", "Filters", "Narrows results by length, difficulty and features.", { kind: "sheet", parent: "explore.search" }),
  screen("explore.trail", "Trail details", "Everything about one trail, and the way to start hiking it.", { parent: "explore.home", route: "/trails/:id" }),
  screen("explore.photos", "Trail photos", "Photos other hikers took on this trail.", { parent: "explore.trail" }),
  screen("explore.conditions", "Trail conditions", "Weather, closures and recent reports.", { parent: "explore.trail" }),
  screen("explore.reviews", "Reviews", "Ratings and written reviews.", { parent: "explore.trail" }),
  screen("explore.write-review", "Write a review", "Star rating, text and photos.", { kind: "modal", parent: "explore.reviews" }),

  screen("map.home", "Map", "Trails around the current location.", { kind: "tab" }),
  screen("map.layers", "Map layers", "Switches between terrain, satellite and snow.", { kind: "sheet", parent: "map.home", hiddenOn: ["ipad"] }),
  screen("map.waypoint", "Waypoint", "Details of a point on the map.", { kind: "sheet", parent: "map.home" }),
  screen("map.offline", "Offline maps", "Downloaded regions and the space they use.", { parent: "map.home" }),
  screen("map.download", "Download region", "Choose an area to save for offline use.", { kind: "modal", parent: "map.offline" }),

  screen("record.start", "Start a hike", "Choose a trail or start without one.", { kind: "tab" }),
  screen("record.live", "Recording", "Distance, time and elevation during a hike.", { parent: "record.start" }),
  screen("record.paused", "Paused", "Resume or finish the current hike.", { kind: "sheet", parent: "record.live", hiddenOn: ["ipad"] }),
  screen("record.sos", "Emergency", "Shares the location with emergency contacts.", { kind: "modal", parent: "record.live", hiddenOn: ["ipad"] }),
  screen("record.summary", "Hike summary", "Route, splits and elevation after finishing.", { parent: "record.live" }),
  screen("record.save", "Save hike", "Title, photos and who can see it.", { kind: "modal", parent: "record.summary" }),

  screen("plan.list", "My plans", "Upcoming and past plans.", { parent: "profile.home" }),
  screen("plan.new", "New plan", "Date, trail and group size.", { kind: "modal", parent: "plan.list" }),
  screen("plan.detail", "Plan details", "Itinerary, weather and people for one plan.", { parent: "plan.list" }),
  screen("plan.gear", "Gear checklist", "What to pack, ticked off together.", { parent: "plan.detail" }),
  screen("plan.invite", "Invite friends", "Share the plan with a link or contacts.", { kind: "sheet", parent: "plan.detail" }),

  screen("community.feed", "Community", "Hikes and photos from friends and clubs.", { kind: "tab" }),
  screen("community.post", "Post", "One post with its photos and route.", { parent: "community.feed" }),
  screen("community.comments", "Comments", "Discussion under a post.", { kind: "sheet", parent: "community.post" }),
  screen("community.create", "New post", "Share a photo or a finished hike.", { kind: "modal", parent: "community.feed" }),
  screen("community.clubs", "Clubs", "Local hiking clubs to join.", { parent: "community.feed" }),
  screen("community.club", "Club", "Members, events and rules of one club.", { parent: "community.clubs" }),

  screen("profile.home", "Profile", "Totals, recent hikes and shortcuts.", { kind: "tab" }),
  screen("profile.history", "Hike history", "Every recorded hike by month.", { parent: "profile.home" }),
  screen("profile.hike", "Recorded hike", "Route and statistics of a past hike.", { parent: "profile.history" }),
  screen("profile.stats", "Statistics", "Distance and climbing over time.", { parent: "profile.home" }),
  screen("profile.badges", "Achievements", "Badges earned and still to earn.", { parent: "profile.home" }),

  screen("settings.home", "Settings", "All preferences.", { parent: "profile.home" }),
  screen("settings.account", "Account", "Name, email, password and account deletion.", { parent: "settings.home" }),
  screen("settings.notifications", "Notifications", "Which alerts to receive.", { parent: "settings.home" }),
  screen("settings.units", "Units", "Kilometres or miles, metres or feet.", { parent: "settings.home" }),
  screen("settings.plus", "Trailhead Plus", "Paywall for the paid plan.", { kind: "modal", parent: "settings.home" }),
  screen("settings.help", "Help centre", "Support articles on the website.", { kind: "external", parent: "settings.home", route: "https://help.trailhead.example" }),
];

const link = (from, to, trigger, kind = "push", extra = {}) => ({ from, to, trigger, kind, ...extra });
const tabs = ["explore.home", "map.home", "record.start", "community.feed", "profile.home"];
const tabNames = ["Explore", "Map", "Record", "Community", "Profile"];

export const connections = [
  link("onboarding.splash", "onboarding.welcome", "Not signed in", "replace"),
  link("onboarding.splash", "explore.home", "Already signed in", "replace"),
  link("onboarding.welcome", "onboarding.sign-up", "Tap Get started"),
  link("onboarding.welcome", "onboarding.sign-in", "Tap I have an account"),
  link("onboarding.sign-up", "onboarding.level", "Tap Create account"),
  link("onboarding.sign-in", "onboarding.forgot", "Tap Forgot password"),
  link("onboarding.sign-in", "explore.home", "Tap Sign in", "replace"),
  link("onboarding.forgot", "onboarding.sign-in", "Back", "back"),
  link("onboarding.level", "onboarding.location", "Tap Continue"),
  link("onboarding.location", "explore.home", "Tap Allow location", "replace"),

  link("explore.home", "explore.search", "Tap search field"),
  link("explore.home", "explore.trail", "Tap a trail"),
  link("explore.search", "explore.filters", "Tap Filters", "modal"),
  link("explore.search", "explore.trail", "Tap a result"),
  link("explore.search", "explore.home", "Back", "back"),
  link("explore.filters", "explore.search", "Tap Show trails", "back"),
  link("explore.trail", "explore.photos", "Tap photo count"),
  link("explore.trail", "explore.conditions", "Tap Conditions"),
  link("explore.trail", "explore.reviews", "Tap rating"),
  link("explore.trail", "record.live", "Tap Start hike"),
  link("explore.trail", "plan.new", "Tap Plan", "modal"),
  link("explore.trail", "explore.home", "Back", "back"),
  link("explore.reviews", "explore.write-review", "Tap Write a review", "modal"),
  link("explore.reviews", "explore.trail", "Back", "back"),
  link("explore.photos", "explore.trail", "Back", "back"),
  link("explore.conditions", "explore.trail", "Back", "back"),

  link("map.home", "map.layers", "Tap layers button", "modal"),
  link("map.home", "map.waypoint", "Tap a pin", "modal"),
  link("map.home", "map.offline", "Tap Offline maps"),
  link("map.waypoint", "explore.trail", "Tap View trail"),
  link("map.offline", "map.download", "Tap Add region", "modal"),
  link("map.offline", "map.home", "Back", "back"),

  link("record.start", "record.live", "Tap Start"),
  link("record.live", "record.paused", "Tap Pause", "modal"),
  link("record.live", "record.sos", "Hold SOS", "modal"),
  link("record.live", "record.summary", "Tap Finish", "replace", { onlyOn: ["ipad"] }),
  link("record.paused", "record.live", "Tap Resume", "back"),
  link("record.paused", "record.summary", "Tap Finish", "replace"),
  link("record.summary", "record.save", "Tap Save hike", "modal"),
  link("record.save", "profile.hike", "Tap Save", "replace"),

  link("plan.list", "plan.new", "Tap New plan", "modal"),
  link("plan.list", "plan.detail", "Tap a plan"),
  link("plan.new", "plan.detail", "Tap Create plan", "replace"),
  link("plan.detail", "plan.gear", "Tap Gear checklist"),
  link("plan.detail", "plan.invite", "Tap Invite", "modal"),
  link("plan.detail", "plan.list", "Back", "back"),
  link("plan.gear", "plan.detail", "Back", "back"),

  link("community.feed", "community.post", "Tap a post"),
  link("community.feed", "community.create", "Tap New post", "modal"),
  link("community.feed", "community.clubs", "Tap Clubs"),
  link("community.post", "community.comments", "Tap comments", "modal"),
  link("community.post", "explore.trail", "Tap trail name"),
  link("community.post", "community.feed", "Back", "back"),
  link("community.clubs", "community.club", "Tap a club"),
  link("community.clubs", "community.feed", "Back", "back"),

  link("profile.home", "profile.history", "Tap See all hikes"),
  link("profile.home", "profile.stats", "Tap Statistics"),
  link("profile.home", "profile.badges", "Tap Achievements"),
  link("profile.home", "plan.list", "Tap My plans"),
  link("profile.home", "settings.home", "Tap settings icon"),
  link("profile.history", "profile.hike", "Tap a hike"),
  link("profile.history", "profile.home", "Back", "back"),
  link("profile.hike", "community.create", "Tap Share", "modal"),

  link("settings.home", "settings.account", "Tap Account"),
  link("settings.home", "settings.notifications", "Tap Notifications"),
  link("settings.home", "settings.units", "Tap Units"),
  link("settings.home", "settings.plus", "Tap Trailhead Plus", "modal"),
  link("settings.home", "settings.help", "Tap Help centre", "external"),
  link("settings.home", "profile.home", "Back", "back"),
  link("settings.account", "settings.home", "Back", "back"),
  link("settings.notifications", "settings.home", "Back", "back"),
  link("settings.units", "settings.home", "Back", "back"),
  link("settings.account", "onboarding.welcome", "Tap Sign out", "replace"),

  ...tabs.flatMap((from) =>
    tabs.flatMap((to, index) => (from === to ? [] : [link(from, to, `${tabNames[index]} tab`, "tab")])),
  ),
];

/** Screens captured in more than the default state. */
export const variants = [
  { screen: "explore.search", state: "empty", title: "Nothing found", trigger: "Search for something unknown" },
  { screen: "explore.home", state: "error", title: "Offline", trigger: "Open without a connection" },
  { screen: "plan.list", state: "empty", title: "No plans yet", trigger: "Open before planning a hike" },
  { screen: "profile.history", state: "empty", title: "No hikes yet", trigger: "Open before the first hike" },
  { screen: "onboarding.sign-in", state: "error", title: "Wrong password", trigger: "Tap Sign in with a wrong password" },
];

/** Left without a screenshot, so the "missing" badge has something to show. */
export const missing = ["explore.write-review", "community.club", "settings.units"];

/** Captured before the last source change, so they show as outdated. */
export const outdated = ["explore.reviews", "plan.gear", "profile.stats"];
