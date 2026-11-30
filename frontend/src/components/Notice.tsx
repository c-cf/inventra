type NoticeProps = {
  message: string;
  onDismiss: () => void;
};

/**
 * A dismissible confirmation, shown as a toast at the bottom of the window. The live
 * region around it is always rendered, so screen readers announce a message when it
 * appears; being fixed, the empty region takes no room in the page.
 */
export function Notice({ message, onDismiss }: Readonly<NoticeProps>) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 sm:justify-end sm:px-6"
    >
      {message && <Message message={message} onDismiss={onDismiss} />}
    </div>
  );
}

function Message({ message, onDismiss }: Readonly<NoticeProps>) {
  return (
    <div
      role="status"
      className="pointer-events-auto flex w-full max-w-sm items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800 shadow-lg dark:border-green-900 dark:bg-green-950 dark:text-green-300"
    >
      <p>{message}</p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="-m-1 rounded p-1 hover:bg-green-100 dark:hover:bg-green-900"
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-4">
          <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
        </svg>
      </button>
    </div>
  );
}
