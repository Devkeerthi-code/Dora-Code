/** Every automatic badge rule. Pure, so it can be tested without a database. */
export type BadgeFacts = {
  setupDone: boolean; setupBeforeStart: boolean; submitted: number[]; twistsDone: number[]; themesDrawn: number[]; liveUrlOk: boolean;
  topThreeSpeed: boolean; bestRank: 1 | 2 | 3 | null; total: number; helpedThenSubmitted: boolean; helperMissions: number;
};
type Rule = { key: string; name: string; icon: string; line: string; how: string; when: (f: BadgeFacts) => boolean };
export const BADGES: Rule[] = [
  { key: "anywhere-door", name: "Anywhere Door", icon: "door", line: "Ta-da! One step through this door and you're in!", how: "Finish setting up your profile.", when: (f) => f.setupDone },
  { key: "early-bird", name: "Early Bird Time-Kerchief", icon: "kerchief", line: "You beat the clock before it even started!", how: "Set up your profile before the event starts.", when: (f) => f.setupDone && f.setupBeforeStart },
  { key: "pocket-keeper", name: "4D Pocket Keeper", icon: "pocket", line: "Your first repo! It holds everything, just like my pocket.", how: "Submit Mission 01.", when: (f) => f.submitted.includes(1) },
  { key: "memory-bread", name: "Memory Bread", icon: "bread", line: "Git remembers everything. Now you do too!", how: "Solve the Mission 01 twist.", when: (f) => f.twistsDone.includes(1) },
  { key: "invention-machine", name: "Invention Machine Operator", icon: "robot", line: "You described it, and it came to life!", how: "Submit Mission 02.", when: (f) => f.submitted.includes(2) },
  { key: "dress-up-camera", name: "Dress-Up Camera", icon: "camera", line: "Click! Your gadget has a whole new outfit.", how: "Submit Mission 03 with the theme you spun.", when: (f) => f.submitted.includes(3) && f.themesDrawn.includes(3) },
  { key: "mini-dora", name: "Mini-Dora Commander", icon: "team", line: "Your tiny helpers salute you!", how: "Submit Mission 04.", when: (f) => f.submitted.includes(4) },
  { key: "repair-kit", name: "Gadget Repair Kit", icon: "wrench", line: "Found it, fixed it. Good as new!", how: "Solve the Mission 04 twist.", when: (f) => f.twistsDone.includes(4) },
  { key: "time-pilot", name: "Time Machine Pilot", icon: "clock", line: "Your gadget is live. Next stop, the 22nd century!", how: "Get your Mission 05 link working.", when: (f) => f.liveUrlOk },
  { key: "take-copter", name: "Take-copter", icon: "propeller", line: "Whoosh! You flew through that one.", how: "Be one of the first 3 on any mission.", when: (f) => f.topThreeSpeed },
  { key: "golden-bell", name: "Golden Bell", icon: "bell", line: "Ring it loud! That was one of the best.", how: "Get picked as a best answer.", when: (f) => f.bestRank !== null },
  { key: "dorayaki-feast", name: "Dorayaki Feast", icon: "dorayaki", line: "500 Doracakes! Will you share one with me?", how: "Collect 500 Doracakes.", when: (f) => f.total >= 500 },
  { key: "dorayaki-mountain", name: "Dorayaki Mountain", icon: "mountain", line: "I've never seen so many Doracakes in one place!", how: "Collect 1,000 Doracakes.", when: (f) => f.total >= 1000 },
  { key: "never-gives-up", name: "Nobita Never Gives Up", icon: "arm", line: "You asked for help and kept going. That's real strength.", how: "Ask for help on a mission, then submit it.", when: (f) => f.helpedThenSubmitted },
  { key: "best-friend", name: "Doraemon's Best Friend", icon: "chat", line: "I love our chats. Come back any time!", how: "Chat with Ask Doraemon on 3 missions.", when: (f) => f.helperMissions >= 3 },
  { key: "full-pocket", name: "Full 4D Pocket", icon: "star", line: "All five missions! Your pocket is full.", how: "Submit all 5 missions.", when: (f) => [1, 2, 3, 4, 5].every((n) => f.submitted.includes(n)) },
];
export const earnedBadges = (f: BadgeFacts): string[] => BADGES.filter((b) => b.when(f)).map((b) => b.key);
