/**
 * Speech layer A: what a cook (or the kitchen) says, as text, and what should happen. Expected labels are the
 * app's voice actions: next, back, repeat, howMuch:<item>, timerStart, timerPause, timerAdd:<min>, whistle,
 * ingredients, rescue, ask, video, scroll, none (must NOT trigger anything).
 */
export type Lang = "en" | "hi" | "hinglish";
export type Group = "navigation" | "quantities" | "timers" | "wake word" | "rescue" | "screen" | "negative";
export interface Utterance {
  text: string;
  lang: Lang;
  group: Group;
  expected: string;
  /** For self-voice negatives: nex said this a moment ago (the mic can pick it up). */
  nexJustSaid?: string;
}

const u = (group: Group, lang: Lang, expected: string, ...texts: string[]): Utterance[] => texts.map((text) => ({ text, lang, group, expected }));

export const UTTERANCES: Utterance[] = [
  // navigation
  ...u("navigation", "en", "next", "next", "next step", "done, what's next", "go ahead", "okay next one"),
  ...u("navigation", "hinglish", "next", "agla", "aage chalo", "ho gaya", "agla step"),
  ...u("navigation", "hi", "next", "अगला", "हो गया"),
  ...u("navigation", "en", "back", "go back", "previous step", "back"),
  ...u("navigation", "hinglish", "back", "peeche", "pichla step"),
  ...u("navigation", "en", "repeat", "repeat", "say that again", "what's the step again", "what do I do now"),
  ...u("navigation", "hinglish", "repeat", "dobara bolo", "phir se batao"),
  // quantities (answered from the current recipe, scaled, with ≈ / to taste where nobody said an amount)
  ...u("quantities", "en", "howMuch:salt", "how much salt?", "how much salt do I add"),
  ...u("quantities", "hinglish", "howMuch:haldi", "kitna haldi?", "haldi kitni daalni hai"),
  ...u("quantities", "en", "howMuch:water", "how much water for the dal?"),
  ...u("quantities", "en", "howMuch:hing", "how much hing?"),
  ...u("quantities", "hinglish", "howMuch:jeera", "jeera kitna"),
  // timers and whistles
  ...u("timers", "en", "timerStart", "start timer", "start the timer"),
  ...u("timers", "hinglish", "timerStart", "timer shuru karo", "timer chalu karo"),
  ...u("timers", "en", "timerAdd:5", "set 5 minute timer", "Set five-minute timer"),
  ...u("timers", "en", "timerAdd:2", "add 2 more minutes"),
  ...u("timers", "hinglish", "timerAdd:2", "2 minute aur badhao"),
  ...u("timers", "en", "timerPause", "pause timer", "stop the timer"),
  ...u("timers", "hinglish", "timerPause", "ruko", "timer band karo"),
  ...u("timers", "en", "whistle", "one whistle done", "whistle came", "count whistles"),
  ...u("timers", "hinglish", "whistle", "ek seeti aa gayi", "seeti"),
  // wake word + questions
  ...u("wake word", "en", "ask", "nex, can I use oil instead of ghee?", "nex, is the oil separated?", "nex what does tadka mean", "hey nex, why is my dal so thick"),
  ...u("wake word", "hinglish", "ask", "nex, ghee ki jagah oil chalega kya?"),
  // rescue
  ...u("rescue", "en", "rescue", "help, I added too much salt", "help it's burning"),
  ...u("rescue", "hinglish", "rescue", "namak zyada ho gaya", "jal gaya"),
  ...u("rescue", "en", "rescue", "nex, I added too much salt"),
  // screen
  ...u("screen", "en", "video", "show me the video", "play the video"),
  ...u("screen", "en", "scroll", "scroll down"),
  ...u("screen", "en", "ingredients", "what do I need", "show the ingredients list"),
  // must NOT trigger: TV, family chatter, songs, partial words, nex's own voice
  ...u("negative", "en", "none", "next on the news, the weather for tomorrow", "and coming up next after the break, sports", "pass the salt please"),
  ...u("negative", "hinglish", "none", "agle hafte chalenge mausi ke ghar", "beta homework ho gaya kya", "tum hi ho, ab tum hi ho"),
  ...u("negative", "en", "none", "hmm", "uh", "ne", "okay okay", "the kids are watching cartoons in the other room and we should probably order dinner later tonight because nobody wants to cook"),
  { text: "Heat two tablespoons of ghee in a pan and add the cumin seeds", lang: "en", group: "negative", expected: "none", nexJustSaid: "Step 6. Heat two tablespoons of ghee in a pan and add the cumin seeds. It's ready when they splutter." },
  { text: "it's ready when they splutter", lang: "en", group: "negative", expected: "none", nexJustSaid: "Step 6. Heat 2 tablespoons of ghee and add the cumin seeds. It's ready when they splutter." },
];
