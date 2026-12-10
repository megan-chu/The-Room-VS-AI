import type { BossForm, Minion } from "@/types/game";

const bossShadow = { filter: "drop-shadow(0 12px 20px rgba(0,0,0,.55)) drop-shadow(0 0 20px rgba(248,54,35,.38))" };

type Pt = [number, number];

/** Point and unit normal on a cubic bezier. */
function bezier(p: [Pt, Pt, Pt, Pt], t: number) {
  const u = 1 - t;
  const x = u * u * u * p[0][0] + 3 * u * u * t * p[1][0] + 3 * u * t * t * p[2][0] + t * t * t * p[3][0];
  const y = u * u * u * p[0][1] + 3 * u * u * t * p[1][1] + 3 * u * t * t * p[2][1] + t * t * t * p[3][1];
  const dx = 3 * u * u * (p[1][0] - p[0][0]) + 6 * u * t * (p[2][0] - p[1][0]) + 3 * t * t * (p[3][0] - p[2][0]);
  const dy = 3 * u * u * (p[1][1] - p[0][1]) + 6 * u * t * (p[2][1] - p[1][1]) + 3 * t * t * (p[3][1] - p[2][1]);
  const len = Math.hypot(dx, dy) || 1;
  return { x, y, nx: -dy / len, ny: dx / len };
}

/** Tapered, curling tentacle (chain of discs) with a row of suckers along one side. */
function Tentacle({ curve, base = 17, side = 1 }: { curve: [Pt, Pt, Pt, Pt]; base?: number; side?: 1 | -1 }) {
  const pts = Array.from({ length: 47 }, (_, i) => {
    const t = i / 46;
    return { ...bezier(curve, t), r: base * (1 - t) ** 0.85 + 2.2, t };
  });
  return <g>
    {pts.map((p, i) => <circle key={`s${i}`} cx={p.x} cy={p.y} r={p.r} fill="url(#kr-skin)" />)}
    {pts.map((p, i) => i % 2 === 0 ? <circle key={`h${i}`} cx={p.x - p.nx * p.r * 0.35 * side} cy={p.y - p.ny * p.r * 0.35 * side} r={p.r * 0.35} fill="#8fb3c9" opacity={0.2} /> : null)}
    {pts.map((p, i) => i % 3 === 1 && p.t < 0.93 ? <g key={`k${i}`}>
      <circle cx={p.x + p.nx * p.r * 0.62 * side} cy={p.y + p.ny * p.r * 0.62 * side} r={p.r * 0.46} fill="#e8dcc8" />
      <circle cx={p.x + p.nx * p.r * 0.62 * side} cy={p.y + p.ny * p.r * 0.62 * side} r={p.r * 0.26} fill="#6b3a2a" />
    </g> : null)}
  </g>;
}

const KRAKEN_BACK: { c: [Pt, Pt, Pt, Pt]; s: 1 | -1; b?: number }[] = [
  { c: [[215, 170], [150, 120], [60, 40], [95, 10]], s: -1, b: 14 },
  { c: [[285, 170], [350, 120], [440, 40], [405, 10]], s: 1, b: 14 },
  { c: [[205, 185], [120, 175], [20, 150], [35, 95]], s: -1 },
  { c: [[295, 185], [380, 175], [480, 150], [465, 95]], s: 1 },
];
const KRAKEN_FRONT: { c: [Pt, Pt, Pt, Pt]; s: 1 | -1; b?: number }[] = [
  { c: [[220, 200], [160, 250], [60, 250], [40, 300]], s: 1, b: 19 },
  { c: [[280, 200], [340, 250], [440, 250], [460, 300]], s: -1, b: 19 },
  { c: [[238, 206], [215, 270], [150, 300], [170, 330]], s: 1, b: 18 },
  { c: [[262, 206], [285, 270], [350, 300], [330, 330]], s: -1, b: 18 },
];

function Kraken() {
  return <>
    {KRAKEN_BACK.map((t, i) => <Tentacle key={`b${i}`} curve={t.c} side={t.s} base={t.b} />)}
    <path d="M196 182Q176 120 196 72Q222 22 262 26Q312 32 322 88Q332 140 304 182Q250 204 196 182Z" fill="url(#kr-mantle)" stroke="#0b1622" strokeWidth="3" />
    <path d="M220 60Q236 44 258 44M214 98Q230 82 248 86M268 70Q292 64 304 84M236 132Q256 122 280 130" fill="none" stroke="#9cc0d6" strokeOpacity=".25" strokeWidth="3" strokeLinecap="round" />
    <ellipse cx="243" cy="62" rx="26" ry="14" fill="#cfe6f3" opacity=".18" transform="rotate(-18 243 62)" />
    {KRAKEN_FRONT.map((t, i) => <Tentacle key={`f${i}`} curve={t.c} side={t.s} base={t.b} />)}
    <path d="M200 176Q250 214 300 176Q296 206 250 214Q204 206 200 176Z" fill="#1a2f42" />
    {[{ x: 214, flip: 1 }, { x: 286, flip: -1 }].map(({ x, flip }) => <g key={x}>
      <path d={`M${x - 22 * flip} 158Q${x} 150 ${x + 20 * flip} 168`} fill="none" stroke="#0b1622" strokeWidth="9" strokeLinecap="round" />
      <circle cx={x} cy={174} r="14" fill="#0b1622" />
      <circle cx={x} cy={174} r="11" fill="url(#kr-eye)" />
      <rect x={x - 9} y={172} width="18" height="4.5" rx="2.2" fill="#050507" />
      <circle cx={x - 4} cy={169} r="2" fill="#fff7d6" opacity=".9" />
    </g>)}
  </>;
}

