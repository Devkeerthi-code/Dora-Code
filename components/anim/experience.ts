/** One shared offline-capable animation implementation for the event and static demo. */
type Experience = {
  mountOpening(host: HTMLElement, onDone: () => void): () => void;
  mountCue(host: HTMLElement, name: string): () => void;
  mountBackground(host: HTMLElement): () => void;
};
type AnimationWindow = Window & { DoraExperience?: Experience };
let pending: Promise<Experience> | undefined;
export function loadExperience(): Promise<Experience> {
  const w = window as AnimationWindow;
  if (pending) return pending;
  if (w.DoraExperience) return Promise.resolve(w.DoraExperience);
  const stylesheet = new Promise<void>((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet"; css.id = "dc-experience-css"; css.href = "/anim/experience.css?v=4";
    css.onload = () => resolve();
    css.onerror = () => { css.remove(); reject(new Error("Animation stylesheet failed to load")); };
    document.head.append(css);
  });
  const runtime = new Promise<Experience>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/anim/experience.js?v=4";
    script.onload = () => w.DoraExperience ? resolve(w.DoraExperience) : reject(new Error("Animation module unavailable"));
    script.onerror = () => { script.remove(); reject(new Error("Animation module failed to load")); };
    document.head.append(script);
  });
  pending = Promise.all([stylesheet, runtime]).then(([, engine]) => engine).catch((error) => { pending = undefined; throw error; });
  return pending;
}
