import { Suspense, useEffect, useState } from "react";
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
import TrashPage from "../settings/TrashPage";
import SystemPage from "../settings/SystemPage";
// Admin is a hidden owner-only surface; its chunk loads on first open.
const AdminPanel = lazyWithRecovery(() => import("../admin/AdminPanel"));
import { createAdminApi, adminConfigured, makeSampleAdminSource } from "../admin/AdminService";
import { useAdminProbe } from "../admin/useIsAdmin";
import { useAuth } from "../auth/AuthProvider";
import { backendConfigured } from "../data/store";

// The More tab: a hub of the pages not in the tab bar (extras), plus the
// More-only screens (Edit Tabs and Settings). Feature extras are opened by the
// shell (onOpenExtra) so they render full-screen with the dock; settings screens
// stay inside More with a back button.
export default function MoreFlow({
  onSignOut,
  openRoute,
  onRouteConsumed,
  onArrange,
  onArrangeSidebar,
  onPermissions,
  onAssistants,
}: {
  onSignOut?: () => void;
  // Deep-link intent from elsewhere in the shell (e.g. Email's Open
  // Connections button). Consumed once.
  openRoute?: MoreRoute | null;
  onRouteConsumed?: () => void;
  /** Two sheets of Needs You that are set from here (Arrange Needs You, AI Permissions). */
  onArrange?: (() => void) | undefined;
  /** The sidebar, open in its arranging state (Dave, 25 December 2026: "Arrange the Sidebar moves inside Settings with the rest"). */
  onArrangeSidebar?: (() => void) | undefined;
  onPermissions?: (() => void) | undefined;
  /** The assistants' own pages, on the AI Hub. */
  onAssistants?: (() => void) | undefined;
}) {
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
  const [route, setRoute] = useState<"hub" | MoreRoute | "terms" | "privacy" | "support" | "admin">("hub");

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
    appearance: 1, connections: 1, account: 1, aicontrol: 1, maydo: 1, sees: 1, learned: 1, training: 1, system: 1,
    notifsettings: 1, about: 2, advanced: 1, backup: 1, booking: 1, emailsignatures: 1, feedbackstyle: 1, brainsettings: 2, learninglab: 2, designpicks: 2, setupsteps: 2, trash: 2, categories: 3, tour: 2,
    profile: 2, terms: 3, privacy: 3, support: 3, admin: 3,
  };
  const pushCls = usePushDepth(DEPTH[route] ?? 1);
  const home = () => setRoute("hub");
  // Profile has two doors, Settings and Edit Profile on Account; back goes to the one he used.
  const [viaAccount, setViaAccount] = useState(false);
  // The areas have two doors as well, Setup Questions and What It Sees.
  const [viaSees, setViaSees] = useState(false);

  const screen = (() => {
  if (route === "profile") return <ProfilePage back={viaAccount ? "Account" : "Settings"} onBack={() => { setViaAccount(false); setRoute(viaAccount ? "account" : "hub"); }} />;
  if (route === "appearance") return <AppearancePage onBack={home} />;
  if (route === "feedbackstyle") return <FeedbackStylePage onBack={home} />;
  if (route === "training") return <TrainingPage onBack={home} />;
  if (route === "booking") return <BookingPage onBack={home} />;
  if (route === "connections") return <ConnectionsPage onBack={home} />;
  if (route === "account") return <AccountPage onBack={home} onEditProfile={() => { setViaAccount(true); setRoute("profile"); }} onSignOut={onSignOut} also={[{ label: "Setup Questions", icon: "wrench", onOpen: () => setRoute("setupsteps") }, { label: "Tour of HAiGEN", icon: "flag", onOpen: () => setRoute("tour") }]} />;
  if (route === "setupsteps") return <SetupStepsPage onBack={() => setRoute("account")} onOpen={setRoute} />;
  if (route === "categories") return <CategoriesFlow back={viaSees ? "What It Sees" : "Setup Questions"} onBack={() => { setViaSees(false); setRoute(viaSees ? "sees" : "setupsteps"); }} />;
  if (route === "tour") return <TourPage onBack={() => setRoute("account")} />;
  if (route === "notifsettings") return <NotificationsPage onBack={home} />;
  if (route === "aicontrol") return <AIControlPage onBack={home} />;
  if (route === "maydo") return <WhatItMayDoPage onBack={home} onTools={onPermissions} />;
  if (route === "sees") return <WhatItSeesPage onBack={home} onAreas={() => { setViaSees(true); setRoute("categories"); }} onAssistants={onAssistants} />;
  if (route === "emailsignatures") return <EmailSignaturesPage onBack={home} onOpenConnections={() => setRoute("connections")} />;
  if (route === "learned") return <WhatItRemembersPage onBack={home} also={[{ label: "Brain", icon: "brain", onOpen: () => setRoute("brainsettings") }]} />;
  if (route === "brainsettings") return <BrainSettingsPage onBack={() => setRoute("learned")} />;
  if (route === "about") return <AboutPage onBack={() => setRoute("system")} onTerms={() => setRoute("terms")} onPrivacy={() => setRoute("privacy")} onSupport={() => setRoute("support")} onSecret={() => setRoute("admin")} />;
  if (route === "admin") return <Suspense fallback={<div className="screen" />}><AdminPanel isAdmin={canAdmin} probe={backendConfigured ? adminProbe.state : "yes"} onRecheck={adminProbe.recheck} source={adminSource} onBack={() => setRoute("system")} /></Suspense>;
  if (route === "terms") return <TermsPage onBack={() => setRoute("about")} />;
  if (route === "privacy") return <PrivacyPage onBack={() => setRoute("about")} />;
  if (route === "support") return <SupportPage onBack={() => setRoute("about")} />;
  // Backup and Advanced are one page now; an old deep link to either lands on it.
  if (route === "system" || route === "advanced" || route === "backup") return <SystemPage onBack={home} onLearningLab={() => setRoute("learninglab")} onAbout={() => setRoute("about")} onDesignPicks={() => setRoute("designpicks")} onTrash={() => setRoute("trash")} />;
  if (route === "trash") return <TrashPage onBack={() => setRoute("system")} />;
  if (route === "designpicks") return <DesignPicksPage onBack={() => setRoute("system")} />;
  if (route === "learninglab") return <LearningLabPage onBack={() => setRoute("system")} />;

  return <SettingsPage onNavigate={(r) => setRoute(r)} onArrange={onArrange} onArrangeSidebar={onArrangeSidebar} onPermissions={onPermissions} />;
  })();

  return <div className={pushCls} key={route}>{screen}</div>;
}
