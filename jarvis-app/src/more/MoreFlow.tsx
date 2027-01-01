import { Suspense, useEffect, useState } from "react";
import { useSaysSpot } from "../shell/lastPlace";
import SkeletonScreen from "../shared/SkeletonScreen";
import { lazyWithRecovery } from "../shell/chunkRecovery";
import type { MoreRoute } from "./routes";
import { usePushDepth } from "../shared/pushNav";
import ProfilePage from "../settings/ProfilePage";
import AppearancePage from "../settings/AppearancePage";
import FeedbackStylePage from "../settings/FeedbackStylePage";
import TrainingPage from "../settings/TrainingPage";
import BookingPage from "../settings/BookingPage";
import SettingsPage from "./SettingsPage";
import AccountPage from "../settings/AccountPage";
import NotificationsPage from "../settings/NotificationsPage";
import AboutPage from "../settings/AboutPage";
import AdvancedPage from "../settings/AdvancedPage";
import BackupPage from "../settings/BackupPage";
import TermsPage from "../settings/TermsPage";
import PrivacyPage from "../settings/PrivacyPage";
import SupportPage from "../settings/SupportPage";
import ConnectionsPage from "../connections/ConnectionsPage";
import AIControlPage from "../settings/AIControlPage";
import WhatItMayDoPage from "../settings/WhatItMayDoPage";
import WhatItSeesPage from "../settings/WhatItSeesPage";
import WhatItRemembersPage from "../settings/WhatItRemembersPage";
import BrainSettingsPage from "../settings/BrainSettingsPage";
import EmailSignaturesPage from "../settings/EmailSignaturesPage";
import LearningLabPage from "../settings/LearningLabPage";
import DesignPicksPage from "../picks/DesignPicksPage";
import CategoriesFlow from "../categories/CategoriesFlow";
import SetupStepsPage from "../settings/SetupStepsPage";
import TourPage from "../settings/TourPage";
import type { OneShot } from "../shell/intents";
import TrashPage from "../settings/TrashPage";
import SystemPage from "../settings/SystemPage";
import SubscriptionPage from "../settings/SubscriptionPage";
import YourDataPage from "../settings/YourDataPage";
import VoicePage from "../settings/VoicePage";
import { useSettingsDoors } from "./doors";
/** A page's name, for the back of a page one tap inside it. */
const NAMES: Partial<Record<MoreRoute, string>> = { account: "You", subscription: "Your Subscription", yourdata: "Your Data", system: "System", learned: "What It Remembers", about: "About HAiGEN" };
// Admin is a hidden owner-only surface; its chunk loads on first open.
const AdminPanel = lazyWithRecovery(() => import("../admin/AdminPanel"));
import { createAdminApi, adminConfigured, makeSampleAdminSource } from "../admin/AdminService";
import { useAdminProbe } from "../admin/useIsAdmin";
import { useAuth } from "../auth/AuthProvider";
import { backendConfigured } from "../data/store";

