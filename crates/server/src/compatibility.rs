//! Agents may still call the tools as an earlier version described them. See `compatibility/README.md`.

use std::path::Path;

use serde_json::{Value, json};

use crate::mcp::Tools;

/// Every way in which a call that was fine for `old` could be refused by `new`.
fn tool_problems(old: &[Value], new: &[Value]) -> Vec<String> {
    let mut problems = vec![];
    for tool in old {
        let name = tool["name"].as_str().unwrap();
        match new.iter().find(|t| t["name"] == name) {
            None => problems.push(format!("{name}: the tool is gone")),
            Some(now) => {
                let (old, new) = (&tool["inputSchema"], &now["inputSchema"]);
                problems.extend(schema_problems((old, old), (new, new), name));
            }
        }
    }
    problems
}

/// A schema, and the document it is from, for its references.
type Schema<'a> = (&'a Value, &'a Value);

/// The kinds of value a schema accepts: one for each choice, and one for each value of an enum.
fn choices((schema, document): Schema) -> Vec<Value> {
    if let Some(path) = schema["$ref"].as_str() {
        let found = document.pointer(path.trim_start_matches('#')).expect("a known reference");
        return choices((found, document));
    }
    if let Some(any) = schema["oneOf"].as_array().or(schema["anyOf"].as_array()) {
        return any.iter().flat_map(|one| choices((one, document))).collect();
    }
    if let Some(values) = schema["enum"].as_array() {
        return values.iter().map(|value| json!({ "const": value })).collect();
    }
    if let Some(types) = schema["type"].as_array() {
        let with = |kind: &Value| {
            let mut one = schema.clone();
            one["type"] = kind.clone();
            one
        };
        return types.iter().map(with).collect();
    }
    vec![schema.clone()]
}

fn schema_problems(old: Schema, new: Schema, place: &str) -> Vec<String> {
    let now = choices(new);
    let check = |choice: &Value| {
        let results = now.iter().map(|other| choice_problems((choice, old.1), (other, new.1), place));
        results.min_by_key(Vec::len).unwrap_or_default()
    };
    choices(old).iter().flat_map(check).collect()
}

fn choice_problems(old: Schema, new: Schema, place: &str) -> Vec<String> {
    let ((a, _), (b, _)) = (old, new);
    if let Some(value) = b.get("const") {
        return if a.get("const") == Some(value) { vec![] } else { vec![format!("{place}: no longer accepts {a}")] };
    }
    if let Some(value) = a.get("const") {
        let fits = b["type"].is_null() || (b["type"] == "string") == value.is_string();
        return if fits { vec![] } else { vec![format!("{place}: no longer accepts {value}")] };
    }
    let number = a["type"] == "integer" && b["type"] == "number";
    if !b["type"].is_null() && a["type"] != b["type"] && !number {
        return vec![format!("{place}: was {}, is {}", a["type"], b["type"])];
    }
    let mut problems = vec![];
    for (name, schema) in a["properties"].as_object().into_iter().flatten() {
        let place = format!("{place}.{name}");
        match b["properties"].get(name) {
            Some(now) => problems.extend(schema_problems((schema, old.1), (now, new.1), &place)),
            None => problems.push(format!("{place}: is gone")),
        }
    }
    let empty = vec![];
    let required = |schema: &Value| schema["required"].as_array().unwrap_or(&empty).clone();
    for name in required(b).iter().filter(|name| !required(a).contains(name)) {
        problems.push(format!("{place}.{}: is now required", name.as_str().unwrap_or_default()));
    }
    for part in ["items", "additionalProperties"] {
        if a[part].is_object() && b[part].is_object() {
            problems.extend(schema_problems((&a[part], old.1), (&b[part], new.1), &format!("{place}[]")));
        } else if a[part].is_object() && b[part] == false {
            problems.push(format!("{place}: no longer takes other names"));
        }
    }
    problems
}

fn tools_now() -> Vec<Value> {
    Tools::list().iter().map(|tool| serde_json::to_value(tool).unwrap()).collect()
}

#[test]
fn agents_can_call_tools_as_every_version_described_them() {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../compatibility");
    let mut checked = 0;
    for version in std::fs::read_dir(folder).unwrap().map(|entry| entry.unwrap().path()) {
        let Ok(tools) = std::fs::read(version.join("tools.json")) else { continue };
        let tools: Vec<Value> = serde_json::from_slice(&tools).unwrap();
        let problems = tool_problems(&tools, &tools_now());
        assert!(problems.is_empty(), "{} described these differently:\n{}", version.display(), problems.join("\n"));
        checked += 1;
    }
    assert!(checked > 0);
}

/// The check itself, on every kind of change it is there for.
#[test]
fn changes_that_break_agents_are_noticed() {
    let now = tools_now();
    let after = |tool: &str, change: &dyn Fn(&mut Value)| {
        let mut new = now.clone();
        change(new.iter_mut().find(|t| t["name"] == tool).unwrap());
        tool_problems(&now, &new)
    };
    let sync = |path: &'static str, value: Value| {
        after("sync_map", &move |tool| {
            let place = tool["inputSchema"].pointer_mut(path);
            *place.unwrap_or_else(|| panic!("{path} is not in the schema")) = value.clone();
        })
    };
    assert_eq!(tool_problems(&now, &now), [""; 0]);
    assert_eq!(after("get_map", &|tool| tool["name"] = json!("read_map")), ["get_map: the tool is gone"]);
    let gone = after("get_screenshots", &|tool| {
        tool["inputSchema"]["properties"].as_object_mut().unwrap().remove("small");
    });
    assert_eq!(gone, ["get_screenshots.small: is gone"]);
    let required = after("get_screenshots", &|tool| tool["inputSchema"]["required"] = json!(["project", "screens"]));
    assert_eq!(required, ["get_screenshots.screens: is now required"]);
    let deeper = sync("/$defs/SyncScreen/required", json!(["key", "title"]));
    assert_eq!(deeper, ["sync_map.map.screens[].title: is now required"]);
    assert!(sync("/$defs/SyncScreen/properties/key/type", json!("integer"))[0].contains("was \"string\""));
    assert!(!sync("/$defs/Platform/enum", json!(["ios", "android", "web"])).is_empty());

    // What does no harm.
    assert_eq!(sync("/$defs/Platform/enum", json!(["ios", "android", "web", "other", "tv"])), [""; 0]);
    let more = after("get_map", &|tool| tool["inputSchema"]["properties"]["group"] = json!({ "type": "string" }));
    assert_eq!(more, [""; 0]);
}
