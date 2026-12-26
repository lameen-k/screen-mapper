// Adds the sample app "Trailhead" to a running Screen Mapper server, like the button on its first page.
// Usage: pnpm demo   (SCREEN_MAPPER_URL and SCREEN_MAPPER_TOKEN are optional)
const base = process.env.SCREEN_MAPPER_URL ?? "http://127.0.0.1:4747";
const token = process.env.SCREEN_MAPPER_TOKEN;

try {
  const response = await fetch(`${base}/api/sample`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
  const { name, slug } = await response.json();
  console.log(`Added ${name}. Open ${base}/p/${slug}`);
} catch (error) {
  const offline = error.cause?.code === "ECONNREFUSED";
  console.error(offline ? `No server at ${base}. Start it with "pnpm dev" first.` : error.message);
  process.exitCode = 1;
}
