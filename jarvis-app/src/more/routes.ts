// The Settings flow's routes (remodel stage 7: the More list is gone, so the type that named its pages lives on its own).
// Settings itself is a closed list of five (Dave's W18 ruling, adopted 26 December 2026): account (You), subscription, connections (Where Your
// Information Comes From), yourdata and voice. Every other route is a page that lives with its own subject and still opens by its key.
/** Every route, as a list a kept place can be checked against (shell/lastPlace.ts): a route that is not here is a page that is gone. */
export const MORE_ROUTES = ["settings", "profile", "appearance", "categories", "account", "notifsettings", "about", "advanced", "backup", "connections", "aicontrol", "maydo", "sees", "learned", "training", "learninglab", "booking", "terms", "privacy", "support", "admin", "hub", "data", "brainsettings", "emailsignatures", "feedbackstyle", "system", "designpicks", "setupsteps", "tour", "trash", "subscription", "yourdata", "voice"] as const;
export type MoreRoute = (typeof MORE_ROUTES)[number];
