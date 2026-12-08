import { ImportBox } from "@/components/home/ImportBox";
import { HomeGreeting, HomeNudges } from "@/components/home/HomeNudges";
import { Onboarding } from "@/components/home/Onboarding";

export default async function Home({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const initialUrl = typeof sp.url === "string" ? sp.url : undefined;
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      <HomeGreeting />
      <ImportBox initialUrl={initialUrl} />
      <ul className="grid gap-2 text-sm text-muted sm:grid-cols-3" aria-label="What you get">
        <li className="card px-3 py-2">✅ <b className="text-foreground">Honest card</b> — what the creator said vs. what I guessed</li>
        <li className="card px-3 py-2">🎙️ <b className="text-foreground">Hands-free cook mode</b> — say &ldquo;agla&rdquo;, &ldquo;dobara&rdquo;</li>
        <li className="card px-3 py-2">🧑‍🍳 <b className="text-foreground">Cook for my cook</b> — Hindi steps with pictures</li>
      </ul>
      <HomeNudges />
      <Onboarding />
    </div>
  );
}
