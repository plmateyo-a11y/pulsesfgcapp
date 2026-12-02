import type { Driver, GraphicSettings, GraphicTemplate, Race, Result, Season, Team } from "./types";
import { POINTS_PRESETS } from "./points";
import { lineup } from "./compute";

const D = (id: string, name: string, nationality: string, number: number, dob: string): Driver => ({
  id, name, code: id.toUpperCase(), nationality, number, dob, bio: "",
});

export const SEED_DRIVERS: Driver[] = [
  D("alo", "Fernando Alonso", "ES", 1, "1981-07-29"),
  D("fis", "Giancarlo Fisichella", "IT", 2, "1973-01-14"),
  D("rai", "Kimi Räikkönen", "FI", 3, "1979-10-17"),
  D("mon", "Juan Pablo Montoya", "CO", 4, "1975-09-20"),
  D("msc", "Michael Schumacher", "DE", 5, "1969-01-03"),
  D("mas", "Felipe Massa", "BR", 6, "1981-04-25"),
  D("rsc", "Ralf Schumacher", "DE", 7, "1975-06-30"),
  D("tru", "Jarno Trulli", "IT", 8, "1974-07-13"),
  D("web", "Mark Webber", "AU", 9, "1976-08-27"),
  D("ros", "Nico Rosberg", "DE", 10, "1985-06-27"),
  D("bar", "Rubens Barrichello", "BR", 11, "1972-05-23"),
  D("but", "Jenson Button", "GB", 12, "1980-01-19"),
  D("cou", "David Coulthard", "GB", 14, "1971-03-27"),
  D("kli", "Christian Klien", "AT", 15, "1983-02-07"),
  D("hei", "Nick Heidfeld", "DE", 16, "1977-05-10"),
  D("vil", "Jacques Villeneuve", "CA", 17, "1971-04-09"),
  D("mot", "Tiago Monteiro", "PT", 18, "1976-07-24"),
  D("alb", "Christijan Albers", "NL", 19, "1979-04-16"),
  D("liu", "Vitantonio Liuzzi", "IT", 20, "1980-08-06"),
  D("spe", "Scott Speed", "US", 21, "1983-01-24"),
  D("sat", "Takuma Sato", "JP", 22, "1977-01-28"),
  D("ide", "Yuji Ide", "JP", 23, "1975-01-21"),
  D("dlr", "Pedro de la Rosa", "ES", 22, "1971-02-24"),
  D("kub", "Robert Kubica", "PL", 17, "1984-12-07"),
];

const T = (id: string, name: string, constructor: string, nationality: string, engine: string, principal: string, color: string): Team => ({
  id, name, constructor, nationality, engine, principal, color,
});

export const SEED_TEAMS: Team[] = [
  T("renault", "Mild Seven Renault F1 Team", "Renault", "FR", "Renault", "Flavio Briatore", "oklch(0.82 0.16 95)"),
  T("ferrari", "Scuderia Ferrari Marlboro", "Ferrari", "IT", "Ferrari", "Jean Todt", "oklch(0.6 0.23 27)"),
  T("mclaren", "Team McLaren Mercedes", "McLaren", "GB", "Mercedes", "Ron Dennis", "oklch(0.8 0.01 260)"),
  T("honda", "Lucky Strike Honda Racing F1", "Honda", "JP", "Honda", "Nick Fry", "oklch(0.95 0 0)"),
  T("bmw", "BMW Sauber F1 Team", "BMW Sauber", "DE", "BMW", "Mario Theissen", "oklch(0.6 0.14 250)"),
  T("toyota", "Panasonic Toyota Racing", "Toyota", "JP", "Toyota", "Tsutomu Tomita", "oklch(0.65 0.2 25)"),
  T("redbull", "Red Bull Racing", "Red Bull", "AT", "Ferrari", "Christian Horner", "oklch(0.45 0.12 265)"),
  T("williams", "Williams F1 Team", "Williams", "GB", "Cosworth", "Frank Williams", "oklch(0.55 0.15 255)"),
  T("tororosso", "Scuderia Toro Rosso", "Toro Rosso", "IT", "Cosworth", "Franz Tost", "oklch(0.5 0.14 260)"),
  T("midland", "MF1 Racing", "Midland", "RU", "Toyota", "Colin Kolles", "oklch(0.55 0.18 20)"),
  T("superaguri", "Super Aguri F1", "Super Aguri", "JP", "Honda", "Aguri Suzuki", "oklch(0.9 0.01 0)"),
];

