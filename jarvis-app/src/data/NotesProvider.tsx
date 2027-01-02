import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { setDraftOwner } from "../shared/draftStore";
import { NotesService } from "../notes/NotesService";
import { TasksService } from "../tasks/TasksService";
import { ScheduleService } from "../schedule/ScheduleService";
import { CategoriesService } from "../categories/CategoriesService";
import { ProfileService } from "../profile/ProfileService";
import { PeopleService } from "../people/PeopleService";
import { BrainDocService } from "../brain/docs/BrainDocService";
import { AreaService } from "../life/AreaService";
import { GoalService } from "../life/GoalService";
import { ProjectsService } from "../projects/ProjectsService";
import { MoneyService } from "../money/MoneyService";
import { TrackerService } from "../money/TrackerService";
import { LedgerService } from "../money/ledger/LedgerService";
import { BackupService } from "../backup/BackupService";
import { deleteRecordFor } from "../backup/deleteRecord";
import { RoutineService } from "../routine/RoutineService";
import { GymService } from "../gym/GymService";
import { MetricsService } from "../gym/MetricsService";
import { HealthService } from "../health/HealthService";
import { LearnedRulesService } from "../rules/LearnedRulesService";
import { ChatService } from "../chat/ChatService";
import { DecisionService } from "../decisions/DecisionService";
import { BrainMemoryService } from "../ai/brainMemoryService";
import { StrandsService } from "../brain/strands/StrandsService";
import { SealService } from "../review/seal";
import { FilesService } from "../files/FilesService";
import { MemoryFileStore, SupabaseFileStore, type FileStore } from "../files/FileStore";
import { supabase } from "../auth/supabaseClient";
import { rememberedSession } from "../auth/keepSession";
import { makeStore, tellFresh } from "./store";
import type { Store } from "@core";
import { wireOfflineSync } from "./offlineSync";
import KeptVersions from "./KeptVersions";
import { wireResumeRefresh } from "./resumeRefresh";
import { useZoneWatch } from "../travel/useZoneWatch";
import { wireRealtime } from "./realtimeSync";
import { watchForgotten } from "./forgotten";
import type { RpcClient } from "../substrate/agentClient";
import { SettingsService } from "./SettingsService";
import { TRASH_TIDY_MS, withTrash, type TrashService } from "./trash";
import { emit } from "../events";

// One store per session, shared by Notes, Tasks, and Schedule, so cross-feature
// data lines up (a task from a note checklist shows in Tasks; everything feeds
// Today later). All services are wired to the event bus for capture.
const NotesContext = createContext<NotesService | null>(null);
const TasksContext = createContext<TasksService | null>(null);
const ScheduleContext = createContext<ScheduleService | null>(null);
const CategoriesContext = createContext<CategoriesService | null>(null);
const ProfileContext = createContext<ProfileService | null>(null);
const PeopleContext = createContext<PeopleService | null>(null);
const BrainDocContext = createContext<BrainDocService | null>(null);
const AreaContext = createContext<AreaService | null>(null);
const GoalContext = createContext<GoalService | null>(null);
const ProjectContext = createContext<ProjectsService | null>(null);
const MoneyContext = createContext<MoneyService | null>(null);
// The Money page's Tracker screen (PASSOFF 2026-09-19): its own service
// because its records are its own entity types, and its own context because
// every other service in this file has one.
const TrackerContext = createContext<TrackerService | null>(null);
// The Money ledger (spec 2026-10-02): bills and receipts, the reconciliation
// between them and the Tracker's transactions. Its own service because its
// records are their own entity types.
const LedgerContext = createContext<LedgerService | null>(null);
const GymContext = createContext<GymService | null>(null);
const MetricsContext = createContext<MetricsService | null>(null);
// S5-Q29 (2026-09-04): the Health module's service, real and fully tested
// since Track 3's own build, had no seat in this provider at all -- the
// first thing "wiring it in" needs. See src/brain/CategoryDetail.tsx for
// the first real consumer (the health area page's grafted loggers).
const HealthContext = createContext<HealthService | null>(null);
const RulesContext = createContext<LearnedRulesService | null>(null);
const BackupContext = createContext<BackupService | null>(null);
const RoutineContext = createContext<RoutineService | null>(null);
const ChatContext = createContext<ChatService | null>(null);
const DecisionContext = createContext<DecisionService | null>(null);
// Brain Manual v1 (2026-09-27): the filing intake's write path. Its own
// context because every other service in this file has one.
const BrainMemoryContext = createContext<BrainMemoryService | null>(null);
const StrandsContext = createContext<StrandsService | null>(null);
const SealContext = createContext<SealService | null>(null);
const FilesContext = createContext<FilesService | null>(null);
const FileStoreContext = createContext<FileStore | null>(null);
// The Supabase access token, for callers that hit privileged endpoints (e.g.
// the admin check). Undefined when signed out or in the local harness.
const TokenContext = createContext<string | undefined>(undefined);
// The signed-in user's id, for the one job that needs it outside a service:
// scoping a device-local cache to its owner so a second sign-in on the same
// phone can never read the first person's mail. Null outside a provider.
const UserIdContext = createContext<string | null>(null);

