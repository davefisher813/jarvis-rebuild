// THE EXCEPTIONS REGISTRY (HAiGEN-DESIGN-SYSTEM.md, section 9, step 3; Dave signed D3 A, D4 A and D5 B in the app, 22 December 2026).
// Every screen or part that does not wear a signed pick is named here with its reason, and the gate (tools/catalog-gate.mjs, run by every
// build and by laws/signedLook.test.ts) refuses any other. This file holds plain data and imports nothing, because the gate reads it. SETTLED is Dave's own earlier word, kept exactly as it is. NOT_MOVED is plain debt: nobody ruled it, it waits, and Design
// Picks shows it to him under Pages Moved Over.

export interface Settled { part: string; pick: "d3" | "d4" | "d5"; rests: string }
export const SETTLED: Settled[] = [
  { part: "The TV guide and the day card it stands in", pick: "d5", rests: "Frozen, Dave, 27 September 2026" },
  { part: "A notes section by area is headed by the area's capsule", pick: "d4", rests: "Dave, 31 October 2026, Punch 12" },
  { part: "A task row leads with its check, then its icon", pick: "d5", rests: "Dave, 5 October 2026, row actions" },
  { part: "An email row leads with the sender's circle, a contact with their portrait", pick: "d5", rests: "Dave, 3 November 2026" },
  { part: "A Money Tracker category leads with its dot", pick: "d5", rests: "Dave, 31 October 2026, Punch 11" },
  { part: "The conversation and the day it opens on", pick: "d3", rests: "Dave, 20 December 2026, F1 A and F2 A" },
];

export interface NotMoved { name: string; short: string; why: string; files: string[] }
export const NOT_MOVED: NotMoved[] = [
  { name: "Full Day", short: "The TV Guide Stays as It Is", why: "Dave's exception, by this name (Alfred, 22 December 2026): the TV guide and its card are frozen, so the page is not held to the picks, though its head and lists wear them.",
    files: ["today/TodayPage.tsx"] },
  { name: "Writing Screens", short: "Your Words Come First", why: "A note, a page or a message being written: its own title or first field is the head, and the keyboard is up.",
    files: ["notes/screens/NoteEditor.tsx", "notes/pages/PageScreen.tsx", "messages/MessagesFlow.tsx", "messages/DemoMail.tsx"] },
  { name: "Screens in Use", short: "Timers and Live Workouts", why: "A workout, a focus timer or a sweep while it runs: the clock and the current thing are the head.",
    files: ["gym/SessionScreen.tsx", "gym/EmptyWorkoutScreen.tsx", "tasks/screens/StartScreen.tsx", "messages/DeckFlow.tsx"] },
  // The booking and cancel pages a visitor sees, and the admin page, left this list on 29 December 2026: they wear the picks now.
  { name: "Loading and Error Screens", short: "Not Everyday Pages", why: "Loading, crash and celebration screens.",
    files: ["shared/Payoff.tsx", "shared/SkeletonScreen.tsx", "monitoring/ErrorBoundary.tsx"] },
];
/** Frames that only hold a page, which brings its own head. */
export const FRAMES = ["more/MoreFlow.tsx", "settings/kit.tsx", "health/HealthFlow.tsx"];

/** Small capitals that name no section of a page: a label inside a card or a form, or the line over a big name. Every other section is
 *  named in large plain words (D4 A). File by file, by the words as the code holds them, so a new one is refused. */
export const IN_CARD: Record<string, string[]> = {
  "bigger/GoalDetailPage.tsx": ["{HEALTH_LABEL[health]}"],
  "brain/manual/TriageScreen.tsx": ["Possible Duplicate"],
  "email/ComposeScreen.tsx": ["{ATTACHMENTS_LABEL}","{CONFLICT_TITLE}"],
  "email/SendReviewScreen.tsx": ["{SIG_PICTURE_ROW}","{ATTACHMENTS_LABEL}"],
  "gym/GymFlow.tsx": ["{title}{(minutes ?? 0) > 0 ? ` · ${spanLabel(minutes ?? 0)}` : \"\"}"],
  "gym/LiftDetailScreen.tsx": ["Best","Estimated Max","What Changed"],
  "gym/SessionScreen.tsx": ["Warm-Up{programDay?.warmUpMin ? ` · ${spanLabel(programDay.warmUpMin)}","Cool-Down{programDay?.coolDownMin ? ` · ${spanLabel(programDay.coolDow"],
  "gym/SetStrip.tsx": ["{entryNoun(kind)}","Editing {title}"],
  "messages/DeckFlow.tsx": ["{\"Parked \\u00b7 \" + (parked.idx + 1) + \" of \" + parked.hand.length}","Session Over","{kicker}"],
  "messages/MeetingFinishCard.tsx": ["{offers.length > 1 ? \"Appointments\" : \"Appointment\"}"],
  "messages/MessagesFlow.tsx": ["HAiGEN Summary","Hand This To","Give Me"],
  "messages/ThreadStateCard.tsx": ["Where This Stands"],
  "review/InsightsFlow.tsx": ["Where the Hours Went"],
  "review/ReportPage.tsx": ["{stillOpen ? \"Your Month So Far\" : \"Your Month\"}","Your Hours","Where the Hours Went","On the Calendar","Where It Went","One Change"],
  "shared/Payoff.tsx": ["{kind === \"goal\" ? \"Goal Achieved\" : \"Project Done\"}"],
  "tasks/screens/StartCard.tsx": ["A Place to Begin"],
  "upnext/FocusScreen.tsx": ["HAiGEN"],
};