function Shark() {
  return <>
    <path d="M37 175Q103 94 267 92Q347 94 417 133L478 112L451 168L480 219L405 194Q343 244 253 246Q102 248 37 175Z" fill="url(#shark-hide)" stroke="#607784" strokeWidth="6"/>
    <path d="M229 104L279 38L307 110M130 222L89 281L191 240M335 216L382 269L379 202" fill="#162831" stroke="#667780" strokeWidth="5"/>
    <path d="M60 174Q214 155 439 178L414 203Q335 239 232 235Q119 226 60 174Z" fill="#211a1d" stroke="#8c4543" strokeWidth="4"/>
    <path d="M93 172L111 201L125 174L142 207L157 174L174 211L190 173L208 213L225 171L242 213L260 170L278 210L296 171L314 205L331 173L349 197L366 175L386 192L405 177" fill="#ddd0be" stroke="#9b8d7e" strokeWidth="2"/>
    <path d="M111 120Q148 108 181 116M121 131Q153 122 180 129M134 142Q158 136 178 140" fill="none" stroke="#84919a" strokeWidth="4"/>
    <path d="M349 146L378 138L367 157Z" fill="#f2362e" stroke="#171519" strokeWidth="5"/>
    <circle cx="365" cy="147" r="4" fill="#fff3c4"/>
    <path d="M208 102L228 96L237 107M275 101L291 94" fill="none" stroke="#18252c" strokeWidth="7"/>
    <path d="M84 177L125 186M142 177L183 187M202 177L246 188M265 177L307 186" stroke="#fff1d9" strokeWidth="4" opacity=".55"/>
    <path d="M402 159L468 136M407 186L466 208" stroke="#071017" strokeWidth="5"/>
  </>;
}

function Kong() {
  return <>
    <path d="M170 123Q141 157 135 218L95 270Q79 302 113 305L192 286L211 222L289 222L310 286L389 305Q423 302 405 270L367 218Q358 154 329 122Z" fill="url(#ape-fur)" stroke="#4c2925" strokeWidth="7"/>
    <path d="M156 116L166 69L204 44L231 52L250 28L272 52L305 42L339 74L344 119L320 168L250 198L180 170Z" fill="url(#ape-face)" stroke="#745044" strokeWidth="6"/>
    <path d="M171 99L213 82L242 104L231 124L202 113L178 124Z M329 99L287 82L258 104L269 124L298 113L322 124Z" fill="#110e10" stroke="#261a1a" strokeWidth="4"/>
    <path d="M189 106L225 96L215 116Z M311 106L275 96L285 116Z" fill="#ff3326"/>
    <circle cx="213" cy="106" r="4" fill="#fff2b0"/><circle cx="287" cy="106" r="4" fill="#fff2b0"/>
    <path d="M200 143Q250 127 300 143L286 178Q251 196 214 177Z" fill="#100d10" stroke="#ad7051" strokeWidth="5"/>
    <path d="M207 144L222 160L233 143L246 164L257 143L270 160L286 143" fill="#eee0c9"/>
    <path d="M183 84L168 56L202 69M315 82L333 54L300 67M235 57L250 38L265 57" fill="#251a1b" stroke="#a16c4b" strokeWidth="4"/>
    <path d="M115 269L166 255L177 279L128 292ZM385 269L334 255L323 279L372 292Z" fill="#171215" stroke="#70463a" strokeWidth="4"/>
    <path d="M132 278L151 272M368 278L349 272" stroke="#e6b88d" strokeWidth="5"/>
    <path d="M169 137L188 145M331 137L312 145" stroke="#211517" strokeWidth="10"/>
  </>;
}

