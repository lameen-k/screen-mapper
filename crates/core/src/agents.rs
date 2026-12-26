//! Which coding agents have been here. They do not stay connected: they ask something, get an answer and leave.

use rusqlite::params;

use crate::Result;
use crate::model::Agent;
use crate::store::{Store, now};

/// Any program can give any name, so the list has an end.
const MOST: u32 = 20;
const LONGEST: usize = 80;

/// What an agent says about itself.
#[derive(Clone, Debug, Default)]
pub struct Visitor {
    /// The name in the protocol. Older agents give it only when they connect.
    pub name: Option<String>,
    pub title: Option<String>,
    pub version: String,
    /// Sent with every request, so later ones can be matched to a name.
    pub user_agent: String,
}

impl Store {
    /// Agents that have been here, the latest first.
    pub fn agents(&self) -> Result<Vec<Agent>> {
        let db = self.db();
        let mut query = db.prepare(
            "SELECT name, title, version, connected_at, last_seen_at FROM agents ORDER BY last_seen_at DESC, name",
        )?;
        let agents = query.query_map([], |r| {
            Ok(Agent {
                name: r.get(0)?,
                title: r.get(1)?,
                version: r.get(2)?,
                connected_at: r.get(3)?,
                last_seen_at: r.get(4)?,
            })
        })?;
        Ok(agents.collect::<rusqlite::Result<_>>()?)
    }

    /// An agent connected, or used a tool. Without a name it counts only if it is clear which agent it is.
    pub fn agent_seen(&self, visitor: &Visitor, connected: bool) -> Result<()> {
        let db = self.db();
        let user_agent = clean(&visitor.user_agent);
        let name = visitor.name.as_deref().map(clean).filter(|name| !name.is_empty());
        let Some(name) = name else {
            db.execute(
                "UPDATE agents SET last_seen_at = ?2 WHERE user_agent = ?1 AND ?1 <> ''
                 AND (SELECT count(*) FROM agents WHERE user_agent = ?1) = 1",
                [user_agent, now()],
            )?;
            return Ok(());
        };
        let title = visitor.title.as_deref().map(clean).filter(|t| !t.is_empty()).unwrap_or_else(|| readable(&name));
        db.execute(
            "INSERT INTO agents (name, title, version, user_agent, connected_at, last_seen_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?5)
             ON CONFLICT (name) DO UPDATE SET title = ?2, version = ?3, user_agent = ?4, last_seen_at = ?5,
             connected_at = iif(?6, ?5, connected_at)",
            params![name, title, clean(&visitor.version), user_agent, now(), connected],
        )?;
        db.execute(
            "DELETE FROM agents WHERE name NOT IN (SELECT name FROM agents ORDER BY last_seen_at DESC LIMIT ?1)",
            [MOST],
        )?;
        Ok(())
    }
}

fn clean(text: &str) -> String {
    text.trim().chars().filter(|c| !c.is_control()).take(LONGEST).collect()
}

/// `claude-code` as people write it: Claude Code.
fn readable(name: &str) -> String {
    match name {
        "codex-mcp-client" => return "Codex".into(),
        "cursor-vscode" => return "Cursor".into(),
        "opencode" => return "OpenCode".into(),
        "gemini-cli-mcp-client" => return "Gemini CLI".into(),
        _ if name.contains(' ') || name.contains(char::is_uppercase) => return name.into(),
        _ => {}
    }
    let words = name.split(['-', '_']).filter(|word| !word.is_empty()).map(|word| {
        let mut letters = word.chars();
        letters.next().map(|first| first.to_uppercase().chain(letters).collect::<String>()).unwrap_or_default()
    });
    words.collect::<Vec<_>>().join(" ")
}
