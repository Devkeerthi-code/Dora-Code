/** Who may open which finale step. Pure, and used by every page and image route. */
export type FinaleInput = {
  finale: { feedback_open: boolean; cards_released: boolean; certificates_released: boolean }; feedbackRequired: boolean; gaveFeedback: boolean; unlocks: string[];
};
export function finaleAccess({ finale, feedbackRequired, gaveFeedback, unlocks }: FinaleInput) {
  const feedbackDone = gaveFeedback || !feedbackRequired;
  const waiting = (finale.cards_released || finale.certificates_released) && !feedbackDone; // released, but feedback comes first
  return {
    feedback: !gaveFeedback && (finale.feedback_open || unlocks.includes("feedback") || waiting),
    card: unlocks.includes("card") || (finale.cards_released && feedbackDone),
    certificate: unlocks.includes("certificate") || (finale.certificates_released && feedbackDone),
    waiting,
  };
}
export function funTitle(rank: number, count: number) {
  const place = count ? rank / count : 1;
  return place <= 0.1 || rank === 1 ? "22nd Century Master Inventor" : place <= 0.4 ? "Gadget Genius" : place <= 0.75 ? "Rising Inventor" : "Brave Beginner";
}