/** Lines that are no thing of his, so there is no kind to draw an icon for (D5 B). Every line that IS one of his things carries its icon.
 *  Named one by one, by the words as the code holds them: a new line without an icon is refused until it gets one or is named here. */
export const NOT_A_THING_WHY = {
  action: "A button, a door or a choice to pick: it does something, it is not something he keeps",
  fact: "A label and its value, or one fact about the thing already named at the top of that page or card",
  message: "An empty list, a loading line, an error or a plain sentence",
  settled: "Dave's own earlier word: the day card as it is, a Money Tracker category led by its dot",
  part: "The shared shape itself, or a settings line it draws",
} as const;
export const NOT_A_THING: Record<string, Partial<Record<keyof typeof NOT_A_THING_WHY, string[]>>> = {
  "today/MailNotices.tsx": { action: ["<EvidenceChip className=\"chip\" label=\"Why\" evidence={n.evidence} onOpe","<button className=\"chip chip-act\" onClick={(e) => { e.stopPropagation(","{chips.map((c) => ( <button key={c} className=\"chip chip-act\" onClick=","<Dictate target={draftRef} onText={(words, final) => setDrafts((d) => "] },
  "messages/WindowsSheet.tsx": { action: ["{DAY_SHORT.map((l, d) => ( <button key={d} type=\"button\" className={\"c"] },
  "bigger/GoalRowRuled.tsx": { part: ["{inner}","{inner}"] },
  "core/CorePage.tsx": { part: ["{body}","{body}"] },
  "messages/LetGoSwipe.tsx": { part: ["{children}"] },
  "messages/MailSwipe.tsx": { part: ["{typeof children === \"function\" ? children(rowMenu.open) : children}"] },
  "money/MoneyRow.tsx": { part: ["{children}{id && <PendingMark id={id} what={name} />}{menu.length > 0 "] },
  "shared/RuledSwipe.tsx": { part: ["{children}"] },
  // The swipe's own shell around a Trash line (28 December 2026). The line inside it is the kit's Row, which carries the kind's icon and is read by its own rule.
  "settings/TrashPage.tsx": { part: ["<Row icon={kindOf(e).icon} label={lineCase(nameOf(e))} meta={kindOf(e)"] },
  "today/RemindersStrip.tsx": { part: ["{children}"] },
  "notes/screens/NotesList.tsx": { message: ["No notes match &ldquo;{q.trim()}&rdquo;"] },
  "schedule/screens/SkippedBlocks.tsx": { settled: ["{titleCase(b.label)}<span className=\"sched-sep\">&middot;</span><span c"] },
  "brain/CategoryDetail.tsx": { action: ["Paused for Now"] },
  "brain/HealthBody.tsx": { message: ["Nothing to Read Yet","No Patterns Yet"] },
  "capture/SaySheet.tsx": { action: ["{ex}"] },
  "connect/ConnectAssistant.tsx": { message: ["Loading","{problem}"] },
  "decisions/DecisionsFlow.tsx": { action: ["<RuleAdder onAdd={(v) => void patch(record.id, { ruledOut: [...(d.rule","Shows on Today","In Force From"], fact: ["<div className=\"row-stack\"><div className=\"facts\"><span className=\"fac","<div className=\"row-stack\"><div className=\"facts\"><span className=\"fac"] },
  "email/AccountStatusSheet.tsx": { fact: ["{label}"] },
  "email/ComposeScreen.tsx": { action: ["{CC_BCC}","{ATTACH}"] },
  "email/DraftsScreen.tsx": { message: ["{lineFor(error)}"], action: ["{RETRY}"] },
  "email/MessageScreen.tsx": { message: ["{lineFor(error)}"], action: ["{EMAIL_TITLE}"] },
  "email/PausedScreen.tsx": { message: ["{lineFor(failure)}"], action: ["{RETRY}"] },
  "email/SectionWhySheet.tsx": { fact: ["{label}"] },
  "email/WhySectionSheet.tsx": { fact: ["{label}"] },
  "gym/BatchSheet.tsx": { message: ["Nothing to write","{MODE_NOTE[mode]}"] },
  "gym/ClassifySheet.tsx": { fact: ["{label}","{c.primary.length > 0 && <span className=\"fact\">{`Primary ${c.primary.","What the Number Means"], message: ["{scope === \"all\" ? ( <span className=\"fact\">Every Workout, Past and Fu","Workouts Already Logged Keep the Numbers and Units They Were Recorded "] },
  "gym/DurationCard.tsx": { fact: ["Active","Elapsed","Parked","Sets Logged","Corrected"], message: ["The Recorded End Runs Far Past the Last Logged Set, so This Workout Ma"] },
  "gym/ExerciseSheet.tsx": { action: ["Customize Individual Sets"], part: ["<SetStrip kind={kind} unit={unit} timeUnit={timeUnit} style={loadStyle"] },
  "gym/GymFlow.tsx": { fact: ["<div className=\"row-grow\"> <div className={\"eyebrow\" + (tone === \"cool"], action: ["How Hard It Was","Where It Hurts"], part: ["<DayRow day={d} facts={[...(d.pinDays?.length ? [pinLabel(d.pinDays)] ","<DayRow day={d} done={done} on={now || next} {...(now ? { state: \"Live"] },
  "gym/LibraryPage.tsx": { action: ["Muscle","Equipment","Movement","{`${picked.length} Selected`}"], message: ["Nothing matches what you are filtering by"] },
  "gym/LiftDetailScreen.tsx": { fact: ["<div className=\"row-grow\"><div className=\"eyebrow\">What Changed</div><","{r.label}","Correlation, not cause","<div className=\"row-grow\"><InsightEvidence evidence={plateau.evidence}","{f.label}","Equipment Identity","Execution","{lineCase(fact)}"] },
  "gym/LoadSheet.tsx": { action: ["{EQUIPMENT_LABEL[e]}"] },
  "gym/MetricsCard.tsx": { action: ["{pulse === \"partial\" ? \"Turn On the Rest\" : \"Turn On All Four\"}"] },
  "gym/SetStrip.tsx": { action: ["Mark Done","{entry.done ? \"Done\" : \"Mark Done\"}"], fact: ["<div className=\"row-grow\"> <div className=\"se-plates\"> {plates.per.map","<div className=\"row-grow\"> <div className=\"facts\"> <span className=\"fa","{f.label}"] },
  "health/screens/LockerScreen.tsx": { message: ["Nothing on File Yet"] },
  "health/screens/PointAtItScreen.tsx": { action: ["{r.label}","Hand It to Someone"] },
  "health/screens/SayItToSomeoneScreen.tsx": { action: ["Choose Someone"] },
  "health/screens/ShareLineScreen.tsx": { action: ["{HEALTH_CATEGORY_LABEL[c]}","{KID_ROOM_LABEL[c]}"] },
  "health/screens/WhatTheySeeScreen.tsx": { message: ["Nothing Logged Yet","Nothing Logged Yet","Nothing Logged Yet","Nothing Logged Yet","Nothing Logged Yet"] },
  "hub/ActivityTab.tsx": { message: ["{overTryAgain(error)}"] },
  "hub/AgentDetail.tsx": { fact: ["{STATUS_WORD[c.status] ?? c.status}","{lastAt ? CHECKIN_WORDS.last : CHECKIN_WORDS.never}"], action: ["{MODE_LABEL[m]}"], message: ["{WAITING_WORDS.none}","{NOTHING_SHARED}"] },
  "hub/ContextPreview.tsx": { fact: ["{recordsLine(preview.record_count)}","Fields","Left Out","Expires"], message: ["{overTryAgain(error)}"] },
  "hub/DecisionDetail.tsx": { message: ["{overTryAgain(error)}","Nothing Yet"], fact: ["{titleCase(c.key.replace(/_/g, \" \"))}","{typeof h.data.source === \"object\" && h.data.source && (h.data.source "] },
  "hub/DecisionSheet.tsx": { fact: ["{sourceLine}","{first.statement}"], action: ["Replace {titleCase(first.title)}With This"] },
  "hub/HubFlow.tsx": { message: ["{overTryAgain(COMMAND_LINES[error.code])}","{REFRESH_FAILED}"] },
  "hub/QuestionSheet.tsx": { action: ["<div className=\"row-grow\"> <div className=\"conn-name work-q\">{titleCas"] },
  "hub/ReceiptDetail.tsx": { message: ["{overTryAgain(error)}","{ack ? \"Accepted by Gmail\" : \"No Acknowledgement\"}","{ITEM_REMOVED}"] },
  "hub/RequestSheet.tsx": { fact: ["<div className=\"row-grow\"><div className=\"conn-name work-q\">{titleCase"] },
  "hub/StageSheet.tsx": { fact: ["<div className=\"row-grow\" data-stage={s.stage}> <div className=\"conn-n"] },
  "hub/sheets.tsx": { action: ["{KIND_LABEL[k.key]}"], fact: ["{agentKey}"] },
  "insights/AllDataPage.tsx": { action: ["{filter.category === \"all\" ? \"All Entries\" : CATEGORY_LABEL[filter.cat"] },
  "messages/LaterSheet.tsx": { action: ["Tonight","Tomorrow","Pick a Day"] },
  "messages/MailMoreSheet.tsx": { action: ["{a.label}"] },
  "messages/MessagesFlow.tsx": { message: ["{putBackLine(closedBatch)}","Nobody Is a VIP Yet, Mark Someone from Their Thread","Chase If No Reply","No emails in People yet","{saidEmpty(\"\")}","{amnestyLine(set)}"], action: ["<Dictate target={dictateTarget} onText={speakInto} />","<button className=\"pill-act\" onClick={onEdit}>Edit</button><button cla","<button className=\"btn-sm\" onClick={onNow}>Send Now</button>","{slot.label}"] },
  "messages/ThreadStateCard.tsx": { action: ["{open ? \"Hide the Detail\" : \"What Was Said\"}"] },
  "messages/coverage/ReplyCoverage.tsx": { fact: ["{summary.label}"], message: ["<Facts facts={[{ text: NOTHING_TO_ANSWER }]} />","<Facts facts={[{ text: summary.label }, summary.incomplete && { text: "] },
  "money/MoneyFlow.tsx": { message: ["No Accounts Yet"], fact: ["{formatMoney(paidMonth.total)}"] },
  "money/screens/TrackerScreen.tsx": { message: ["Nothing Matches"], settled: ["{inner}","{inner}"], action: ["Remove Category"] },
  "notes/NotesFlow.tsx": { action: ["{a.name}"] },
  "notes/pages/PageSheets.tsx": { action: ["{`Keep ${labelOf(page, k)} as It Is`}","{\"Add \" + x.label}","{f.label}","{f.label}","{x.label}"] },
  "notes/pages/TemplateViews.tsx": { fact: ["{f.label}","{`Level ${b.level}`}"], action: ["{<U>{label(s)}</U>}"] },
  "notes/screens/NoteEditor.tsx": { fact: ["{a.name}"], message: ["No Headings Yet"], action: ["{h.text || \"Untitled Heading\"}"] },
  "onboarding/OnboardingFlow.tsx": { action: ["{o.label}"], message: ["Reading the last 30 days…","{FOUND_UNKNOWN}","{FOUND_CLEAN}"], fact: ["Connected","Morning Brief","Your areas"] },
  "people/CallPrepSheet.tsx": { fact: ["{reason}","{relationship}","{writeStyle}","{notes}"] },
  "people/PeopleFlow.tsx": { action: ["{h || \"Column \" + (i + 1)}"] },
  "people/screens/PersonDetail.tsx": { fact: ["{label}","Last Talked"], action: ["","Call","Call","Text","Text","Email","{m.label ? \"Call \" + m.label : \"Call\"}","{m.label ? \"Email \" + m.label : \"Email\"}"] },
  "picks/DesignPicksPage.tsx": { fact: ["<div className=\"row-grow pk-words\">{words}</div>","<div className=\"row-grow pk-words\">{old.words}</div>"] },
  "projects/ProjectDetailPage.tsx": { fact: ["<div className=\"row-grow\"><div className=\"facts\"><span className=\"fact"], action: ["Set Area to {catName(guessedArea)}"] },
  "review/InsightsFlow.tsx": { message: ["No Month Sealed Yet"] },
  "schedule/screens/EventSheet.tsx": { action: ["Delete Event"] },
  "schedule/screens/PlanDaySheet.tsx": { message: ["{clock.title}","{dropLine(overflow.length)}"], action: ["Edit Routine"] },
  "settings/BookingPage.tsx": { message: ["Could Not Reach the Booking Server"], action: ["<div className={\"set-grid set-grid-days\" + (s.available ? \"\" : \" set-g","<div className={\"set-grid set-grid-slots\" + (s.available ? \"\" : \" set-"] },
  "settings/kit.tsx": { part: ["{r.label}"] },
  "shared/FormSheet.tsx": { part: ["{label}"] },
  "shared/ReorderList.tsx": { part: ["{children}{handles && ( <div className=\"drag-handle\" // The grip owns ","{renderRow(id)}"] },
  "tasks/screens/StartScreen.tsx": { action: ["Put It on the Day","Finish This Task","{o}"] },
  "tasks/screens/TaskSheet.tsx": { message: ["Checklist Complete"], action: ["<button type=\"button\" className={\"cb\" + (s.done ? \" on\" : \"\")} aria-la","{delArmed ? \"Tap Again to Delete\" : \"Delete Task\"}"] },
};
