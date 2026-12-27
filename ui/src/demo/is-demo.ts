/**
 * The online demo: the same interface, with the sample app read from files instead of from a server.
 * Known when it is built, so nothing of the demo ends up in the app. See docs/demo.md.
 */
export const isDemo = import.meta.env.MODE === "demo";

export const getTheApp = "https://github.com/lameen-k/screen-mapper#install";