// UP-PLAT-05 (2026-09-06): the Store itself, for the one thing no service can
// answer: whether this phone is caught up. Every service wraps the Store and
// exposes queueLen(), but the sync LINE is about the account, not about tasks
// or notes, so it reads the one Store all of them share.
const StoreContext = createContext<Store | null>(null);

// UP-PLAT-10 (2026-09-06): the scalar_setting reader and writer. Not one of
// the services above because it is not built on the Store: a scalar is not an
// item. Null in a harness with no provider, same shape as every other
// optional service here.
const SettingsContext = createContext<SettingsService | null>(null);
const TrashContext = createContext<TrashService | null>(null);

// The signed-in session's token now, for a request the server turned away as expired. Never another account's.
async function freshToken(userId: string, dead: string): Promise<string | null> {
  if (!supabase) return null;
  let s = (await supabase.auth.getSession()).data.session;
  // Not expired by this phone's clock, yet refused: ask for a new one outright.
  if (s?.access_token === dead) s = (await supabase.auth.refreshSession()).data.session;
  // Not renewed yet is not signed out: it reaches the store as the connection failing, so what he saved is held and sent again.
  if (!s && rememberedSession(supabase)) throw new TypeError("The sign-in could not be renewed yet");
  return s?.user.id === userId ? s.access_token : null;
}

