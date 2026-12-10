import { ImportBox } from "@/components/home/ImportBox";
import { HomeGreeting, HomeNudges, HowItWorks } from "@/components/home/HomeNudges";

export default async function Home({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const initialUrl = typeof sp.url === "string" ? sp.url : undefined;
  return (
    <div className="mx-auto grid w-full max-w-[1440px] gap-4 px-4 py-4 lg:h-full lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1fr)] lg:content-center lg:gap-6 lg:px-8 lg:py-6">
      <div className="lg:col-start-1 lg:row-start-1">
        <HomeGreeting />
      </div>
      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <ImportBox initialUrl={initialUrl} />
      </div>
      <div className="lg:col-start-1 lg:row-start-2">
        <HowItWorks />
      </div>
      <aside aria-label="Ideas for you" className="lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-10rem)] lg:relative lg:overflow-y-auto">
        <HomeNudges />
      </aside>
    </div>
  );
}