// THE SETTINGS FLOW. Its root is Settings: a closed list of five (Dave's W18 ruling, adopted 26 December 2026; more/SettingsPage.tsx). Every other
// page here left that list and lives with its own subject (settings/homes.ts); it still opens by its key, from the sidebar's search or as a
// `guest` of its subject's page (more/SettingsGuest.tsx), and its way back says where he came from.
export default function MoreFlow({
  onSignOut: signOutProp,
  openRoute,
  trashIntent,
  onRouteConsumed,
  onArrange: arrangeProp,
  onArrangeSidebar: sidebarProp,
  onPermissions: permissionsProp,
  onAssistants: assistantsProp,
  guest,
}: {
  onSignOut?: () => void;
  // Deep-link intent from elsewhere in the shell (e.g. Email's Open
  // Connections button). Consumed once.
  openRoute?: MoreRoute | null;
  trashIntent?: OneShot<string>;
  onRouteConsumed?: () => void;
  /** Two sheets of Needs You that are set from here (Arrange Needs You, AI Permissions). */
  onArrange?: (() => void) | undefined;
  /** The sidebar, open in its arranging state. */
  onArrangeSidebar?: (() => void) | undefined;
  onPermissions?: (() => void) | undefined;
  /** The assistants' own pages, on the AI Hub. */
  onAssistants?: (() => void) | undefined;
  /** One page of this flow, opened from its subject's page: it opens on `route`, and its back says `back` and leaves. */
  guest?: { route: MoreRoute; back: string; onLeave: () => void; kind?: string };
}) {
  // A door the caller did not hand in is the shell's own (more/doors.tsx), so a guest reaches the same sheets.
  const shell = useSettingsDoors();
  const onSignOut = signOutProp ?? shell.onSignOut, onArrange = arrangeProp ?? shell.onArrange, onArrangeSidebar = sidebarProp ?? shell.onArrangeSidebar;
  const onPermissions = permissionsProp ?? shell.onPermissions, onAssistants = assistantsProp ?? shell.onAssistants;
  const adminProbe = useAdminProbe();
  const isAdmin = adminProbe.state === "yes";
  const { session } = useAuth();
  const canAdmin = !backendConfigured || isAdmin;
  // PLUMB-F-21 (2026-09-05): isAdmin IS the probe. useIsAdmin only returns
  // true on a 200 from /api/admin/usage, so it says the admin server is
  // deployed and answering for this account; the panel no longer waits on a
  // build flag nobody set to admit that.
  const adminSource = backendConfigured
    ? createAdminApi(session?.access_token || "", isAdmin || adminConfigured())
    : makeSampleAdminSource();
  const [route, setRoute] = useState<"hub" | MoreRoute | "terms" | "privacy" | "support" | "admin">(guest?.route ?? "hub");
  // The settings page that is open, for a return to it (shell/lastPlace.ts). A guest is a page of its subject, and says nothing.
  useSaysSpot(guest ? null : "route", route === "hub" ? "settings" : route);

  useEffect(() => {
    if (openRoute) { setRoute(openRoute); onRouteConsumed?.(); }
     
  }, [openRoute]);

  // Stack depth per route, so navigation animates as an iOS push going deeper
  // and a pop coming back, whatever path led here.
  // THE MAP (remodel stage 7, Alfred's audit item 19: "The junk drawer. What survives moves to its real home, and the bucket goes";
  // item 26: "Keep Account, Appearance, AI Control, Connections, Training, What HAiGEN Learned. Edit Tabs goes (the tab bar goes),
  // Email Sections goes (HAiGEN files email). Backup and Advanced fold into one system page."). The More list is gone: this flow's
  // root IS Settings. A page that was its own Settings row lives one tap inside the page it belongs to, and backs out to it.
  const DEPTH: Record<string, number> = {
    hub: 0, settings: 0,
    appearance: 1, connections: 1, account: 1, subscription: 1, yourdata: 1, voice: 1, aicontrol: 1, maydo: 1, sees: 1, learned: 2, training: 1, system: 1,
    notifsettings: 1, about: 2, advanced: 1, backup: 1, booking: 1, emailsignatures: 1, feedbackstyle: 1, brainsettings: 3, learninglab: 2, designpicks: 2, setupsteps: 2, trash: 2, categories: 3, tour: 2,
    profile: 2, terms: 3, privacy: 3, support: 3, admin: 3,
  };
  const pushCls = usePushDepth(DEPTH[route] ?? 1);
  // The way out of a first page: to Settings, or, for a guest, back to the page that opened it.
  const top = guest?.back ?? "Settings";
  const home = () => { if (guest) guest.onLeave(); else setRoute("hub"); };
  // A page one tap inside another backs out to it; opened by its own key (the sidebar's search, a guest), it backs out of the flow.
  const [via, setVia] = useState<Partial<Record<string, MoreRoute>>>({});
  const go = (to: MoreRoute, from: MoreRoute) => { setVia((v) => ({ ...v, [to]: from })); setRoute(to); };
  const backOf = (r: string): { label: string; run: () => void } => {
    const from = via[r];
    return from ? { label: NAMES[from] ?? "Settings", run: () => { setVia((v) => { const n = { ...v }; delete n[r]; return n; }); setRoute(from); } } : { label: top, run: home };
  };
  // Profile has two doors, Settings and Edit Profile on You; back goes to the one he used.
  const [viaAccount, setViaAccount] = useState(false);
  // The areas have two doors as well, Setup Questions and What It Sees.
  const [viaSees, setViaSees] = useState(false);

  const screen = (() => {
  // THE FIVE (Settings, in his order) and the pages one tap inside each.
  if (route === "account") return <AccountPage onBack={home} onEditProfile={() => { setViaAccount(true); setRoute("profile"); }} onNoticed={() => go("learned", "account")} onSignOut={onSignOut} also={[{ label: "Setup Questions", icon: "wrench", onOpen: () => setRoute("setupsteps") }, { label: "Tour of HAiGEN", icon: "flag", onOpen: () => setRoute("tour") }]} />;
  if (route === "profile") return <ProfilePage back={viaAccount ? "You" : top} onBack={() => { setViaAccount(false); if (viaAccount) setRoute("account"); else home(); }} />;
  if (route === "learned") { const b = backOf("learned"); return <WhatItRemembersPage back={b.label} onBack={b.run} also={[{ label: "Brain", icon: "brain", onOpen: () => setRoute("brainsettings") }]} />; }
  if (route === "brainsettings") return <BrainSettingsPage onBack={() => setRoute("learned")} />;
  if (route === "setupsteps") return <SetupStepsPage onBack={() => setRoute("account")} onOpen={setRoute} />;
  if (route === "tour") return <TourPage onBack={() => setRoute("account")} />;
  if (route === "subscription") return <SubscriptionPage onBack={home} onOwnAI={onAssistants} also={[{ label: "About HAiGEN", icon: "info", onOpen: () => go("about", "subscription") }]} />;
  if (route === "connections") return <ConnectionsPage onBack={home} />;
  if (route === "yourdata") return <YourDataPage onBack={home} onTrash={() => go("trash", "yourdata")} />;
  if (route === "voice") return <VoicePage onBack={home} />;
  // THE PAGES THAT LEFT SETTINGS. Each lives with its subject now (settings/homes.ts) and is still opened here by its key.
  if (route === "appearance") { const b = backOf("appearance"); return <AppearancePage back={b.label} onBack={b.run} />; }
  if (route === "feedbackstyle") return <FeedbackStylePage back={top} onBack={home} />;
  if (route === "training") return <TrainingPage back={top} onBack={home} />;
  if (route === "booking") return <BookingPage back={top} onBack={home} />;
  if (route === "categories") return <CategoriesFlow back={viaSees ? "What It Sees" : "Setup Questions"} onBack={() => { setViaSees(false); setRoute(viaSees ? "sees" : "setupsteps"); }} />;
  if (route === "notifsettings") return <NotificationsPage back={top} onBack={home} />;
  if (route === "aicontrol") return <AIControlPage back={top} onBack={home} />;
  if (route === "maydo") return <WhatItMayDoPage back={top} onBack={home} onTools={onPermissions} />;
  if (route === "sees") return <WhatItSeesPage back={top} onBack={home} onAreas={() => { setViaSees(true); setRoute("categories"); }} onAssistants={guest ? undefined : onAssistants} />;
  if (route === "emailsignatures") return <EmailSignaturesPage back={top} onBack={home} onOpenConnections={() => setRoute("connections")} />;
  if (route === "about") { const b = backOf("about"); return <AboutPage back={b.label} onBack={b.run} onTerms={() => setRoute("terms")} onPrivacy={() => setRoute("privacy")} onSupport={() => setRoute("support")} onSecret={() => setRoute("admin")} />; }
  if (route === "admin") return <Suspense fallback={<SkeletonScreen />}><AdminPanel isAdmin={canAdmin} probe={backendConfigured ? adminProbe.state : "yes"} onRecheck={adminProbe.recheck} source={adminSource} onBack={() => setRoute("about")} /></Suspense>;
  if (route === "terms") return <TermsPage onBack={() => setRoute("about")} />;
  if (route === "privacy") return <PrivacyPage onBack={() => setRoute("about")} />;
  if (route === "support") return <SupportPage onBack={() => setRoute("about")} />;
  // Backup and Advanced are one page; an old deep link to either lands on it.
  if (route === "system" || route === "advanced" || route === "backup") return <SystemPage back={top} onBack={home} onLearningLab={() => setRoute("learninglab")} onAbout={() => go("about", "system")} onDesignPicks={() => setRoute("designpicks")} onTrash={() => go("trash", "system")} onAppearance={() => go("appearance", "system")} onArrangeSidebar={onArrangeSidebar} />;
  if (route === "trash") { const b = backOf("trash"); return <TrashPage target={trashIntent} back={b.label} onBack={b.run} {...(guest?.kind ? { kind: guest.kind } : {})} />; }
  if (route === "designpicks") return <DesignPicksPage onBack={() => setRoute("system")} />;
  if (route === "learninglab") return <LearningLabPage onBack={() => setRoute("system")} />;

  return <SettingsPage onNavigate={(r) => setRoute(r)} />;
  })();

  return <div className={pushCls} key={route}>{screen}</div>;
}