export function NotesProvider({
  userId,
  accessToken,
  store: givenStore,
  children,
}: {
  userId: string;
  accessToken?: string;
  // Phase 0 D4 (2026-10-10): a test seam. The trust checkpoint's doors read
  // useStore()?.pending(), and proving the offline path needs a Store built
  // on an adapter the test controls. Production never passes this;
  // makeStore(accessToken, userId) below stays the one builder.
  store?: Store;
  children: ReactNode;
}) {
  // What is typed and not yet saved is kept under this account's name (shared/draftStore.ts). Named in the render itself, because a
  // sheet reads its draft in its own first render; the effect names it again after a change of account and clears it on the way out.
  setDraftOwner(userId);
  useEffect(() => { setDraftOwner(userId); return () => setDraftOwner(null); }, [userId]);
  const { store, trash, notes, tasks, schedule, categories, profile, people, brainDocs, areas, goals, projects, money, tracker, ledger, backup, routine, gym, metrics, health, rules, chat, decisions, brainMemory, strands, seal, files, fileStore } = useMemo(() => {
    const store = givenStore ?? makeStore(accessToken, userId, accessToken ? () => freshToken(userId, accessToken) : undefined);
    // The bytes: Supabase Storage when signed in, the demo's shelf otherwise.
    const fileStore = supabase && accessToken ? new SupabaseFileStore(supabase, userId) : new MemoryFileStore(userId);
    // Before any service holds the store: what they delete leaves a copy (M050). What a message carried is removed from his storage once
    // the message is gone from the Trash for good, and never while he can still take it back.
    const trash = withTrash(store, accessToken ? supabase : null, userId);
    trash.dropsFiles((id) => fileStore.clear(id));
    // A restore that puts a link back on another record (M050) says which, so a page showing that record draws it again.
    trash.tells((entityType, entityId) => emit({ type: "entity.updated", entityType, entityId }));
    return {
      store,
      trash,
      files: new FilesService(store, userId, (e) => emit(e)),
      fileStore,
      rules: new LearnedRulesService(store, userId),
      notes: new NotesService(store, userId, (e) => emit(e)),
      tasks: new TasksService(store, userId, (e) => emit(e)),
      schedule: new ScheduleService(store, userId, (e) => emit(e)),
      categories: new CategoriesService(store, userId, (e) => emit(e)),
      profile: new ProfileService(store, userId),
      people: new PeopleService(store, userId, (e) => emit(e)),
      brainDocs: new BrainDocService(store, userId),
      areas: new AreaService(store, userId, (e) => emit(e)),
      goals: new GoalService(store, userId, (e) => emit(e)),
      projects: new ProjectsService(store, userId, (e) => emit(e)),
      money: new MoneyService(store, userId, (e) => emit(e)),
      tracker: new TrackerService(store, userId, (e) => emit(e)),
      ledger: new LedgerService(store, userId, (e) => emit(e)),
      backup: new BackupService(store, userId, async () => new Set((await withTrash(store, accessToken ? supabase : null, userId).list()).map((e) => e.id)),
        accessToken && supabase ? deleteRecordFor(supabase, userId) : undefined),
      routine: new RoutineService(store, userId),
      gym: new GymService(store, userId, (e) => emit(e)),
      metrics: new MetricsService(store, userId, (e) => emit(e)),
      health: new HealthService(store, userId, (e) => emit(e)),
      chat: new ChatService(store, userId, undefined, (id) => fileStore.removeAll(id)),
      decisions: new DecisionService(store, userId, (e) => emit(e)),
      brainMemory: new BrainMemoryService(store, userId, (e) => emit(e)),
      strands: new StrandsService(store, userId, (e) => emit(e)),
      seal: new SealService(store, userId, (e) => emit(e)),
    };
  }, [userId, accessToken, givenStore]);
  // Rebuilt with the session, like everything above it: a different signed-in
  // user must never read the last one's settings.
  const settings = useMemo(() => new SettingsService(supabase, userId), [userId]);
  // S3-Q14: real connectivity, not a pass-through only a test ever calls.
  // Tied to `store` itself (not [] ) so a token refresh or a different
  // signed-in user, each of which builds a fresh Store above, re-wires
  // against the new one instead of leaking a listener onto an abandoned one.
  // HMN-F-08 (2026-09-05): the health queue drains on the same signal, and
  // once at mount, instead of only on the next health tap. A flush that
  // fails leaves its entries queued for the next one; nothing to surface.
  useEffect(() => wireOfflineSync(store, () => { health.flush().catch(() => { /* still queued for the next online event */ }); }), [store, health]);
  // UP-PLAT-06 (2026-09-06): two devices agree without a relaunch. Resume
  // clears the Store's list cache and tells every subscribed surface to
  // re-list when the app comes back to the foreground; the Realtime channel
  // does the same for one row at a time while the app is open. Both are tied
  // to `store` for the same reason wireOfflineSync is: a token refresh builds
  // a new Store, and a listener left on the old one is a leak.
  useEffect(() => wireResumeRefresh(store), [store]);
  // A message in the Trash ages out whether or not he deletes anything else: once a visit, well after the first screen, what is past its
  // thirty days is cleared and its files with it. It waits on nothing and nothing waits on it.
  useEffect(() => { const t = setTimeout(() => { void trash.tidy(); }, TRASH_TIDY_MS); return () => clearTimeout(t); }, [trash]);
  // Where the phone is, noted on every open and every return to the front (the travel pass; travel/useZoneWatch.ts).
  useZoneWatch(userId, !!accessToken);
  // The store of the moment, not the one the channel was opened with: a token refresh builds a new one and the channel stays.
  const storeNow = useRef(store);
  storeNow.current = store;
  useEffect(() => wireRealtime(supabase, userId, tellFresh(() => storeNow.current)), [userId]);
  // What he forgot on another phone is dropped from this one's own copy when the app opens or comes back (his pick M5; data/forgotten.ts, 0115).
  useEffect(() => watchForgotten(supabase as unknown as RpcClient | null, userId, tellFresh(() => storeNow.current)), [userId]);
  return (
    <UserIdContext.Provider value={userId}>
    <TokenContext.Provider value={accessToken}>
    <StoreContext.Provider value={store}>
    <SettingsContext.Provider value={settings}>
    <TrashContext.Provider value={trash}>
    <NotesContext.Provider value={notes}>
      <TasksContext.Provider value={tasks}>
        <ScheduleContext.Provider value={schedule}>
          <CategoriesContext.Provider value={categories}>
            <ProfileContext.Provider value={profile}>
              <PeopleContext.Provider value={people}>
                <BrainDocContext.Provider value={brainDocs}>
                  <AreaContext.Provider value={areas}>
                    <GoalContext.Provider value={goals}>
                      <ProjectContext.Provider value={projects}>
                      <MoneyContext.Provider value={money}>
                      <TrackerContext.Provider value={tracker}>
                      <LedgerContext.Provider value={ledger}>
                      <BackupContext.Provider value={backup}>
                      <RoutineContext.Provider value={routine}>
                      <GymContext.Provider value={gym}>
                      <MetricsContext.Provider value={metrics}>
                      <HealthContext.Provider value={health}>
                      <RulesContext.Provider value={rules}>
                      <ChatContext.Provider value={chat}>
                      <DecisionContext.Provider value={decisions}>
                      <BrainMemoryContext.Provider value={brainMemory}>
                      <StrandsContext.Provider value={strands}><SealContext.Provider value={seal}>
                      <FilesContext.Provider value={files}><FileStoreContext.Provider value={fileStore}>{children}</FileStoreContext.Provider></FilesContext.Provider>
                      <KeptVersions store={store} userId={userId} />
                      </SealContext.Provider></StrandsContext.Provider>
                      </BrainMemoryContext.Provider>
                      </DecisionContext.Provider>
                      </ChatContext.Provider>
                      </RulesContext.Provider>
                      </HealthContext.Provider>
                      </MetricsContext.Provider>
                      </GymContext.Provider>
                      </RoutineContext.Provider>
                      </BackupContext.Provider>
                      </LedgerContext.Provider>
                      </TrackerContext.Provider>
                      </MoneyContext.Provider>
                    </ProjectContext.Provider>
                    </GoalContext.Provider>
                  </AreaContext.Provider>
                </BrainDocContext.Provider>
              </PeopleContext.Provider>
            </ProfileContext.Provider>
          </CategoriesContext.Provider>
        </ScheduleContext.Provider>
      </TasksContext.Provider>
    </NotesContext.Provider>
    </TrashContext.Provider>
    </SettingsContext.Provider>
    </StoreContext.Provider>
    </TokenContext.Provider>
    </UserIdContext.Provider>
  );
}

