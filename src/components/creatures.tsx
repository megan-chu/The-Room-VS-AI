import type { BossForm, Minion } from "@/types/game";

const glow = { filter: "drop-shadow(0 0 24px rgba(68,211,255,.5))" };

function Kraken() {
  return <>
    <g fill="none" stroke="url(#tentacle)" strokeLinecap="round" strokeWidth="24">
      <path d="M205 181C150 204 201 245 120 268S78 295 44 289"/><path d="M221 191C198 232 230 244 182 286L149 302"/>
      <path d="M245 193C240 235 284 245 266 287L251 310"/><path d="M270 190C307 226 287 252 342 277L376 286"/>
      <path d="M291 178C350 190 335 232 400 240L446 231"/><path d="M190 165C142 147 144 122 98 117L58 126"/>
    </g>
    <path d="M153 151Q168 76 250 69Q332 76 347 151L324 203Q250 235 176 203Z" fill="url(#body)" stroke="#a5f3fc" strokeWidth="5"/>
    <path d="M184 146Q211 123 236 145M264 145Q289 123 316 146" fill="none" stroke="#fef08a" strokeLinecap="round" strokeWidth="14"/>
    <ellipse cx="210" cy="151" rx="8" ry="12" fill="#111827"/><ellipse cx="290" cy="151" rx="8" ry="12" fill="#111827"/>
    <path d="M224 183Q250 197 276 183" fill="none" stroke="#082f49" strokeLinecap="round" strokeWidth="8"/>
  </>;
}

function Shark() {
  return <>
    <path d="M45 178Q119 95 269 100Q348 104 413 141L471 126L447 175L472 211L405 194Q346 241 260 246Q111 249 45 178Z" fill="url(#shark)" stroke="#bae6fd" strokeWidth="5"/>
    <path d="M236 111L278 53L310 114M131 224L101 270L191 238M337 214L374 264L381 202" fill="#3c7897" stroke="#bae6fd" strokeWidth="4"/>
    <path d="M102 181Q243 174 397 184Q329 229 202 224Q141 214 102 181Z" fill="#f8fafc"/>
    <path d="M134 184L148 206L161 184L177 211L191 184L207 214L223 184L239 214L255 184L271 211L288 184L304 207L321 184L337 199L351 184" fill="#94a3b8"/>
    <circle cx="357" cy="150" r="10" fill="#fef08a"/><circle cx="360" cy="150" r="4" fill="#0f172a"/>
  </>;
}

function Kong() {
  return <>
    <path d="M170 121Q144 147 132 224L92 273Q81 296 111 298L189 282L213 223L287 223L310 282L389 298Q419 296 408 273L368 224Q356 147 330 121Z" fill="url(#fur)" stroke="#fdba74" strokeWidth="5"/>
    <path d="M164 115Q160 47 250 40Q340 47 336 115L313 174Q250 207 187 174Z" fill="#8b451d" stroke="#fed7aa" strokeWidth="5"/>
    <path d="M183 112Q212 88 238 111M262 111Q288 88 317 112" fill="none" stroke="#fde047" strokeLinecap="round" strokeWidth="13"/>
    <circle cx="211" cy="118" r="5" fill="#111827"/><circle cx="290" cy="118" r="5" fill="#111827"/>
    <path d="M212 153Q250 169 288 153L276 179Q250 191 224 179Z" fill="#27130b"/><path d="M226 158L231 171L239 161L247 175L255 161L264 171L273 158" fill="#fff7ed"/>
    <path d="M118 278L166 269M338 269L386 278" stroke="#451a03" strokeLinecap="round" strokeWidth="15"/>
  </>;
}

