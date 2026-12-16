import type { ReactNode } from "react";

/** Renders the subset CHANGELOG.md uses: `###` headings and `-` items. Anything else is plain text. */
export function ReleaseNotes({ notes }: { notes: string }) {
  const blocks: ReactNode[] = [];
  let items: string[] = [];

  function flush() {
    if (items.length === 0) return;
    blocks.push(
      <ul key={blocks.length} className="mb-2 flex list-disc flex-col gap-1 pl-4 last:mb-0">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>,
    );
    items = [];
  }

  for (const raw of notes.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("- ")) {
      items.push(line.slice(2));
      continue;
    }
    flush();
    if (line.startsWith("### ")) {
      blocks.push(
        <h3 key={blocks.length} className="mb-1 font-semibold">
          {line.slice(4)}
        </h3>,
      );
    } else if (line) {
      blocks.push(
        <p key={blocks.length} className="mb-2 last:mb-0">
          {line}
        </p>,
      );
    }
  }
  flush();
  return <div className="text-text-primary">{blocks}</div>;
}

/** Scrolls inside the dialog, also from the keyboard. The faded bottom edge shows that there is more below. */
export function NotesArea({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-4 rounded-[var(--radius-menu)] border border-card-border">
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className="max-h-[124px] overflow-y-auto rounded-[var(--radius-menu)] px-3 pt-2 pb-5 [mask-image:linear-gradient(black_calc(100%-24px),transparent)] focus-visible:[mask-image:none]"
      >
        {children}
      </div>
    </div>
  );
}
