"use client";

import { useState, type ReactNode } from "react";
import { forgetDevice, sendNow, useOffline } from "@/features/offline/device";
import { getState } from "@/features/offline/device/state";

interface LeaveFormProps {
  /** Logs out, on the server. */
  action: () => Promise<void>;
  /** From `deviceOwner()`; null leaves this an ordinary form. */
  owner: string | null;
  className?: string;
  /** The button. */
  children: ReactNode;
}

/**
 * A "Log out" form that first sends what this device has not sent yet and removes the topics saved on it, so the next
 * person here finds nothing of this student's. If something could not be sent it says so once; pressing again logs out.
 */
export function LeaveForm(props: LeaveFormProps) {
  if (props.owner === null) {
    return (
      <form action={props.action} className={props.className}>
        {props.children}
      </form>
    );
  }
  return <StudentLeaveForm {...props} owner={props.owner} />;
}

function StudentLeaveForm({ action, owner, className, children }: LeaveFormProps & { owner: string }) {
  const { waiting } = useOffline();
  const [told, setTold] = useState(false);
  async function leave() {
    if (waiting > 0 && !told) {
      await sendNow();
      if (getState().waiting > 0) return setTold(true);
    }
    await forgetDevice();
    await action();
  }
  return (
    <form action={leave} className={className} data-offline-owner={owner}>
      {children}
      {told && (
        <p className="text-sm text-secondary" role="status">
          Some work you did offline hasn&apos;t been sent yet. It stays on this device, and is sent when you log in here again. You can log out now.
        </p>
      )}
    </form>
  );
}
