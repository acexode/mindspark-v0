"use client";

import { Printer } from "@phosphor-icons/react";

interface Props {
  name: string;
  className: string;
  school: string;
  site: string | null;
  username: string;
  password: string;
}

/** A new one-time password, big enough to copy by hand and small enough to print and fold. */
export function OnePassword({ name, className, school, site, username, password }: Props) {
  return (
    <div className="sl-one">
      <article className="slip slip--one" aria-label={`New password for ${name}`}>
        <div className="slip__student">
          <header>
            <h3>{name}</h3>
            <p>
              {className}, {school}
            </p>
          </header>
          <dl>
            {site && (
              <div>
                <dt>Go to</dt>
                <dd>{site.replace(/^https?:\/\//, "")}</dd>
              </div>
            )}
            <div>
              <dt>Username</dt>
              <dd className="slip__key">{username}</dd>
            </div>
            <div>
              <dt>Password</dt>
              <dd className="slip__key">{password}</dd>
            </div>
          </dl>
          <p className="slip__note">Works once. You choose your own password when you log in.</p>
        </div>
      </article>
      <div className="sl-one__say no-print">
        <p role="status">
          <b>This is the only time you&apos;ll see it.</b> Print it or copy it down and give it to {name} yourself. They&apos;ve been signed out everywhere, and will be told that you did this.
        </p>
        <button type="button" className="btn btn--secondary" onClick={() => window.print()}>
          <Printer size={18} aria-hidden /> Print
        </button>
      </div>
    </div>
  );
}
