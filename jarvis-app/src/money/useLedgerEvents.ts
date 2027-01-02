// THE MONEY SCREENS REPAINT WHEN THE LEDGER MOVES (2026-10-03). Receipts,
// payments and bills are written from several doors (the receipt sheet, the
// Tracker, an approved email), and a card that read them once would sit wrong
// until something else made it reload. A write by this device lands on the
// event bus; a change from another device arrives as a fresh list. Both reload.
export { useRecordChanges as useLedgerEvents } from "../data/useRecordChanges";
