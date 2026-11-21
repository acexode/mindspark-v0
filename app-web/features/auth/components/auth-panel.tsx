import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { LogoMark } from "@/components/layout/sidebar";

const BENEFITS = [
  "Lessons, practice and quizzes for every subject you study",
  "A tutor that knows exactly what you are reading",
  "Works offline on this laptop, with progress that stays with you",
];

/** The brand side of the sign-up and log-in screens. Decorative: the form on the other side is the page. */
export function AuthPanel() {
  return (
    <aside className="auth-panel" aria-label="About Mindspark">
      <div className="auth-panel__brand">
        <span className="logo__mark">
          <LogoMark />
        </span>
        <span className="logo__wordmark">Mindspark</span>
      </div>
      <div className="auth-panel__pitch">
        <h2>Learn it. Practise it. Prove it.</h2>
        <ul>
          {BENEFITS.map((benefit) => (
            <li key={benefit}>
              <CheckCircle size={20} weight="fill" aria-hidden /> {benefit}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