function Hydra() {
  return <>
    <path d="M168 287Q179 220 250 218Q321 220 332 287Z" fill="url(#body)" stroke="#a7f3d0" strokeWidth="5"/>
    <path d="M214 230Q175 193 166 142L159 107M250 226L250 121L250 72M286 230Q326 192 335 142L342 107" fill="none" stroke="#16836a" strokeLinecap="round" strokeWidth="29"/>
    {[{x:155,y:99},{x:250,y:66},{x:346,y:99}].map(({x,y}, i) => <g key={i}>
      <path d={`M${x-34} ${y+25}Q${x-44} ${y-23} ${x} ${y-35}Q${x+44} ${y-23} ${x+34} ${y+25}L${x+22} ${y+43}L${x-22} ${y+43}Z`} fill={i === 1 ? "#22a886" : "#13745f"} stroke="#a7f3d0" strokeWidth="4"/>
      <ellipse cx={x-12} cy={y+2} rx="5" ry="8" fill="#fef08a"/><ellipse cx={x+12} cy={y+2} rx="5" ry="8" fill="#fef08a"/>
      <path d={`M${x-12} ${y+25}Q${x} ${y+33} ${x+12} ${y+25}`} fill="none" stroke="#062c2b" strokeWidth="4"/>
    </g>)}
    <path d="M199 276Q250 298 301 276" fill="none" stroke="#d1fae5" strokeWidth="8"/>
  </>;
}

export function BossCreature({ form }: { form: BossForm }) {
  return <svg viewBox="0 0 500 320" role="img" aria-label={`${form} boss`} className="h-auto w-full overflow-visible" style={glow}>
    <defs>
      <linearGradient id="body" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#2dd4bf"/><stop offset="1" stopColor="#075985"/></linearGradient>
      <linearGradient id="tentacle" x1="0" x2="1"><stop stopColor="#0e7490"/><stop offset="1" stopColor="#67e8f9"/></linearGradient>
      <linearGradient id="shark" x1="0" x2="0.2" y1="0" y2="1"><stop stopColor="#b7e3f3"/><stop offset=".55" stopColor="#397b98"/><stop offset=".56" stopColor="#e0f2fe"/></linearGradient>
      <linearGradient id="fur" x1="0" x2="1"><stop stopColor="#9a4b21"/><stop offset=".5" stopColor="#ca6b2d"/><stop offset="1" stopColor="#713719"/></linearGradient>
    </defs>
    <g style={{ animation: "creature-breathe 2.8s ease-in-out infinite", transformOrigin: "center" }}>
      {form === "megalodon" ? <Shark /> : form === "kong" ? <Kong /> : form === "hydra" ? <Hydra /> : <Kraken />}
    </g>
  </svg>;
}

export function MinionCreature({ kind }: { kind: Minion["kind"] }) {
  return <svg viewBox="0 0 100 84" aria-label={`${kind} minion`} role="img" className="h-16 w-20 drop-shadow-[0_0_12px_rgba(94,203,255,.35)]">
    {kind === "slime" && <>
      <path d="M12 69Q7 57 18 44L36 19Q50 2 64 19L83 44Q94 58 87 69Q70 80 50 78Q28 80 12 69Z" fill="#56d681" stroke="#c7f9d4" strokeWidth="4"/>
      <ellipse cx="37" cy="52" rx="5" ry="8" fill="#10221b"/><ellipse cx="64" cy="52" rx="5" ry="8" fill="#10221b"/><path d="M41 66Q50 72 59 66" fill="none" stroke="#174b2c" strokeWidth="3"/>
    </>}
    {kind === "bat" && <>
      <path d="M50 31Q36 10 10 16L17 37L4 49Q20 62 39 51L50 62L61 51Q80 62 96 49L83 37L90 16Q64 10 50 31Z" fill="#a78bfa" stroke="#ede9fe" strokeWidth="4"/>
      <ellipse cx="50" cy="48" rx="18" ry="22" fill="#5b3d99"/><circle cx="43" cy="46" r="4" fill="#fef08a"/><circle cx="57" cy="46" r="4" fill="#fef08a"/><path d="M46 58L50 65L54 58" fill="#fda4af"/>
    </>}
    {kind === "crab" && <>
      <path d="M23 39Q50 20 77 39L71 66Q50 80 29 66Z" fill="#fb7865" stroke="#ffe0d9" strokeWidth="4"/>
      <path d="M25 42L12 27L8 14L24 19L34 33M75 42L88 27L92 14L76 19L66 33" fill="none" stroke="#fb7865" strokeLinecap="round" strokeWidth="8"/>
      <path d="M34 67L24 77M45 69L42 80M66 67L76 77M55 69L58 80" stroke="#ffd1c7" strokeLinecap="round" strokeWidth="5"/>
      <circle cx="40" cy="45" r="4" fill="#172033"/><circle cx="60" cy="45" r="4" fill="#172033"/>
    </>}
  </svg>;
}