// Optional, for tabs that render without the provider above them (the same
// shape every other optional service here uses).
export function useOptionalNotes(): NotesService | null { return useContext(NotesContext) ?? null; }

export function useNotes(): NotesService {
  const s = useContext(NotesContext);
  if (!s) throw new Error("useNotes must be used inside NotesProvider");
  return s;
}

export function useTasks(): TasksService {
  const s = useContext(TasksContext);
  if (!s) throw new Error("useTasks must be used inside NotesProvider");
  return s;
}

// For features where tasks are an ENHANCEMENT, not a requirement (the email
// safety net, for one): outside NotesProvider this returns null instead of
// throwing, so the bench and component tests need no data stack.
export function useOptionalTasks(): TasksService | null {
  return useContext(TasksContext) ?? null;
}

// Same principle as useOptionalTasks: the email tab offers hand-off only when
// there is a people list to offer from, and renders fine when there is not.
export function useOptionalPeople(): PeopleService | null {
  return useContext(PeopleContext) ?? null;
}

// The rest of the optional accessors, added so useOptionalAIContext can
// assemble the user's context WITHOUT turning a soft dependency into a hard
// one (Brain Personalization Phase 3). MessagesFlow is the reason: it is
// built to render outside this provider, and personalizing its drafts must
// not quietly cost it that. Every one of these returns null instead of
// throwing, which is the only difference from the required versions above.
export function useOptionalProfile(): ProfileService | null { return useContext(ProfileContext) ?? null; }
export function useOptionalBrainDocs(): BrainDocService | null { return useContext(BrainDocContext) ?? null; }
export function useOptionalSchedule(): ScheduleService | null { return useContext(ScheduleContext) ?? null; }
export function useOptionalCategories(): CategoriesService | null { return useContext(CategoriesContext) ?? null; }
export function useOptionalRoutine(): RoutineService | null { return useContext(RoutineContext) ?? null; }
export function useOptionalGoals(): GoalService | null { return useContext(GoalContext) ?? null; }
export function useOptionalProjects(): ProjectsService | null { return useContext(ProjectContext) ?? null; }
export function useOptionalMoney(): MoneyService | null { return useContext(MoneyContext) ?? null; }
export function useLedger(): LedgerService {
  const s = useContext(LedgerContext);
  if (!s) throw new Error("useLedger must be used inside NotesProvider");
  return s;
}
export function useOptionalLedger(): LedgerService | null { return useContext(LedgerContext) ?? null; }
export function useOptionalTracker(): TrackerService | null { return useContext(TrackerContext) ?? null; }
export function useTracker(): TrackerService {
  const s = useContext(TrackerContext);
  if (!s) throw new Error("useTracker must be used inside NotesProvider");
  return s;
}

