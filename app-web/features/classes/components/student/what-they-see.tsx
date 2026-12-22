/** Exactly what joining means, in the same words before and after. */
export function WhatTheySee({ teacher }: { teacher: string }) {
  return (
    <div className="cls-sees">
      <section>
        <h3>{teacher} will see</h3>
        <ul>
          <li>The name you join with</li>
          <li>Whether you took each test set in this class, and how long you spent</li>
          <li>Your mark and your answers in those tests</li>
        </ul>
      </section>
      <section>
        <h3>{teacher} will not see</h3>
        <ul>
          <li>Your practice, mistakes, homework or exam prep</li>
          <li>What you ask the tutor</li>
          <li>Your username or email</li>
        </ul>
      </section>
      <p>Other students never see your marks, or that you&apos;re here. You can leave whenever you like, and your name and results leave {teacher}&apos;s lists with you.</p>
    </div>
  );
}
