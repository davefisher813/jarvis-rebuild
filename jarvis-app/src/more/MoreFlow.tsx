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
import LearnedRulesPage from "../settings/LearnedRulesPage";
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
}: {
  onSignOut?: () => void;
  // Deep-link intent from elsewhere in the shell (e.g. Email's Open
  // Connections button). Consumed once.
  openRoute?: MoreRoute | null;
  onRouteConsumed?: () => void;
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
    appearance: 1, connections: 1, account: 1, aicontrol: 1, learned: 1, training: 1, system: 1,
    notifsettings: 2, about: 2, advanced: 1, backup: 1, booking: 2, emailsignatures: 2, feedbackstyle: 2, brainsettings: 2, learninglab: 2, designpicks: 2, setupsteps: 2, trash: 2, categories: 3, tour: 2,
    profile: 2, terms: 3, privacy: 3, support: 3, admin: 3,
  };
  const pushCls = usePushDepth(DEPTH[route] ?? 1);
  const home = () => setRoute("hub");

  const screen = (() => {
  if (route === "profile") return <ProfilePage onBack={() => setRoute("account")} />;
  if (route === "appearance") return <AppearancePage onBack={home} also={[{ label: "Feedback Style", icon: "check", onOpen: () => setRoute("feedbackstyle") }]} />;
  if (route === "feedbackstyle") return <FeedbackStylePage onBack={() => setRoute("appearance")} />;
  if (route === "training") return <TrainingPage onBack={home} />;
  if (route === "booking") return <BookingPage onBack={() => setRoute("connections")} />;
  if (route === "connections") return <ConnectionsPage onBack={home} also={[{ label: "Email Signatures", icon: "signature", onOpen: () => setRoute("emailsignatures") }, { label: "Booking", icon: "booking", onOpen: () => setRoute("booking") }]} />;
  if (route === "account") return <AccountPage onBack={home} onEditProfile={() => setRoute("profile")} onSignOut={onSignOut} also={[{ label: "Notifications", icon: "bell", onOpen: () => setRoute("notifsettings") }, { label: "Setup Questions", icon: "wrench", onOpen: () => setRoute("setupsteps") }, { label: "Tour of HAiGEN", icon: "flag", onOpen: () => setRoute("tour") }]} />;
  if (route === "setupsteps") return <SetupStepsPage onBack={() => setRoute("account")} onOpen={setRoute} />;
  if (route === "categories") return <CategoriesFlow back="Setup Questions" onBack={() => setRoute("setupsteps")} />;
  if (route === "tour") return <TourPage onBack={() => setRoute("account")} />;
  if (route === "notifsettings") return <NotificationsPage onBack={() => setRoute("account")} />;
  if (route === "aicontrol") return <AIControlPage onBack={home} />;
  if (route === "emailsignatures") return <EmailSignaturesPage onBack={() => setRoute("connections")} onOpenConnections={() => setRoute("connections")} />;
  if (route === "learned") return <LearnedRulesPage onBack={home} also={[{ label: "Brain", icon: "brain", onOpen: () => setRoute("brainsettings") }]} />;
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

  return <SettingsPage onNavigate={(r) => setRoute(r)} />;
  })();

  return <div className={pushCls} key={route}>{screen}</div>;
}
