import { strings } from "../lib/strings";
import type { Release } from "../lib/types";
import { Dialog, DialogButton } from "./Dialog";
import { NotesArea, ReleaseNotes } from "./ReleaseNotes";

/** Opens once after an update. `releases` is newest first and covers every version since the last one seen. */
export function WhatsNewDialog({ releases, onClose }: { releases: Release[]; onClose: () => void }) {
  return (
    <Dialog title={strings.whatsNewTitle(releases[0].version)} width="wide" onClose={onClose}>
      <NotesArea label={strings.releaseNotes}>
        {releases.map((release, i) => (
          <section key={release.version} className={i > 0 ? "mt-3 border-t border-card-border pt-3" : ""}>
            {releases.length > 1 && (
              <p className="mb-1 text-[11px] leading-[14px] tabular-nums text-text-secondary">
                {strings.version(release.version)}
              </p>
            )}
            <ReleaseNotes notes={release.notes} />
          </section>
        ))}
      </NotesArea>
      <div className="flex justify-end">
        <DialogButton variant="primary" autoFocus onClick={onClose}>
          {strings.done}
        </DialogButton>
      </div>
    </Dialog>
  );
}
