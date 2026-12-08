import type { VisualCueId } from "@/lib/types";

/** Small animated drawings of what "done" looks like. Original SVGs; animation stops under reduced motion (CSS). */
const LABEL: Record<Exclude<VisualCueId, "none">, string> = {
  stir: "Keep stirring so nothing sticks",
  oil_separates: "Oil separates and shines at the edges",
  golden_onions: "Onions turn golden brown",
  mushy: "Soft and mushy — mash easily with a spoon",
  toss: "Toss everything together",
  pressure_whistle: "Count the pressure-cooker whistles",
  simmer: "Small, lazy bubbles — a gentle simmer",
  boil: "Big rolling bubbles — a full boil",
  tadka_splutter: "Seeds splutter and crackle in hot oil",
  knead: "Knead until smooth and soft",
  rest: "Cover and let it rest",
  chop: "Chop finely",
  fry_golden: "Fry until golden and crisp",
};

const Pan = ({ children, fill = "#f5c26b" }: { children?: React.ReactNode; fill?: string }) => (
  <>
    <rect x="96" y="66" width="44" height="7" rx="3.5" fill="#5b3a1e" />
    <path d="M14 60 H100 Q98 92 57 92 Q16 92 14 60Z" fill="#3d3d3d" />
    <ellipse cx="57" cy="60" rx="43" ry="10" fill="#555" />
    <ellipse cx="57" cy="61" rx="38" ry="7.5" fill={fill} />
    {children}
  </>
);

const Pot = ({ children, liquid = "#e6a23c" }: { children?: React.ReactNode; liquid?: string }) => (
  <>
    <rect x="22" y="44" width="70" height="48" rx="8" fill="#8a8f98" />
    <rect x="12" y="50" width="12" height="5" rx="2.5" fill="#6b7078" />
    <rect x="90" y="50" width="12" height="5" rx="2.5" fill="#6b7078" />
    <ellipse cx="57" cy="46" rx="35" ry="7" fill={liquid} />
    {children}
  </>
);

const bubbles = (n: number, big: boolean, y = 46) =>
  Array.from({ length: n }, (_, i) => (
    <circle key={i} className="anim-bubble" cx={30 + ((i * 53) % 55)} cy={y} r={big ? 4 : 2.2} fill="#fff8" style={{ animationDelay: `${(i * 0.37) % 1.8}s` }} />
  ));

const steam = [0, 1, 2].map((i) => (
  <path key={i} className="anim-steam" d={`M${42 + i * 15} 34 q-5 -7 0 -14 q5 -7 0 -14`} stroke="#bbb" strokeWidth="2.5" fill="none" strokeLinecap="round" style={{ animationDelay: `${i * 0.6}s` }} />
));