function Hydra() {
  const heads = [{ x: 151, y: 95 }, { x: 250, y: 61 }, { x: 349, y: 95 }];
  return <>
    <path d="M161 292Q178 218 250 215Q323 220 339 292Z" fill="url(#hydra-body)" stroke="#263c35" strokeWidth="7"/>
    <path d="M210 234Q174 195 163 144L158 112M250 227L250 118L250 78M290 234Q326 195 337 144L342 112" fill="none" stroke="#18352d" strokeLinecap="round" strokeWidth="31"/>
    <path d="M210 234Q174 195 163 144L158 112M250 227L250 118L250 78M290 234Q326 195 337 144L342 112" fill="none" stroke="#47705b" strokeLinecap="round" strokeWidth="11" opacity=".6"/>
    {heads.map(({ x, y }, index) => <g key={index}>
      <path d={`M${x-32} ${y+26}L${x-40} ${y+3}L${x-34} ${y-25}L${x-14} ${y-39}L${x} ${y-23}L${x+16} ${y-42}L${x+34} ${y-21}L${x+40} ${y+7}L${x+29} ${y+33}L${x+16} ${y+47}L${x-18} ${y+45}Z`} fill={index === 1 ? "#24463a" : "#19372e"} stroke="#65816c" strokeWidth="5"/>
      <path d={`M${x-30} ${y-14}L${x-8} ${y-23}L${x-2} ${y-7}L${x-20} ${y+1}Z M${x+30} ${y-14}L${x+8} ${y-23}L${x+2} ${y-7}L${x+20} ${y+1}Z`} fill="#0c1614"/>
      <path d={`M${x-22} ${y-9}L${x-7} ${y-15}L${x-11} ${y-1}Z M${x+22} ${y-9}L${x+7} ${y-15}L${x+11} ${y-1}Z`} fill="#ff4535"/>
      <circle cx={x-11} cy={y-8} r="3" fill="#fff1ad"/><circle cx={x+11} cy={y-8} r="3" fill="#fff1ad"/>
      <path d={`M${x-18} ${y+20}L${x} ${y+12}L${x+19} ${y+20}L${x+12} ${y+37}L${x} ${y+31}L${x-11} ${y+38}Z`} fill="#0b1110" stroke="#82907a" strokeWidth="3"/>
      <path d={`M${x-13} ${y+20}L${x-7} ${y+31}L${x} ${y+20}L${x+7} ${y+31}L${x+13} ${y+20}`} fill="#e5d7bd"/>
      <path d={`M${x-27} ${y-25}L${x-35} ${y-46}L${x-13} ${y-35}M${x+27} ${y-25}L${x+35} ${y-46}L${x+13} ${y-35}`} fill="#1a3028" stroke="#91a080" strokeWidth="4"/>
    </g>)}
    <path d="M198 278Q250 299 302 278" fill="none" stroke="#718d70" strokeWidth="8"/>
  </>;
}

export function BossCreature({ form }: { form: BossForm }) {
  return <svg viewBox="0 0 500 320" role="img" aria-label={`${form} boss`} className="h-auto w-full overflow-visible" style={bossShadow}>
    <defs>
      <radialGradient id="kr-mantle" cx="0.42" cy="0.3" r="0.8"><stop stopColor="#6f93ab"/><stop offset=".45" stopColor="#2f5068"/><stop offset="1" stopColor="#0e1d2b"/></radialGradient>
      <radialGradient id="kr-skin" cx="0.4" cy="0.35" r="0.75"><stop stopColor="#4f7590"/><stop offset="1" stopColor="#15283a"/></radialGradient>
      <radialGradient id="kr-eye" cx="0.5" cy="0.5" r="0.6"><stop stopColor="#fde68a"/><stop offset=".55" stopColor="#f59e0b"/><stop offset="1" stopColor="#b91c1c"/></radialGradient>
      <linearGradient id="kraken-head" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#49605b"/><stop offset=".44" stopColor="#182b2f"/><stop offset="1" stopColor="#080f17"/></linearGradient>
      <linearGradient id="kraken-limb" x1="0" x2="1"><stop stopColor="#101b22"/><stop offset=".55" stopColor="#294743"/><stop offset="1" stopColor="#10171d"/></linearGradient>
      <linearGradient id="shark-hide" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#101b24"/><stop offset=".5" stopColor="#263a43"/><stop offset=".51" stopColor="#75645d"/><stop offset="1" stopColor="#251b1d"/></linearGradient>
      <linearGradient id="ape-fur" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#291b1a"/><stop offset=".48" stopColor="#56302a"/><stop offset="1" stopColor="#160f13"/></linearGradient>
      <linearGradient id="ape-face" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#704637"/><stop offset=".5" stopColor="#382323"/><stop offset="1" stopColor="#1a1217"/></linearGradient>
      <linearGradient id="hydra-body" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#526647"/><stop offset=".45" stopColor="#26392f"/><stop offset="1" stopColor="#0d1918"/></linearGradient>
    </defs>
    <g style={{ animation: "creature-breathe 2.8s ease-in-out infinite", transformOrigin: "center" }}>
      {form === "megalodon" ? <Shark /> : form === "kong" ? <Kong /> : form === "hydra" ? <Hydra /> : <Kraken />}
    </g>
  </svg>;
}

