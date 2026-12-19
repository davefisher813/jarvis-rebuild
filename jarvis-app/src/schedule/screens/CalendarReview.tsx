export default function CalendarReview({label,before,busy,confirm,cancel}:{
  label:string; before?:string; busy?:boolean; confirm:()=>void; cancel:()=>void;
}) {
  return <div className="hg-review" role="group" aria-label="Review calendar change">
    <strong>Review calendar change</strong>
    {before && <div>Current · {before}</div>}
    <div>{label}</div>
    <div className="actions">
      <button type="button" className="btn" disabled={busy} onClick={cancel}>Cancel</button>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={confirm}>{busy ? "Saving" : "Confirm"}</button>
    </div>
  </div>;
}
