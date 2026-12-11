import { ImportBox } from "@/components/home/ImportBox";
import { HomeGreeting, HomeNudges } from "@/components/home/HomeNudges";

export default async function Home({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const initialUrl = typeof sp.url === "string" ? sp.url : undefined;
  return (
    <div className="mx-auto grid w-full max-w-[1300px] gap-5 px-4 py-4 lg:min-h-full lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:content-center lg:gap-8 lg:px-8 lg:py-6">
      <div className="space-y-5">
        <HomeGreeting />
        <ImportBox initialUrl={initialUrl} />
      </div>
      <aside aria-label="Ideas for you" className="lg:relative lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto">
        <HomeNudges />
      </aside>
    </div>
  );
}