const LINEUP: [string, string | null][] = [
  ["alo", "renault"], ["fis", "renault"], ["msc", "ferrari"], ["mas", "ferrari"], ["rai", "mclaren"], ["mon", "mclaren"],
  ["but", "honda"], ["bar", "honda"], ["hei", "bmw"], ["vil", "bmw"], ["rsc", "toyota"], ["tru", "toyota"],
  ["cou", "redbull"], ["kli", "redbull"], ["web", "williams"], ["ros", "williams"], ["liu", "tororosso"], ["spe", "tororosso"],
  ["mot", "midland"], ["alb", "midland"], ["sat", "superaguri"], ["ide", "superaguri"], ["dlr", null], ["kub", null],
];

const STRENGTH: Record<string, number> = {
  renault: 1, ferrari: 1, mclaren: 2, honda: 3, bmw: 4, toyota: 4, redbull: 5, williams: 5, tororosso: 7, midland: 8, superaguri: 9,
};

// [gp, circuit, country, date, laps, known top order, dnfs, dsqs]
const CAL: [string, string, string, string, number, string[], string[], string[]][] = [
  ["Bahrain", "Bahrain International Circuit", "BH", "2006-03-12", 57, ["alo", "msc", "rai", "but", "mon", "mas"], [], []],
  ["Malaysia", "Sepang International Circuit", "MY", "2006-03-19", 56, ["fis", "alo", "but", "mon", "mas", "msc"], ["rai"], []],
  ["Australia", "Albert Park", "AU", "2006-04-02", 57, ["alo", "rai", "rsc", "fis", "hei"], ["msc", "mas", "but", "mon"], []],
  ["San Marino", "Autodromo Enzo e Dino Ferrari", "SM", "2006-04-23", 62, ["msc", "alo", "mon", "but", "rai", "mas"], [], []],
  ["Europe", "Nürburgring", "EU", "2006-05-07", 60, ["msc", "alo", "mas", "rai", "bar", "fis"], ["but"], []],
  ["Spain", "Circuit de Catalunya", "ES", "2006-05-14", 66, ["alo", "msc", "fis", "mas", "rai", "but"], [], []],
  ["Monaco", "Circuit de Monaco", "MC", "2006-05-28", 78, ["alo", "mon", "cou", "bar", "msc", "fis"], ["rai"], []],
  ["Great Britain", "Silverstone", "GB", "2006-06-11", 60, ["alo", "msc", "rai", "fis", "mas", "mon"], [], []],
  ["Canada", "Circuit Gilles Villeneuve", "CA", "2006-06-25", 70, ["alo", "msc", "rai", "fis", "mas"], ["mon", "but"], []],
  ["United States", "Indianapolis Motor Speedway", "US", "2006-07-02", 73, ["msc", "mas", "fis", "tru", "alo", "bar"], ["rai", "mon", "but", "web", "ros", "spe"], []],
  ["France", "Circuit de Nevers Magny-Cours", "FR", "2006-07-16", 70, ["msc", "alo", "mas", "rsc", "rai", "dlr"], [], []],
  ["Germany", "Hockenheimring", "DE", "2006-07-30", 67, ["msc", "mas", "rai", "but", "alo", "fis"], [], []],
  ["Hungary", "Hungaroring", "HU", "2006-08-06", 70, ["but", "dlr", "hei", "bar", "cou", "rsc", "mas", "msc"], ["alo", "rai", "fis"], ["kub"]],
  ["Turkey", "Istanbul Park", "TR", "2006-08-27", 58, ["mas", "alo", "msc", "but", "dlr", "fis"], ["rai"], []],
  ["Italy", "Autodromo Nazionale Monza", "IT", "2006-09-10", 53, ["msc", "rai", "kub", "fis", "but"], ["alo"], []],
  ["China", "Shanghai International Circuit", "CN", "2006-10-01", 56, ["msc", "alo", "fis", "but", "dlr", "bar"], [], []],
  ["Japan", "Suzuka", "JP", "2006-10-08", 53, ["alo", "fis", "mas", "rai", "but"], ["msc"], []],
  ["Brazil", "Autódromo José Carlos Pace", "BR", "2006-10-22", 71, ["mas", "alo", "but", "msc", "rai", "fis"], [], []],
];

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function build2006(): Season {
  const season: Season = {
    id: "s2006", year: 2006, name: "Alonso vs Schumacher", teamIds: SEED_TEAMS.map((t) => t.id),
    entries: LINEUP.map(([driverId, teamId]) => ({ driverId, teamId })), races: [],
    transfers: [
      { id: "t1", driverId: "mon", fromTeamId: "mclaren", toTeamId: null, effectiveRound: 11, fee: "", note: "Leaves F1 for NASCAR" },
      { id: "t2", driverId: "dlr", fromTeamId: null, toTeamId: "mclaren", effectiveRound: 11, fee: "", note: "Promoted from test role" },
      { id: "t3", driverId: "vil", fromTeamId: "bmw", toTeamId: null, effectiveRound: 13, fee: "", note: "Released mid-season" },
      { id: "t4", driverId: "kub", fromTeamId: null, toTeamId: "bmw", effectiveRound: 13, fee: "", note: "Race debut" },
    ],
    points: structuredClone(POINTS_PRESETS["2000s"]), notes: "Sample data — top results based on the real 2006 season, the rest of each field is approximated.", createdAt: Date.now(),
  };
  const rand = rng(2006);
  CAL.forEach(([name, circuit, country, date, laps, top, dnf, dsq], i) => {
    const round = i + 1;
    const field = lineup(season, round);
    const teamOf = new Map(field.map((f) => [f.driverId, f.teamId]));
    const fixed = new Set([...top, ...dnf, ...dsq]);
    const rest = field.filter((f) => !fixed.has(f.driverId))
      .map((f) => ({ id: f.driverId, k: STRENGTH[f.teamId] + rand() * 4 }))
      .sort((a, b) => a.k - b.k).map((x) => x.id);
    const extraDnf = rest.splice(rest.length - Math.floor(rand() * 3), 3);
    const order = [...top, ...rest];
    const dnfs = [...dnf, ...extraDnf];
    const gridOrder = [...order, ...dnfs, ...dsq]
      .map((id, idx) => ({ id, k: idx + (rand() - 0.5) * 6 + (STRENGTH[teamOf.get(id) ?? "midland"] ?? 6) * 0.6 }))
      .sort((a, b) => a.k - b.k).map((x) => x.id);
    const winSecs = 5200 + Math.floor(rand() * 600);
    const fmtT = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${(s % 60).toFixed(3).padStart(6, "0")}`;
    let gap = 0;
    const results: Result[] = order.map((id, idx) => {
      gap += idx === 0 ? 0 : 1 + rand() * 9;
      const lapped = idx >= 10 ? Math.min(2, Math.floor((idx - 8) / 4)) : 0;
      return {
        driverId: id, grid: gridOrder.indexOf(id) + 1, laps: laps - lapped,
        time: idx === 0 ? fmtT(winSecs + rand()) : lapped ? `+${lapped} Lap${lapped > 1 ? "s" : ""}` : `+${gap.toFixed(3)}`,
        status: "FIN", fastestLap: false, pointsOverride: null, lapsLed: idx === 0 ? Math.round(laps * 0.7) : idx === 1 ? Math.round(laps * 0.2) : 0,
      };
    });
    dnfs.forEach((id) => results.push({ driverId: id, grid: gridOrder.indexOf(id) + 1, laps: Math.floor(rand() * laps * 0.9), time: "", status: "DNF", fastestLap: false, pointsOverride: null, lapsLed: 0 }));
    dsq.forEach((id) => results.push({ driverId: id, grid: gridOrder.indexOf(id) + 1, laps, time: "", status: "DSQ", fastestLap: false, pointsOverride: null, lapsLed: 0 }));
    results[Math.floor(rand() * 3)].fastestLap = true;
    const race: Race = {
      id: `r2006-${round}`, name: `${name} Grand Prix`, circuit, country, date, sprint: false, status: "completed",
      results, sprintResults: [], quali: [], notes: "",
    };
    season.races.push(race);
  });
  return season;
}

export const DEFAULT_GRAPHIC: GraphicSettings = {
  width: 1080, height: 1350, columns: 2, bg: "#050507", shape: "#10162a", font: "Formula1 Bold",
  accent: "#e10600", gold: "#ffd60a", silver: "#d6d9de", bronze: "#e08a3c", dnf: "#ff3b30", other: "#f2f2f2",
  yearScale: 1, yearAlign: "left", rowScale: 1, logoPosition: "right", watermark: true, watermarkText: "F1 SEASON STUDIO", style: "classic", qualiFormat: "q",
};

export const SEED_TEMPLATES: GraphicTemplate[] = [
  { id: "tpl-f1", name: "F1 Official", settings: { ...DEFAULT_GRAPHIC, bg: "#15151e", shape: "#1f1f2b" } },
  { id: "tpl-retro", name: "2006 Retro", settings: { ...DEFAULT_GRAPHIC } },
  { id: "tpl-modern", name: "Modern F1", settings: { ...DEFAULT_GRAPHIC, bg: "#15151e", shape: "#1f1f2b", font: "Titillium Web", accent: "#e10600", rowScale: 0.9 } },
  { id: "tpl-broadcast", name: "Broadcast", settings: { ...DEFAULT_GRAPHIC, width: 1080, height: 1920, bg: "#000000", shape: "#0b1e3a", accent: "#00a3e0", yearScale: 1.15 } },
  { id: "tpl-minimal", name: "Minimal", settings: { ...DEFAULT_GRAPHIC, bg: "#0a0a0a", shape: "#0a0a0a", font: "JetBrains Mono", accent: "#ffffff", columns: 1, rowScale: 0.75, watermark: false } },
];