export function useSchedule(): ScheduleService {
  const s = useContext(ScheduleContext);
  if (!s) throw new Error("useSchedule must be used inside NotesProvider");
  return s;
}

export function useCategories(): CategoriesService {
  const s = useContext(CategoriesContext);
  if (!s) throw new Error("useCategories must be used inside NotesProvider");
  return s;
}

export function useProfile(): ProfileService {
  const s = useContext(ProfileContext);
  if (!s) throw new Error("useProfile must be used inside NotesProvider");
  return s;
}

export function usePeople(): PeopleService {
  const s = useContext(PeopleContext);
  if (!s) throw new Error("usePeople must be used inside NotesProvider");
  return s;
}

export function useBrainDocs(): BrainDocService {
  const s = useContext(BrainDocContext);
  if (!s) throw new Error("useBrainDocs must be used inside NotesProvider");
  return s;
}

export function useAreas(): AreaService {
  const s = useContext(AreaContext);
  if (!s) throw new Error("useAreas must be used inside NotesProvider");
  return s;
}

export function useGoals(): GoalService {
  const s = useContext(GoalContext);
  if (!s) throw new Error("useGoals must be used inside NotesProvider");
  return s;
}

export function useProjects(): ProjectsService {
  const s = useContext(ProjectContext);
  if (!s) throw new Error("useProjects must be used inside NotesProvider");
  return s;
}

export function useMoney(): MoneyService {
  const s = useContext(MoneyContext);
  if (!s) throw new Error("useMoney must be used inside NotesProvider");
  return s;
}

export function useRules(): LearnedRulesService {
  const s = useContext(RulesContext);
  if (!s) throw new Error("useRules must be used inside NotesProvider");
  return s;
}

// Rules are an enhancement at decision points; outside NotesProvider they
// simply do not exist (same principle as useOptionalTasks).
// PLUMB-F-19 (2026-09-05): the required useSeal and useFiles went. Every
// reader of both is optional by design (a month seal and a file store are
// enhancements, not preconditions), so the throwing variants had no caller
// and the optional ones below carry all six.
export function useOptionalSeal(): SealService | null { return useContext(SealContext) ?? null; }
export function useOptionalFiles(): FilesService | null { return useContext(FilesContext) ?? null; }
export function useFileStore(): FileStore | null { return useContext(FileStoreContext) ?? null; }
export function useOptionalRules(): LearnedRulesService | null {
  return useContext(RulesContext) ?? null;
}

export function useGym(): GymService {
  const s = useContext(GymContext);
  if (!s) throw new Error("useGym must be used inside NotesProvider");
  return s;
}
/** D4-C: the schedule reads the gym (pinned day, estimate, last trained)
 *  without demanding it exists -- same shape as every other optional hook. */
