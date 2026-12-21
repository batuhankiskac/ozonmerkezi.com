"use client";

import { createContext, useContext, useState } from "react";
import styles from "./ApprovalActions.module.css";

const NoticeContext = createContext<(message: string) => void>(() => {});

export const useApprovalNotice = () => useContext(NoticeContext);

// An approved, rejected or unscheduled article leaves its list as soon as the
// action finishes and takes its own component state with it, so the result
// message is kept here, around the list.
export default function ApprovalNotice({
  children,
}: {
  children: React.ReactNode;
}) {
  const [message, setMessage] = useState("");
  return (
    <NoticeContext.Provider value={setMessage}>
      <div role="status" className={styles.notice}>
        {message && <p className={styles.success}>{message}</p>}
      </div>
      {children}
    </NoticeContext.Provider>
  );
}
