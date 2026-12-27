import SkeletonRows from "./SkeletonRows";

// A PAGE WHOSE CODE OR FIRST READ IS STILL ARRIVING (rewritten 27 December 2026). It was a hero of three bars over two grey rounded boxes.
// Every page of his opens with its name large and one sentence, then lines on the page (D3 A, D4 A, D5 B), so that is the shape this
// holds: where the name goes, where the sentence goes, then the lines. No box. It cannot say the name itself, because the frame that
// draws it does not know which page inside it is opening. All sizing is in the stylesheets; nothing here is drawn for the first 400 ms.
export default function SkeletonScreen({ hero = true }: { hero?: boolean }) {
  return (
    <div className="screen skel-screen" aria-hidden="true">
      {/* The real head's own boxes (shared/PageHeader, core/CorePage PageHero), so the name and the sentence land exactly where these stood. */}
      {hero && (
        <div className="pagehead">
          <div className="core-hero skel-head">
            <div className="core-title"><div className="skel-line skel-name" /></div>
            <div className="core-lead"><div className="skel-line skel-say" /></div>
          </div>
        </div>
      )}
      <SkeletonRows rows={5} />
    </div>
  );
}
