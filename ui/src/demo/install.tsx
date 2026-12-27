import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CopyField } from "@/features/shared/copy-field";
import { repository } from "./repository";

const download = `${repository}/releases/latest/download`;
const link = "text-primary underline underline-offset-3";

/** The system people are most likely to install it on: the one they are using. */
function currentSystem() {
  const { userAgent } = navigator;
  if (userAgent.includes("Windows")) return "windows";
  return userAgent.includes("Linux") && !userAgent.includes("Android") ? "linux" : "mac";
}

const openIt = (
  <p>
    Then open <code className="font-mono text-xs">http://127.0.0.1:4747</code> in your browser.
  </p>
);

export function Install() {
  return (
    <section aria-labelledby="install" className="flex flex-col gap-2.5 border-t pt-4">
      <h2 id="install" className="font-semibold">
        Install
      </h2>
      <Tabs defaultValue={currentSystem()} className="gap-3 [&_[role=tabpanel]]:flex [&_[role=tabpanel]]:flex-col [&_[role=tabpanel]]:gap-2">
        <TabsList className="h-8 w-full">
          <TabsTrigger value="mac">Mac</TabsTrigger>
          <TabsTrigger value="windows">Windows</TabsTrigger>
          <TabsTrigger value="linux">Linux</TabsTrigger>
          <TabsTrigger value="docker">Docker</TabsTrigger>
        </TabsList>
        <TabsContent value="mac">
          <p>
            <a className={link} href={`${download}/Screen-Mapper.dmg`}>
              Download the app
            </a>
            , or use Homebrew:
          </p>
          <CopyField value="brew install --cask lameen-k/tap/screen-mapper" />
        </TabsContent>
        <TabsContent value="windows">
          <p>
            <a className={link} href={`${download}/Screen-Mapper-windows-x64.zip`}>
              Download the .zip
            </a>
            , unpack it and run <code className="font-mono text-xs">screen-mapper.exe</code>.
          </p>
          {openIt}
        </TabsContent>
        <TabsContent value="linux">
          <CopyField value={`curl -L ${download}/Screen-Mapper-linux-x64.tar.gz | tar xz\n./screen-mapper/screen-mapper`} />
          <p>
            On an ARM computer, use <code className="font-mono text-xs">arm64</code> instead of{" "}
            <code className="font-mono text-xs">x64</code>.
          </p>
          {openIt}
        </TabsContent>
        <TabsContent value="docker">
          <CopyField value="docker run -p 4747:4747 -e SCREEN_MAPPER_TOKEN=choose-a-long-secret -v screen-mapper:/data ghcr.io/lameen-k/screen-mapper" />
          <p>Put it behind HTTPS before you open it to the internet.</p>
        </TabsContent>
      </Tabs>
    </section>
  );
}
