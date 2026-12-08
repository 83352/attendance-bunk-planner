/** Shown for the moment it takes to sign a remembered student back in after CampX ended their sign-in. */
export function ResumingNotice() {
  return (
    // Full width on phones; on wider screens it hugs its one line rather than stretch an empty panel across the column.
    <section role="status" className="slip p-4 text-body text-muted phone:w-fit">
      CampX signed you out, so dontbunk is signing you back in
      <i aria-hidden="true" className="ml-1.5 inline-flex gap-1 align-middle"><i className="dot-pulse" /><i className="dot-pulse" style={{ animationDelay: '.15s' }} /><i className="dot-pulse" style={{ animationDelay: '.3s' }} /></i>
    </section>
  );
}
