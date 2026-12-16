import { strings } from "../lib/strings";
import type { UpdateStatus } from "../lib/types";
import { Dialog, DialogButton } from "./Dialog";
import { NotesArea, ReleaseNotes } from "./ReleaseNotes";

interface UpdateDialogProps {
  update: UpdateStatus;
  /** Version of the running app. */
  version: string;
  onCheck: () => void;
  onInstall: () => void;
  onClose: () => void;
}

function title(update: UpdateStatus): string {
  switch (update.status) {
    case "upToDate":
      return strings.upToDateTitle;
    case "available":
      return strings.updateAvailableTitle(update.version);
    case "downloading":
      return strings.downloadingTitle(update.version);
    case "error":
      return strings.updateFailedTitle;
    default:
      return strings.checkingTitle;
  }
}

function Progress({ percent }: { percent: number | null }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={strings.downloadProgress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
        className="h-1.5 flex-1 overflow-hidden rounded-[3px] bg-control-active"
      >
        <div className="h-full bg-text-primary" style={{ width: `${percent ?? 0}%` }} />
      </div>
      <span className="w-9 text-right text-[11px] leading-[14px] tabular-nums text-text-secondary">
        {percent === null ? "" : `${percent}%`}
      </span>
    </div>
  );
}

export function UpdateDialog({ update, version, onCheck, onInstall, onClose }: UpdateDialogProps) {
  const available = update.status === "available";
  return (
    // Keyed by status: each step has its own buttons, so focus has to start again on the right one.
    <Dialog key={update.status} title={title(update)} width={available ? "wide" : "normal"} onClose={onClose}>
      {available && update.notes && (
        <NotesArea label={strings.releaseNotes}>
          <ReleaseNotes notes={update.notes} />
        </NotesArea>
      )}
      {available && (
        <p className="mb-4 text-[11px] leading-[14px] text-text-secondary">{strings.updatePermissionNote}</p>
      )}
      {update.status === "upToDate" && (
        <p role="status" className="mb-4 text-text-secondary">
          {strings.upToDateBody(version)}
        </p>
      )}
      {update.status === "downloading" && (
        <>
          <p className="mb-2 text-text-secondary">{strings.downloadingBody}</p>
          <Progress percent={update.percent} />
        </>
      )}
      {update.status === "error" && (
        <p role="alert" className="mb-4 text-danger-text">
          {update.message}
        </p>
      )}
      {(update.status === "idle" || update.status === "checking") && (
        <p role="status" className="mb-4 text-text-secondary">
          {strings.checkingBody}
        </p>
      )}

      <div className="flex justify-end gap-2">
        {available ? (
          <>
            <DialogButton onClick={onClose}>{strings.later}</DialogButton>
            <DialogButton variant="primary" autoFocus onClick={onInstall}>
              {strings.installUpdate}
            </DialogButton>
          </>
        ) : update.status === "error" ? (
          <>
            <DialogButton onClick={onClose}>{strings.close}</DialogButton>
            <DialogButton variant="primary" autoFocus onClick={onCheck}>
              {strings.retry}
            </DialogButton>
          </>
        ) : (
          <DialogButton variant={update.status === "upToDate" ? "primary" : "plain"} onClick={onClose}>
            {update.status === "upToDate" ? strings.done : strings.close}
          </DialogButton>
        )}
      </div>
    </Dialog>
  );
}
