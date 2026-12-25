# 8. What happens inside a screen is a state

**Decision.** Steps of a tour, tips, small sheets that close again, and empty or error views are states of one screen, not screens of their own. A screen has an ordered list of `states`, sent by the agent. Something that leads on to other screens, or is a real step of a journey, stays a screen.

**Why.** Seven almost equal screens in a row make a map harder to read. The count beside the title says that there is more, and play mode steps through it.

**Consequences.**
- The order belongs to the screen, not to its screenshots, so it is the same on every target.
- Screenshots in a state that is not listed still show, by name, after the listed ones. The sync report names them, so an agent can put them in order.
- There are no connections between states, and tappable areas belong to the `default` screenshot. In other states, play mode lists the ways on as buttons.
- People cannot reorder states by hand yet. If that comes, `states` becomes a field that can be locked.
