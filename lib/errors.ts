/** An error whose message is written for the person using the site. */
export class Friendly extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
export const GENERIC_ERROR = "Something went wrong on our side. Please try again in a moment. Still stuck? Ask a volunteer.";
