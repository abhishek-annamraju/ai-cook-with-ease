/** Layer C (§5.3): checks only a person with a real phone can do. Android Chrome; iOS Safari noted per item. */
export const MANUAL_CHECKS: Array<{ id: string; text: string; ios?: string }> = [
  { id: "wakelock", text: "Wake lock holds for 10 min with no touch", ios: "Safari 16.4+ supports it; older iOS dims the screen" },
  { id: "fan", text: "Hands-free works with the exhaust fan on" },
  { id: "call", text: "Take a phone call mid-step → return → recap plays and the timer state is correct" },
  { id: "switch", text: "Switch to WhatsApp and back → resumes on the same step" },
  { id: "music", text: "Music playing on the same phone → no false triggers; commands still work", ios: "iOS pauses other audio while the mic is open" },
  { id: "readaloud", text: "Read-aloud: every step of V3 is spoken in full, numbers said naturally (“half teaspoon”, “paanch seeti”)" },
  { id: "hindi", text: "Hindi read-aloud for the cook-for-my-cook link", ios: "needs a Hindi voice installed in iOS settings" },
  { id: "denied", text: "Mic permission denied → clear fallback to big buttons" },
  { id: "accent", text: "Your own voice (and one other person's): 10 commands said normally are all understood — the noise filter is tuned on synthetic voices" },
  { id: "firstaudio", text: "Time to first audio on read-aloud feels instant (under ~1 s)" },
];
