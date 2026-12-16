# Example: one sprint for the live fire map

I wrote this example in December 2026 for the solo build of version 2. It isn't a record of a May sprint, and no customer attended.

## Planning

- **Goal:** a reviewer can see active fires near their ZIP codes and can't mistake the map for an alert.
- **Owner:** the solo builder.
- **Biggest risk:** NASA's service is down during a demo.
- **Cut if it happens:** zooming to one fire. Keep the saved result.

## Story

As an underwriting analyst, I want to see active fires near my ZIP codes so that I have context.

Acceptance criteria:

- The page shows the time of the last satellite update.
- The page says that it is context and not an alert.
- A failed call shows the last saved result with its time.
- A day with no fires says so, and doesn't look like an error.

## Demo script

1. Reviewers read about a fire and don't know if it is near their policies.
2. There was no customer for this sprint. The story came from the build plan.
3. Open **Live fires**, read the update time, and zoom to one fire.
4. Fires have no names in this feed, and small fires are missing.
5. Question for a future reviewer: is 10 km the right distance?

## Retrospective

- **Keep:** run the risky test first. The replay showed that an alert would fail before any alert was built.
- **Change:** try every failure in the browser and not only in unit tests. The browser found that a screen reader would hear "0 fires" while the feed was down.
- **Action:** add a command that starts the app with a failed feed. Done on Dec 16, 2026, as `npm run try:feed`.
