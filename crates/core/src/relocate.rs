//! Using another data folder: what a folder someone picked means, and copying everything there.

use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};

use rusqlite::{Connection as Db, OpenFlags};

use crate::error::{Error, Result, invalid};
use crate::store::{DATABASE, IMAGES, MIGRATIONS, Store};
use crate::work;

/// Made inside a picked folder that already has other things in it.
const OWN_FOLDER: &str = "Screen Mapper";
const TABLES: [&str; 7] = ["projects", "items", "deleted_items", "changes", "change_items", "settings", "agents"];

/// What choosing a folder would do.
#[derive(Debug, PartialEq)]
pub enum Destination {
    /// Nothing of ours is there: everything is copied to it.
    New { folder: PathBuf },
    /// It has projects already, which would be used as they are.
    Existing { folder: PathBuf, projects: Vec<FoundProject> },
}

#[derive(Debug, PartialEq)]
pub struct FoundProject {
    pub name: String,
    pub updated_at: String,
}

impl Store {
    /// Whether a folder has the data of Screen Mapper in it.
    pub fn is_in(folder: &Path) -> bool {
        folder.join(DATABASE).is_file()
    }

    /// Looks at a folder a person picked, without changing anything.
    pub fn destination(&self, picked: &Path) -> Result<Destination> {
        let here = self.folder().canonicalize()?;
        let picked = picked.canonicalize()?;
        let own = picked.join(OWN_FOLDER);
        if picked.starts_with(&here) || (own.exists() && own.canonicalize()? == here) {
            return invalid("Screen Mapper already uses that folder");
        }
        for folder in [&picked, &own] {
            if Self::is_in(folder) {
                return Ok(Destination::Existing { folder: folder.clone(), projects: found_projects(folder)? });
            }
        }
        let folder = if is_empty(&picked)? { picked } else { own };
        if folder.exists() && !is_empty(&folder)? {
            return invalid(format!("{} has other files in it. Choose an empty folder", folder.display()));
        }
        Ok(Destination::New { folder })
    }

    /// Copies everything to an empty or new folder, checks the copy and opens it. This folder stays as it is.
    /// If anything goes wrong, what was copied is removed.
    pub fn copy_to(&self, folder: &Path) -> Result<Store> {
        let made = !folder.exists();
        fs::create_dir_all(folder)?;
        if !is_empty(folder)? {
            return invalid(format!("{} is not empty", folder.display()));
        }
        self.copy_into(folder).inspect_err(|_| {
            // Only what the copy made: the folder was empty.
            for name in [DATABASE.to_string(), format!("{DATABASE}-wal"), format!("{DATABASE}-shm")] {
                let _ = fs::remove_file(folder.join(name));
            }
            let _ = fs::remove_dir_all(folder.join(IMAGES));
            if made {
                let _ = fs::remove_dir(folder);
            }
        })
    }

    fn copy_into(&self, folder: &Path) -> Result<Store> {
        // Held to the end, so that nothing changes while it is copied.
        let db = self.db();
        let target = folder.join(DATABASE);
        let Some(target) = target.to_str() else { return invalid("The name of that folder cannot be used") };
        db.execute("VACUUM INTO ?1", [target])?;

        let (from, to) = (self.folder().join(IMAGES), folder.join(IMAGES));
        fs::create_dir(&to)?;
        let mut names = vec![];
        for entry in fs::read_dir(&from)? {
            let entry = entry?;
            if entry.file_type()?.is_file() {
                names.push(entry.file_name());
            }
        }
        work::share(names, |part| {
            part.into_iter()
                .map(|name| {
                    let bytes = fs::read(from.join(&name))?;
                    let mut file = File::create_new(to.join(&name))?;
                    file.write_all(&bytes)?;
                    file.sync_all()?;
                    if fs::read(to.join(&name))? != bytes {
                        return Err(damaged());
                    }
                    Ok(())
                })
                .collect::<Result<Vec<()>>>()
        })?;

        let copy = Store::open(folder)?;
        {
            let copied = copy.db();
            let health: String = copied.query_row("PRAGMA integrity_check", [], |r| r.get(0))?;
            if health != "ok" {
                return Err(damaged());
            }
            for table in TABLES {
                let count =
                    |db: &Db| db.query_row(&format!("SELECT count(*) FROM {table}"), [], |r| r.get::<_, i64>(0));
                if count(&db)? != count(&copied)? {
                    return Err(damaged());
                }
            }
        }
        Ok(copy)
    }
}

fn damaged() -> Error {
    Error::Io(io::Error::other("The copy is not the same as the original"))
}

/// Finder leaves a `.DS_Store` in folders that look empty.
fn is_empty(folder: &Path) -> io::Result<bool> {
    for entry in fs::read_dir(folder)? {
        if entry?.file_name() != ".DS_Store" {
            return Ok(false);
        }
    }
    Ok(true)
}

fn found_projects(folder: &Path) -> Result<Vec<FoundProject>> {
    let db = Db::open_with_flags(folder.join(DATABASE), OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    let version = db.query_row("PRAGMA user_version", [], |r| r.get::<_, u32>(0))? as usize;
    if version == 0 {
        return invalid("The data in that folder is not from Screen Mapper");
    }
    if version > MIGRATIONS.len() {
        return invalid("That folder was made by a newer version of Screen Mapper. Update the app to use it");
    }
    let mut query =
        db.prepare("SELECT json_extract(data, '$.name'), updated_at FROM projects ORDER BY updated_at DESC")?;
    let found = query.query_map([], |r| Ok(FoundProject { name: r.get(0)?, updated_at: r.get(1)? }))?;
    Ok(found.collect::<rusqlite::Result<_>>()?)
}
