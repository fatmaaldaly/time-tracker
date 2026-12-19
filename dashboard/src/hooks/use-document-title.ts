import { useEffect } from "react";

const APP_NAME = "Time Tracker";

/** Names the browser tab after the page, so several open tabs and the history list can be told apart. */
export function useDocumentTitle(page: string) {
  useEffect(() => {
    document.title = `${page} · ${APP_NAME}`;
  }, [page]);
}
