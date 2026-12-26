# 011: Only a person at the computer can change the data folder

**Choice.** The desktop app has an advanced setting for another data folder. The app copies everything, checks the copy, and only then switches. The old folder stays as it is. A folder that already has projects is used as it is, and never merged. The person picks the folder and confirms in windows of the system. The HTTP request that opens those windows takes no path, and agents have no tool for it.

The choice is in `settings.json` in the app's own configuration folder, because it cannot be inside the folder it points to. `SCREEN_MAPPER_DATA` wins over it and hides the setting. Other ways to run the server have only the variable.

**Why.** Some people want their maps on a larger disk. Copying before switching means that a full disk or an interruption cannot lose anything. A web page or an agent that could send a path could make Screen Mapper write anywhere.

Changing happens without a restart: every request waits until it is done, so an agent's edit cannot end up in the old folder.

**Cost.** The old folder keeps using space until the person deletes it. If the chosen folder is gone at the next start, such as on a disk that is not connected, the app asks what to do and never starts with an empty map by itself. Folders on a network or synced by iCloud or Dropbox can damage a database, and we only warn about those we recognise by name.
