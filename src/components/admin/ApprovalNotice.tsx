"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import styles from "./ApprovalActions.module.css";

interface Notice {
  show: (message: string) => void;
  goToCard: (index: number) => void;
}

const NoticeContext = createContext<Notice>({
  show: () => {},
  goToCard: () => {},
});

// For the actions inside a [data-card]. When the handled card leaves the list,
// the browser keeps the scroll position, so the buttons of another article that
// was not read yet end up under the pointer. The view and the focus therefore
// move to the start of the card that took its place.
export function useApprovalNotice<T extends HTMLElement>() {
  const { show, goToCard } = useContext(NoticeContext);
  const actionsRef = useRef<T>(null);
  const handledIndex = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (handledIndex.current !== null) goToCard(handledIndex.current);
    },
    [goToCard],
  );

  const notify = (success: string | undefined) => {
    const card = actionsRef.current?.closest("[data-card]");
    if (success && card?.parentElement) {
      handledIndex.current = Array.from(card.parentElement.children).indexOf(card);
    }
    show(success ?? "");
  };
  return { actionsRef, notify };
}

// An approved, rejected or unscheduled article leaves its list as soon as the
// action finishes and takes its own component state with it, so the result
// message is kept here, around the list.
export default function ApprovalNotice({
  children,
}: {
  children: React.ReactNode;
}) {
  // The number makes a repeated message a new element: it is announced again.
  const [notice, setNotice] = useState({ message: "", number: 0 });
  const areaRef = useRef<HTMLDivElement>(null);

  const show = useCallback((message: string) => {
    setNotice(({ number }) => ({ message, number: number + 1 }));
  }, []);
  const goToCard = useCallback((index: number) => {
    const area = areaRef.current;
    if (!area) return; // the whole page was left
    const cards = area.querySelectorAll<HTMLElement>("[data-card]");
    const target = cards[Math.min(index, cards.length - 1)] ?? area;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);
  const [context] = useState<Notice>(() => ({ show, goToCard }));

  return (
    <NoticeContext.Provider value={context}>
      <div ref={areaRef} className={styles.area}>
        <div role="status" className={styles.notice}>
          {notice.message && (
            <p key={notice.number} className={styles.success}>
              {notice.message}
            </p>
          )}
        </div>
        {children}
      </div>
    </NoticeContext.Provider>
  );
}