export function useOptionalGym(): GymService | null { return useContext(GymContext) ?? null; }

export function useMetrics(): MetricsService {
  const s = useContext(MetricsContext);
  if (!s) throw new Error("useMetrics must be used inside NotesProvider");
  return s;
}
/** D10-B: the Health page reads metrics without demanding they exist, same
 *  shape as useOptionalGym. */
export function useOptionalMetrics(): MetricsService | null { return useContext(MetricsContext) ?? null; }

// S5-Q29 (2026-09-04): the Track 3 health track's own service, real and
// tested since it was built, registered here for the first time so anything
// under NotesProvider can finally reach it. Required, same shape as
// useGym/useMetrics: every render of the health area page already sits
// inside a full NotesProvider (same tree gym/metrics already assume).
export function useHealth(): HealthService {
  const s = useContext(HealthContext);
  if (!s) throw new Error("useHealth must be used inside NotesProvider");
  return s;
}
// PLUMB-F-19 (2026-09-05): useOptionalHealth went with them. The health
// track is reached through the required useHealth above, from inside a full
// NotesProvider, which is the tree S5-Q29 registered it for.

export function useRoutine(): RoutineService {
  const s = useContext(RoutineContext);
  if (!s) throw new Error("useRoutine must be used inside NotesProvider");
  return s;
}

export function useBackup(): BackupService {
  const s = useContext(BackupContext);
  if (!s) throw new Error("useBackup must be used inside NotesProvider");
  return s;
}

/** Outside the provider (a component test, the bench): a message is read, and its menu offers nothing that writes. */
export function useOptionalChat(): ChatService | null { return useContext(ChatContext) ?? null; }

export function useChat(): ChatService {
  const s = useContext(ChatContext);
  if (!s) throw new Error("useChat must be used inside NotesProvider");
  return s;
}

export function useDecisions(): DecisionService {
  const s = useContext(DecisionContext);
  if (!s) throw new Error("useDecisions must be used inside NotesProvider");
  return s;
}

// The payoff banner on project pages is an enhancement, never a requirement:
// outside NotesProvider it simply does not exist (same principle as
// useOptionalTasks).
export function useOptionalDecisions(): DecisionService | null {
  return useContext(DecisionContext) ?? null;
}

// Brain Manual v1 filing buttons (note "File as…", "Save My Voice",
// "Log the Decision", "Who Is This?", the + menu). Optional, like the
// other enhancement surfaces: without a provider the buttons that need it
// simply do not render.
export function useOptionalBrainMemory(): BrainMemoryService | null {
  return useContext(BrainMemoryContext) ?? null;
}

// The Brain tab pages (What JARVIS Knows, Decisions, the simple lists) are
// not an enhancement: they read and write the brain directly, so they
// require the provider the way notes and people do.
export function useBrainMemory(): BrainMemoryService {
  const s = useContext(BrainMemoryContext);
  if (!s) throw new Error("useBrainMemory must be used inside NotesProvider");
  return s;
}

export function useStrands(): StrandsService {
  const s = useContext(StrandsContext);
  if (!s) throw new Error("useStrands must be used inside NotesProvider");
  return s;
}

// Strands are an enhancement everywhere they appear (context lines, plan
// attribution); outside NotesProvider they simply do not exist.
export function useOptionalStrands(): StrandsService | null {
  return useContext(StrandsContext) ?? null;
}

export function useAccessToken(): string | undefined {
  return useContext(TokenContext);
}

export function useUserId(): string | null {
  return useContext(UserIdContext);
}

// Null outside a provider (the settings screens all live inside one; a test
// harness may not), so a caller renders the honest nothing rather than
// throwing.
export function useStore(): Store | null {
  return useContext(StoreContext);
}

export function useTrash(): TrashService {
  const s = useContext(TrashContext);
  if (!s) throw new Error("useTrash must be used inside NotesProvider");
  return s;
}

/** Outside the provider (a component test, the bench): no trash, so the caller offers no delete. */
export function useOptionalTrash(): TrashService | null { return useContext(TrashContext) ?? null; }

export function useSettings(): SettingsService | null {
  return useContext(SettingsContext);
}