function Scene({ id }: { id: Exclude<VisualCueId, "none"> }) {
  switch (id) {
    case "stir":
      return (
        <Pan>
          <g className="anim-spin" style={{ transformOrigin: "57px 61px" }}>
            <rect x="54" y="18" width="6" height="44" rx="3" fill="#a0692f" transform="rotate(20 57 61)" />
          </g>
        </Pan>
      );
    case "oil_separates":
      return (
        <Pan fill="#b5401e">
          <ellipse cx="57" cy="61" rx="38" ry="7.5" fill="none" stroke="#f3c13a" strokeWidth="3" className="anim-sheen" />
          <circle cx="26" cy="60" r="2.5" fill="#f3c13a" className="anim-sheen" />
          <circle cx="88" cy="62" r="2.5" fill="#f3c13a" className="anim-sheen" style={{ animationDelay: "0.6s" }} />
        </Pan>
      );
    case "golden_onions":
    case "fry_golden":
      return (
        <Pan fill="#e9b04a">
          {[30, 42, 55, 68, 80].map((x, i) => (
            <path key={x} d={`M${x} ${58 + (i % 2) * 3} q5 -4 10 0`} stroke="#000" strokeOpacity="0" fill="#f3e2a9" className="anim-brown" strokeWidth="3" style={{ animationDelay: `${i * 0.2}s` }} />
          ))}
          {[30, 42, 55, 68, 80].map((x, i) => (
            <ellipse key={`e${x}`} cx={x + 5} cy={60 + (i % 2) * 2} rx="6" ry="2.6" className="anim-brown" fill="#f3e2a9" style={{ animationDelay: `${i * 0.2}s` }} />
          ))}
        </Pan>
      );
    case "mushy":
      return (
        <Pot liquid="#d9a441">
          <g className="anim-bob">
            <rect x="52" y="8" width="7" height="34" rx="3.5" fill="#a0692f" />
            <ellipse cx="55.5" cy="42" rx="11" ry="4" fill="#a0692f" />
          </g>
        </Pot>
      );
    case "toss":
      return (
        <Pan fill="#7fb069">
          <g className="anim-toss">
            {[38, 50, 62, 74].map((x, i) => (
              <circle key={x} cx={x} cy={56 - (i % 2) * 5} r="4.5" fill={["#e07a5f", "#81b29a", "#f2cc8f", "#e07a5f"][i]} />
            ))}
          </g>
        </Pan>
      );
    case "pressure_whistle":
      return (
        <>
          <rect x="24" y="40" width="66" height="52" rx="10" fill="#9aa0a8" />
          <rect x="18" y="34" width="78" height="10" rx="5" fill="#70757d" />
          <rect x="88" y="36" width="34" height="6" rx="3" fill="#222" />
          <g className="anim-wobble">
            <rect x="51" y="20" width="12" height="16" rx="3" fill="#333" />
          </g>
          <circle cx="57" cy="16" r="9" fill="none" stroke="#bbb" strokeWidth="2.5" className="anim-ring" />
          <text x="57" y="74" textAnchor="middle" fontSize="16" fontWeight="700" fill="#fff">
            🔔
          </text>
        </>
      );
    case "simmer":
      return <Pot>{bubbles(3, false)}</Pot>;
    case "boil":
      return (
        <Pot>
          {bubbles(7, true)}
          {steam}
        </Pot>
      );
    case "tadka_splutter":
      return (
        <>
          <path d="M30 62 Q57 92 84 62Z" fill="#3d3d3d" />
          <rect x="82" y="60" width="40" height="5" rx="2.5" fill="#5b3a1e" />
          <ellipse cx="57" cy="62" rx="27" ry="5" fill="#f3c13a" />
          {[42, 50, 58, 66, 72].map((x, i) => (
            <ellipse key={x} cx={x} cy="60" rx="2.4" ry="1.4" fill="#4a3216" className="anim-pop" style={{ animationDelay: `${i * 0.13}s`, ["--dx" as string]: `${(i - 2) * 3}px` }} />
          ))}
        </>
      );
    case "knead":
      return (
        <>
          <rect x="10" y="78" width="100" height="10" rx="4" fill="#c49a6c" />
          <ellipse cx="60" cy="66" rx="26" ry="13" fill="#f1dcb5" className="anim-knead" />
          <g className="anim-bob">
            <ellipse cx="60" cy="44" rx="13" ry="9" fill="#c98b5b" />
          </g>
        </>
      );
    case "rest":
      return (
        <>
          <rect x="22" y="50" width="70" height="40" rx="10" fill="#d8b384" />
          <path d="M18 50 Q57 26 96 50Z" fill="#81b29a" />
          <text x="98" y="34" fontSize="14" fill="#888" className="anim-bob">z</text>
          <text x="106" y="22" fontSize="11" fill="#aaa" className="anim-bob" style={{ animationDelay: "0.4s" }}>z</text>
        </>
      );
    case "chop":
      return (
        <>
          <rect x="10" y="74" width="100" height="12" rx="4" fill="#c49a6c" />
          {[24, 32, 40, 48].map((x) => (
            <rect key={x} x={x} y="66" width="6" height="8" rx="1.5" fill="#e07a5f" />
          ))}
          <g className="anim-chop">
            <rect x="58" y="34" width="40" height="22" rx="2" fill="#cfd4da" />
            <rect x="96" y="40" width="20" height="9" rx="4" fill="#3d2b1f" />
          </g>
        </>
      );
  }
}

export function VisualCue({ id, size = 132 }: { id?: VisualCueId | null; size?: number }) {
  if (!id || id === "none") return null;
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg viewBox="0 0 124 100" width={size} height={(size * 100) / 124} aria-hidden>
        <Scene id={id} />
      </svg>
      <figcaption className="text-center text-sm font-semibold text-muted">{LABEL[id]}</figcaption>
    </figure>
  );
}

export const CUE_LABEL = LABEL;
