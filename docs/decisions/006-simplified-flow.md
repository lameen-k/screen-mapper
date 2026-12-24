# 6. The simplified flow is worked out, not stored

**Decision.** The simplified flow is a view of the one shared flow. A sheet or modal with a parent is a detail and is tucked into that parent, unless a main screen lives inside it. Everything else is a main screen. A screen's `level` (`auto`, `main`, `detail`) overrides this, and people's choices are locked like any other field.

**Why.** Complete maps are what agents should make, but a map with every sheet and confirmation is hard to read: a real app had 117 screens, of which 48 are main ones. Agents already send `kind` and `parent`, so existing maps work without being mapped again.

**Consequences.**
- Where a path runs through hidden screens, the interface draws one arrow for it. That arrow is never saved.
- Each flow has its own positions (`simpleX`, `simpleY`), because an arrangement for 117 screens leaves holes with 48.
- Projects with more than 40 screens open simplified. The choice is remembered per project in the browser.