export function MinionCreature({ kind }: { kind: Minion["kind"] }) {
  return <svg viewBox="0 0 100 84" aria-label={`${kind} minion`} role="img" className="h-16 w-20 drop-shadow-[0_8px_10px_rgba(0,0,0,.7)]">
    {kind === "slime" && <>
      <path d="M11 69L8 56L18 43L25 27L37 21L43 9L52 21L66 16L70 30L85 42L92 59L84 72L66 79L48 75L29 81Z" fill="#244838" stroke="#7e9b6a" strokeWidth="4"/>
      <path d="M22 51L39 40L48 50L58 39L77 50L72 63L54 68L35 65Z" fill="#0b1714"/>
      <path d="M26 42L44 34L39 49ZM74 42L56 34L61 49Z" fill="#f33b2c"/><circle cx="40" cy="40" r="3" fill="#fff0a6"/><circle cx="60" cy="40" r="3" fill="#fff0a6"/>
      <path d="M35 54L41 64L47 55L53 65L59 55L66 62" fill="#e5d5b8"/>
      <path d="M22 45L11 37M78 45L89 37M33 22L28 12M67 19L74 9" stroke="#9aaa73" strokeWidth="4"/>
    </>}
    {kind === "bat" && <>
      <path d="M50 31L39 19L29 24L10 11L17 37L4 51L18 62L33 55L50 69L67 55L82 62L96 51L83 37L90 11L71 24L61 19Z" fill="#211927" stroke="#766077" strokeWidth="4"/>
      <path d="M26 39Q50 23 74 39L70 63L50 76L30 63Z" fill="#352536" stroke="#a18475" strokeWidth="3"/>
      <path d="M31 43L45 40L41 50ZM69 43L55 40L59 50Z" fill="#ff392e"/><circle cx="41" cy="44" r="3" fill="#fff3bd"/><circle cx="59" cy="44" r="3" fill="#fff3bd"/>
      <path d="M38 57L50 63L62 57L56 75L50 68L44 75Z" fill="#0b0a11" stroke="#bf777c" strokeWidth="2"/>
      <path d="M43 58L47 66L50 58L54 66L58 58" fill="#e9d7c0"/>
    </>}
    {kind === "crab" && <>
      {/* legs: three per side, splayed */}
      <path d="M26 58L10 52L4 62M28 64L12 66L8 76M33 69L20 78L18 84M74 58L90 52L96 62M72 64L88 66L92 76M67 69L80 78L82 84" fill="none" stroke="#7f2a1f" strokeLinecap="round" strokeLinejoin="round" strokeWidth="4"/>
      {/* raised arms + big open claws */}
      <path d="M30 50L20 38L16 28M70 50L80 38L84 28" fill="none" stroke="#9b3324" strokeLinecap="round" strokeWidth="7"/>
      <path d="M4 22Q8 8 20 10Q26 14 22 22L15 20L13 30Q4 30 4 22Z" fill="#c2412c" stroke="#3b0d07" strokeWidth="3"/>
      <path d="M96 22Q92 8 80 10Q74 14 78 22L85 20L87 30Q96 30 96 22Z" fill="#c2412c" stroke="#3b0d07" strokeWidth="3"/>
      {/* eye stalks */}
      <path d="M42 46L40 34M58 46L60 34" stroke="#9b3324" strokeLinecap="round" strokeWidth="4"/>
      <circle cx="40" cy="32" r="5" fill="#fde047" stroke="#3b0d07" strokeWidth="2"/><circle cx="60" cy="32" r="5" fill="#fde047" stroke="#3b0d07" strokeWidth="2"/>
      <rect x="37" y="31" width="6" height="2.4" rx="1" fill="#111"/><rect x="57" y="31" width="6" height="2.4" rx="1" fill="#111"/>
      {/* wide flat shell */}
      <path d="M18 58Q20 42 50 40Q80 42 82 58Q78 72 50 74Q22 72 18 58Z" fill="#b5381f" stroke="#3b0d07" strokeWidth="3.5"/>
      <path d="M28 52Q50 44 72 52" fill="none" stroke="#e2735a" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round"/>
      <circle cx="34" cy="58" r="2.4" fill="#7f1d1d"/><circle cx="66" cy="58" r="2.4" fill="#7f1d1d"/><circle cx="50" cy="55" r="2.4" fill="#7f1d1d"/>
      {/* angry mouth with fangs */}
      <path d="M38 64Q50 60 62 64L57 70L50 67L43 70Z" fill="#1a0505"/>
      <path d="M42 64L44 69L46 63M54 63L56 69L58 64" fill="#f5e6d3"/>
    </>}
  </svg>;
}
