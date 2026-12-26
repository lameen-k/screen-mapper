# 010: A project moves as one file, and an import is always a new project

**Choice.** "Export project" makes one `.screenmapper` file: a zip with `project.json` and the original screenshots. It has everything but the undo history. An import adds a new project with new ids, and never merges into one that is there.

**Why.** People need a way to back up, change computers and give a project to someone, without knowing about the data folder. An import that merges could damage the only good copy. The history is left out because it holds every replaced screenshot, which would make the file much larger. The JSON export stays: it is small, can be kept with an app's code, and a sync accepts it.

**Cost.** Importing a newer version of a project leaves two of them, and a person deletes the old one. The file has a `format` number, and an older Screen Mapper refuses a newer one. Files made by a released version must stay readable, so a field that is added to the model later needs a default.
