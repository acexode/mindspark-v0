import "server-only";
import { Providers, streamExplanation } from "./materials";
import type { TutorProvider } from "./providers";

interface Args {
  providers: TutorProvider[];
  prompt: { system: string; prompt: string };
  signal?: AbortSignal;
  onText: (chunk: string) => void;
}

const ANSWER_TOKENS = 450;

/** Streams an answer from the first model that responds, falling back like the explanation does. Returns the full text. */
export async function answerQuestion({ providers, prompt, signal, onText }: Args): Promise<string> {
  let answer = "";
  // Failures are logged; the route tells the student when nothing came back.
  const quiet = (): void => undefined;
  await streamExplanation(
    new Providers(providers, quiet, "study-lab ask"),
    prompt,
    signal,
    (chunk) => {
      answer += chunk;
      onText(chunk);
    },
    ANSWER_TOKENS,
  );
  return answer;
}
