import type { SeasonTemplate, TplDriver, TplRace, TplTeam } from "./types";

/** Compact source data for 2010–2023, expanded into SeasonTemplates below. */
const C: Record<string, [string, string, string]> = {
  bhr: ["Bahrain Grand Prix", "Bahrain International Circuit", "BH"], aus: ["Australian Grand Prix", "Albert Park", "AU"],
  mal: ["Malaysian Grand Prix", "Sepang International Circuit", "MY"], chn: ["Chinese Grand Prix", "Shanghai International Circuit", "CN"],
  esp: ["Spanish Grand Prix", "Circuit de Barcelona-Catalunya", "ES"], mon: ["Monaco Grand Prix", "Circuit de Monaco", "MC"],
  tur: ["Turkish Grand Prix", "Istanbul Park", "TR"], can: ["Canadian Grand Prix", "Circuit Gilles Villeneuve", "CA"],
  eur: ["European Grand Prix", "Valencia Street Circuit", "ES"], eub: ["European Grand Prix", "Baku City Circuit", "AZ"],
  gbr: ["British Grand Prix", "Silverstone", "GB"], ger: ["German Grand Prix", "Hockenheimring", "DE"], nur: ["German Grand Prix", "Nürburgring", "DE"],
  hun: ["Hungarian Grand Prix", "Hungaroring", "HU"], bel: ["Belgian Grand Prix", "Spa-Francorchamps", "BE"], ita: ["Italian Grand Prix", "Monza", "IT"],
  sin: ["Singapore Grand Prix", "Marina Bay Street Circuit", "SG"], jpn: ["Japanese Grand Prix", "Suzuka", "JP"], kor: ["Korean Grand Prix", "Korea International Circuit", "KR"],
  ind: ["Indian Grand Prix", "Buddh International Circuit", "IN"], bra: ["Brazilian Grand Prix", "Interlagos", "BR"], sao: ["São Paulo Grand Prix", "Interlagos", "BR"],
  abu: ["Abu Dhabi Grand Prix", "Yas Marina Circuit", "AE"], usa: ["United States Grand Prix", "Circuit of the Americas", "US"],
  rus: ["Russian Grand Prix", "Sochi Autodrom", "RU"], mex: ["Mexican Grand Prix", "Autódromo Hermanos Rodríguez", "MX"], mxc: ["Mexico City Grand Prix", "Autódromo Hermanos Rodríguez", "MX"],
  aze: ["Azerbaijan Grand Prix", "Baku City Circuit", "AZ"], fra: ["French Grand Prix", "Circuit Paul Ricard", "FR"], aut: ["Austrian Grand Prix", "Red Bull Ring", "AT"],
  sty: ["Styrian Grand Prix", "Red Bull Ring", "AT"], "70a": ["70th Anniversary Grand Prix", "Silverstone", "GB"], tus: ["Tuscan Grand Prix", "Mugello", "IT"],
  eif: ["Eifel Grand Prix", "Nürburgring", "DE"], por: ["Portuguese Grand Prix", "Algarve International Circuit", "PT"], emi: ["Emilia Romagna Grand Prix", "Imola", "IT"],
  sak: ["Sakhir Grand Prix", "Bahrain Outer Circuit", "BH"], ned: ["Dutch Grand Prix", "Zandvoort", "NL"], qat: ["Qatar Grand Prix", "Lusail International Circuit", "QA"],
  sau: ["Saudi Arabian Grand Prix", "Jeddah Corniche Circuit", "SA"], mia: ["Miami Grand Prix", "Miami International Autodrome", "US"], lvg: ["Las Vegas Grand Prix", "Las Vegas Strip Circuit", "US"],
};

const COL: Record<string, string> = {
  redbull: "oklch(0.45 0.12 265)", mclaren: "oklch(0.72 0.18 50)", ferrari: "oklch(0.6 0.23 27)", mercedes: "oklch(0.78 0.12 180)",
  renault: "oklch(0.85 0.17 95)", williams: "oklch(0.55 0.15 255)", forceindia: "oklch(0.7 0.15 140)", sauber: "oklch(0.85 0.01 0)",
  tororosso: "oklch(0.5 0.14 260)", lotusracing: "oklch(0.45 0.12 150)", lotus: "oklch(0.35 0.03 80)", caterham: "oklch(0.45 0.12 150)",
  hrt: "oklch(0.55 0.08 60)", virgin: "oklch(0.55 0.2 25)", marussia: "oklch(0.55 0.2 25)", haas: "oklch(0.8 0.005 0)",
  racingpoint: "oklch(0.75 0.15 350)", alphatauri: "oklch(0.4 0.06 260)", alfaromeo: "oklch(0.5 0.2 20)", astonmartin: "oklch(0.5 0.1 165)", alpine: "oklch(0.6 0.17 250)",
};

const R: Record<string, number> = {
  "Sebastian Vettel": 94, "Fernando Alonso": 95, "Lewis Hamilton": 96, "Jenson Button": 89, "Mark Webber": 87, "Felipe Massa": 85, "Nico Rosberg": 90,
  "Michael Schumacher": 87, "Kimi Räikkönen": 90, "Robert Kubica": 89, "Daniel Ricciardo": 90, "Max Verstappen": 97, "Charles Leclerc": 92, "Carlos Sainz": 89,
  "Valtteri Bottas": 88, "Sergio Pérez": 87, "Nico Hülkenberg": 86, "Lando Norris": 90, "George Russell": 90, "Pierre Gasly": 86, "Esteban Ocon": 85,
  "Romain Grosjean": 83, "Kevin Magnussen": 83, "Daniil Kvyat": 81, "Lance Stroll": 80, "Alexander Albon": 85, "Yuki Tsunoda": 83, "Oscar Piastri": 88,
  "Paul di Resta": 82, "Adrian Sutil": 81, "Pastor Maldonado": 79, "Jean-Éric Vergne": 81, "Jules Bianchi": 83, "Rubens Barrichello": 84,
};

type Raw = [string, string, string, string, string, string, string, string]; // id|entrant|constructor|nat|engine|principal|tier|drivers
function S(year: number, champion: string, cons: string, points: string, qualiFormat: string, raceFormat: string, teams: string, races: string, sprints = ""): SeasonTemplate {
  const sp = new Set(sprints.split(" ").filter(Boolean));
  const tt: TplTeam[] = teams.trim().split("\n").map((l) => {
    const [id, entrant, constructor, nat, engine, principal, tier, drs] = l.trim().split("|") as Raw;
    const d: TplDriver[] = drs.split(",").map((x) => { const [n, c, num] = x.split(":"); return [n, c, +num, R[n] ?? 79]; });
    return [id, entrant, constructor, nat, engine, principal, COL[id] ?? "oklch(0.7 0 0)", tier, d];
  });
  const rr: TplRace[] = races.trim().split(/\s*,\s*/).map((x) => {
    const [k, md, flag] = x.split(" ");
    const [gp, circuit, country] = C[k];
    return [gp, circuit, country, `${year}-${md}`, sp.has(k), flag === "x"];
  });
  return { year, name: `${year} Formula 1 World Championship`, points, champion, constructorChampion: cons, qualiFormat, raceFormat, teams: tt, races: rr };
}

const Q = "Knockout Q1/Q2/Q3, low fuel";
const V8 = "305 km Grand Prix, 2.4 L V8, no refuelling";
const HY = "305 km Grand Prix, 1.6 L V6 turbo hybrid";
const GE = "305 km Grand Prix, ground-effect cars, 1.6 L V6 turbo hybrid";

export const T2010 = S(2010, "Sebastian Vettel", "Red Bull", "2010s", Q, V8, `
redbull|Red Bull Racing|Red Bull|AT|Renault|Christian Horner|Dominant|Sebastian Vettel:DE:5,Mark Webber:AU:6
mclaren|Vodafone McLaren Mercedes|McLaren|GB|Mercedes|Martin Whitmarsh|Front-runner|Jenson Button:GB:1,Lewis Hamilton:GB:2
ferrari|Scuderia Ferrari Marlboro|Ferrari|IT|Ferrari|Stefano Domenicali|Front-runner|Felipe Massa:BR:7,Fernando Alonso:ES:8
mercedes|Mercedes GP Petronas|Mercedes|DE|Mercedes|Ross Brawn|Upper midfield|Michael Schumacher:DE:3,Nico Rosberg:DE:4
renault|Renault F1 Team|Renault|FR|Renault|Eric Boullier|Upper midfield|Robert Kubica:PL:11,Vitaly Petrov:RU:12
williams|AT&T Williams|Williams|GB|Cosworth|Frank Williams|Midfield|Rubens Barrichello:BR:9,Nico Hülkenberg:DE:10
forceindia|Force India F1 Team|Force India|IN|Mercedes|Vijay Mallya|Midfield|Adrian Sutil:DE:14,Vitantonio Liuzzi:IT:15
sauber|BMW Sauber F1 Team|Sauber|CH|Ferrari|Peter Sauber|Lower midfield|Pedro de la Rosa:ES:22,Kamui Kobayashi:JP:23
tororosso|Scuderia Toro Rosso|Toro Rosso|IT|Ferrari|Franz Tost|Lower midfield|Sébastien Buemi:CH:16,Jaime Alguersuari:ES:17
lotusracing|Lotus Racing|Lotus|MY|Cosworth|Tony Fernandes|Backmarker|Jarno Trulli:IT:18,Heikki Kovalainen:FI:19
hrt|Hispania Racing F1 Team|HRT|ES|Cosworth|Colin Kolles|Backmarker|Karun Chandhok:IN:20,Bruno Senna:BR:21
virgin|Virgin Racing|Virgin|GB|Cosworth|John Booth|Backmarker|Timo Glock:DE:24,Lucas di Grassi:BR:25`,
  "bhr 03-14, aus 03-28, mal 04-04, chn 04-18, esp 05-09, mon 05-16, tur 05-30, can 06-13, eur 06-27, gbr 07-11, ger 07-25, hun 08-01, bel 08-29, ita 09-12, sin 09-26, jpn 10-10, kor 10-24, bra 11-07, abu 11-14");

export const T2011 = S(2011, "Sebastian Vettel", "Red Bull", "2010s", Q, V8 + ", DRS and KERS", `
redbull|Red Bull Racing|Red Bull|AT|Renault|Christian Horner|Dominant|Sebastian Vettel:DE:1,Mark Webber:AU:2
mclaren|Vodafone McLaren Mercedes|McLaren|GB|Mercedes|Martin Whitmarsh|Front-runner|Lewis Hamilton:GB:3,Jenson Button:GB:4
ferrari|Scuderia Ferrari Marlboro|Ferrari|IT|Ferrari|Stefano Domenicali|Front-runner|Fernando Alonso:ES:5,Felipe Massa:BR:6
mercedes|Mercedes GP Petronas|Mercedes|DE|Mercedes|Ross Brawn|Upper midfield|Michael Schumacher:DE:7,Nico Rosberg:DE:8
renault|Lotus Renault GP|Renault|GB|Renault|Eric Boullier|Upper midfield|Nick Heidfeld:DE:9,Vitaly Petrov:RU:10
williams|AT&T Williams|Williams|GB|Cosworth|Frank Williams|Lower midfield|Rubens Barrichello:BR:11,Pastor Maldonado:VE:12
forceindia|Force India F1 Team|Force India|IN|Mercedes|Vijay Mallya|Midfield|Adrian Sutil:DE:14,Paul di Resta:GB:15
sauber|Sauber F1 Team|Sauber|CH|Ferrari|Peter Sauber|Midfield|Kamui Kobayashi:JP:16,Sergio Pérez:MX:17
tororosso|Scuderia Toro Rosso|Toro Rosso|IT|Ferrari|Franz Tost|Lower midfield|Sébastien Buemi:CH:18,Jaime Alguersuari:ES:19
lotusracing|Team Lotus|Lotus|MY|Renault|Tony Fernandes|Backmarker|Heikki Kovalainen:FI:20,Jarno Trulli:IT:21
hrt|Hispania Racing F1 Team|HRT|ES|Cosworth|Colin Kolles|Backmarker|Narain Karthikeyan:IN:22,Vitantonio Liuzzi:IT:23
virgin|Marussia Virgin Racing|Virgin|GB|Cosworth|John Booth|Backmarker|Timo Glock:DE:24,Jérôme d'Ambrosio:BE:25`,
  "aus 03-27, mal 04-10, chn 04-17, tur 05-08, esp 05-22, mon 05-29, can 06-12, eur 06-26, gbr 07-10, nur 07-24, hun 07-31, bel 08-28, ita 09-11, sin 09-25, jpn 10-09, kor 10-16, ind 10-30, abu 11-13, bra 11-27");

export const T2012 = S(2012, "Sebastian Vettel", "Red Bull", "2010s", Q, V8 + ", DRS and KERS", `
redbull|Red Bull Racing|Red Bull|AT|Renault|Christian Horner|Front-runner|Sebastian Vettel:DE:1,Mark Webber:AU:2
mclaren|Vodafone McLaren Mercedes|McLaren|GB|Mercedes|Martin Whitmarsh|Front-runner|Jenson Button:GB:3,Lewis Hamilton:GB:4
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Stefano Domenicali|Front-runner|Fernando Alonso:ES:5,Felipe Massa:BR:6
mercedes|Mercedes AMG Petronas F1 Team|Mercedes|DE|Mercedes|Ross Brawn|Upper midfield|Michael Schumacher:DE:7,Nico Rosberg:DE:8
lotus|Lotus F1 Team|Lotus|GB|Renault|Eric Boullier|Upper midfield|Kimi Räikkönen:FI:9,Romain Grosjean:FR:10
forceindia|Sahara Force India F1 Team|Force India|IN|Mercedes|Vijay Mallya|Midfield|Paul di Resta:GB:11,Nico Hülkenberg:DE:12
sauber|Sauber F1 Team|Sauber|CH|Ferrari|Peter Sauber|Midfield|Kamui Kobayashi:JP:14,Sergio Pérez:MX:15
tororosso|Scuderia Toro Rosso|Toro Rosso|IT|Ferrari|Franz Tost|Lower midfield|Daniel Ricciardo:AU:16,Jean-Éric Vergne:FR:17
williams|Williams F1 Team|Williams|GB|Renault|Frank Williams|Midfield|Pastor Maldonado:VE:18,Bruno Senna:BR:19
caterham|Caterham F1 Team|Caterham|MY|Renault|Tony Fernandes|Backmarker|Heikki Kovalainen:FI:20,Vitaly Petrov:RU:21
hrt|HRT F1 Team|HRT|ES|Cosworth|Luis Pérez-Sala|Backmarker|Pedro de la Rosa:ES:22,Narain Karthikeyan:IN:23
marussia|Marussia F1 Team|Marussia|RU|Cosworth|John Booth|Backmarker|Timo Glock:DE:24,Charles Pic:FR:25`,
  "aus 03-18, mal 03-25, chn 04-15, bhr 04-22, esp 05-13, mon 05-27, can 06-10, eur 06-24, gbr 07-08, ger 07-22, hun 07-29, bel 09-02, ita 09-09, sin 09-23, jpn 10-07, kor 10-14, ind 10-28, abu 11-04, usa 11-18, bra 11-25");

export const T2013 = S(2013, "Sebastian Vettel", "Red Bull", "2010s", Q, V8 + ", DRS and KERS", `
redbull|Infiniti Red Bull Racing|Red Bull|AT|Renault|Christian Horner|Dominant|Sebastian Vettel:DE:1,Mark Webber:AU:2
mercedes|Mercedes AMG Petronas F1 Team|Mercedes|DE|Mercedes|Ross Brawn|Front-runner|Nico Rosberg:DE:9,Lewis Hamilton:GB:10
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Stefano Domenicali|Front-runner|Fernando Alonso:ES:3,Felipe Massa:BR:4
lotus|Lotus F1 Team|Lotus|GB|Renault|Eric Boullier|Upper midfield|Kimi Räikkönen:FI:7,Romain Grosjean:FR:8
mclaren|Vodafone McLaren Mercedes|McLaren|GB|Mercedes|Martin Whitmarsh|Midfield|Jenson Button:GB:5,Sergio Pérez:MX:6
forceindia|Sahara Force India F1 Team|Force India|IN|Mercedes|Vijay Mallya|Midfield|Paul di Resta:GB:14,Adrian Sutil:DE:15
sauber|Sauber F1 Team|Sauber|CH|Ferrari|Monisha Kaltenborn|Midfield|Nico Hülkenberg:DE:11,Esteban Gutiérrez:MX:12
tororosso|Scuderia Toro Rosso|Toro Rosso|IT|Ferrari|Franz Tost|Lower midfield|Jean-Éric Vergne:FR:18,Daniel Ricciardo:AU:19
williams|Williams F1 Team|Williams|GB|Renault|Frank Williams|Lower midfield|Pastor Maldonado:VE:16,Valtteri Bottas:FI:17
marussia|Marussia F1 Team|Marussia|RU|Cosworth|John Booth|Backmarker|Jules Bianchi:FR:22,Max Chilton:GB:23
caterham|Caterham F1 Team|Caterham|MY|Renault|Cyril Abiteboul|Backmarker|Charles Pic:FR:20,Giedo van der Garde:NL:21`,
  "aus 03-17, mal 03-24, chn 04-14, bhr 04-21, esp 05-12, mon 05-26, can 06-09, gbr 06-30, nur 07-07, hun 07-28, bel 08-25, ita 09-08, sin 09-22, kor 10-06, jpn 10-13, ind 10-27, abu 11-03, usa 11-17, bra 11-24");

export const T2014 = S(2014, "Lewis Hamilton", "Mercedes", "2010s", Q, HY + " (double points finale)", `
mercedes|Mercedes AMG Petronas F1 Team|Mercedes|DE|Mercedes|Toto Wolff|Dominant|Lewis Hamilton:GB:44,Nico Rosberg:DE:6
redbull|Infiniti Red Bull Racing|Red Bull|AT|Renault|Christian Horner|Front-runner|Sebastian Vettel:DE:1,Daniel Ricciardo:AU:3
williams|Williams Martini Racing|Williams|GB|Mercedes|Frank Williams|Upper midfield|Felipe Massa:BR:19,Valtteri Bottas:FI:77
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Marco Mattiacci|Upper midfield|Fernando Alonso:ES:14,Kimi Räikkönen:FI:7
mclaren|McLaren Mercedes|McLaren|GB|Mercedes|Éric Boullier|Midfield|Jenson Button:GB:22,Kevin Magnussen:DK:20
forceindia|Sahara Force India F1 Team|Force India|IN|Mercedes|Vijay Mallya|Midfield|Nico Hülkenberg:DE:27,Sergio Pérez:MX:11
tororosso|Scuderia Toro Rosso|Toro Rosso|IT|Renault|Franz Tost|Lower midfield|Jean-Éric Vergne:FR:25,Daniil Kvyat:RU:26
lotus|Lotus F1 Team|Lotus|GB|Renault|Gérard Lopez|Lower midfield|Romain Grosjean:FR:8,Pastor Maldonado:VE:13
marussia|Marussia F1 Team|Marussia|RU|Ferrari|John Booth|Backmarker|Jules Bianchi:FR:17,Max Chilton:GB:4
sauber|Sauber F1 Team|Sauber|CH|Ferrari|Monisha Kaltenborn|Backmarker|Adrian Sutil:DE:99,Esteban Gutiérrez:MX:21
caterham|Caterham F1 Team|Caterham|MY|Renault|Cyril Abiteboul|Backmarker|Kamui Kobayashi:JP:10,Marcus Ericsson:SE:9`,
  "aus 03-16, mal 03-30, bhr 04-06, chn 04-20, esp 05-11, mon 05-25, can 06-08, aut 06-22, gbr 07-06, ger 07-20, hun 07-27, bel 08-24, ita 09-07, sin 09-21, jpn 10-05, rus 10-12, usa 11-02, bra 11-09, abu 11-23");

export const T2015 = S(2015, "Lewis Hamilton", "Mercedes", "2010s", Q, HY, `
mercedes|Mercedes AMG Petronas F1 Team|Mercedes|DE|Mercedes|Toto Wolff|Dominant|Lewis Hamilton:GB:44,Nico Rosberg:DE:6
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Maurizio Arrivabene|Front-runner|Sebastian Vettel:DE:5,Kimi Räikkönen:FI:7
williams|Williams Martini Racing|Williams|GB|Mercedes|Frank Williams|Upper midfield|Felipe Massa:BR:19,Valtteri Bottas:FI:77
redbull|Infiniti Red Bull Racing|Red Bull|AT|Renault|Christian Horner|Midfield|Daniel Ricciardo:AU:3,Daniil Kvyat:RU:26
forceindia|Sahara Force India F1 Team|Force India|IN|Mercedes|Vijay Mallya|Midfield|Nico Hülkenberg:DE:27,Sergio Pérez:MX:11
lotus|Lotus F1 Team|Lotus|GB|Mercedes|Gérard Lopez|Midfield|Romain Grosjean:FR:8,Pastor Maldonado:VE:13
tororosso|Scuderia Toro Rosso|Toro Rosso|IT|Renault|Franz Tost|Lower midfield|Max Verstappen:NL:33,Carlos Sainz:ES:55
sauber|Sauber F1 Team|Sauber|CH|Ferrari|Monisha Kaltenborn|Lower midfield|Marcus Ericsson:SE:9,Felipe Nasr:BR:12
mclaren|McLaren Honda|McLaren|GB|Honda|Éric Boullier|Backmarker|Fernando Alonso:ES:14,Jenson Button:GB:22
marussia|Manor Marussia F1 Team|Marussia|GB|Ferrari|John Booth|Backmarker|Will Stevens:GB:28,Roberto Merhi:ES:98`,
  "aus 03-15, mal 03-29, chn 04-12, bhr 04-19, esp 05-10, mon 05-24, can 06-07, aut 06-21, gbr 07-05, hun 07-26, bel 08-23, ita 09-06, sin 09-20, jpn 09-27, rus 10-11, usa 10-25, mex 11-01, bra 11-15, abu 11-29");

export const T2016 = S(2016, "Nico Rosberg", "Mercedes", "2010s", Q, HY, `
mercedes|Mercedes AMG Petronas F1 Team|Mercedes|DE|Mercedes|Toto Wolff|Dominant|Lewis Hamilton:GB:44,Nico Rosberg:DE:6
redbull|Red Bull Racing|Red Bull|AT|TAG Heuer|Christian Horner|Front-runner|Daniel Ricciardo:AU:3,Daniil Kvyat:RU:26
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Maurizio Arrivabene|Front-runner|Sebastian Vettel:DE:5,Kimi Räikkönen:FI:7
forceindia|Sahara Force India F1 Team|Force India|IN|Mercedes|Vijay Mallya|Upper midfield|Nico Hülkenberg:DE:27,Sergio Pérez:MX:11
williams|Williams Martini Racing|Williams|GB|Mercedes|Frank Williams|Midfield|Felipe Massa:BR:19,Valtteri Bottas:FI:77
mclaren|McLaren Honda|McLaren|GB|Honda|Éric Boullier|Midfield|Fernando Alonso:ES:14,Jenson Button:GB:22
tororosso|Scuderia Toro Rosso|Toro Rosso|IT|Ferrari|Franz Tost|Lower midfield|Max Verstappen:NL:33,Carlos Sainz:ES:55
haas|Haas F1 Team|Haas|US|Ferrari|Guenther Steiner|Lower midfield|Romain Grosjean:FR:8,Esteban Gutiérrez:MX:21
renault|Renault Sport F1 Team|Renault|FR|Renault|Frédéric Vasseur|Backmarker|Kevin Magnussen:DK:20,Jolyon Palmer:GB:30
sauber|Sauber F1 Team|Sauber|CH|Ferrari|Monisha Kaltenborn|Backmarker|Marcus Ericsson:SE:9,Felipe Nasr:BR:12
marussia|Manor Racing MRT|Manor|GB|Mercedes|Dave Ryan|Backmarker|Pascal Wehrlein:DE:94,Rio Haryanto:ID:88`,
  "aus 03-20, bhr 04-03, chn 04-17, rus 05-01, esp 05-15, mon 05-29, can 06-12, eub 06-19, aut 07-03, gbr 07-10, hun 07-24, ger 07-31, bel 08-28, ita 09-04, sin 09-18, mal 10-02, jpn 10-09, usa 10-23, mex 10-30, bra 11-13, abu 11-27");
T2016.extraDrivers = [["Esteban Ocon", "FR", 31, 85]];
T2016.transfers = [["Max Verstappen", "redbull", 5], ["Daniil Kvyat", "tororosso", 5], ["Rio Haryanto", null, 13], ["Esteban Ocon", "marussia", 13]];

export const T2017 = S(2017, "Lewis Hamilton", "Mercedes", "2010s", Q, HY + ", wider cars", `
mercedes|Mercedes AMG Petronas Motorsport|Mercedes|DE|Mercedes|Toto Wolff|Dominant|Lewis Hamilton:GB:44,Valtteri Bottas:FI:77
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Maurizio Arrivabene|Front-runner|Sebastian Vettel:DE:5,Kimi Räikkönen:FI:7
redbull|Red Bull Racing|Red Bull|AT|TAG Heuer|Christian Horner|Front-runner|Daniel Ricciardo:AU:3,Max Verstappen:NL:33
forceindia|Sahara Force India F1 Team|Force India|IN|Mercedes|Vijay Mallya|Upper midfield|Sergio Pérez:MX:11,Esteban Ocon:FR:31
williams|Williams Martini Racing|Williams|GB|Mercedes|Claire Williams|Midfield|Felipe Massa:BR:19,Lance Stroll:CA:18
renault|Renault Sport F1 Team|Renault|FR|Renault|Cyril Abiteboul|Midfield|Nico Hülkenberg:DE:27,Jolyon Palmer:GB:30
tororosso|Scuderia Toro Rosso|Toro Rosso|IT|Renault|Franz Tost|Lower midfield|Daniil Kvyat:RU:26,Carlos Sainz:ES:55
haas|Haas F1 Team|Haas|US|Ferrari|Guenther Steiner|Lower midfield|Romain Grosjean:FR:8,Kevin Magnussen:DK:20
mclaren|McLaren Honda|McLaren|GB|Honda|Éric Boullier|Backmarker|Fernando Alonso:ES:14,Stoffel Vandoorne:BE:2
sauber|Sauber F1 Team|Sauber|CH|Ferrari|Frédéric Vasseur|Backmarker|Marcus Ericsson:SE:9,Pascal Wehrlein:DE:94`,
  "aus 03-26, chn 04-09, bhr 04-16, rus 04-30, esp 05-14, mon 05-28, can 06-11, aze 06-25, aut 07-09, gbr 07-16, hun 07-30, bel 08-27, ita 09-03, sin 09-17, mal 10-01, jpn 10-08, usa 10-22, mex 10-29, bra 11-12, abu 11-26");

export const T2018 = S(2018, "Lewis Hamilton", "Mercedes", "2010s", Q, HY + ", halo introduced", `
mercedes|Mercedes AMG Petronas Motorsport|Mercedes|DE|Mercedes|Toto Wolff|Dominant|Lewis Hamilton:GB:44,Valtteri Bottas:FI:77
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Maurizio Arrivabene|Dominant|Sebastian Vettel:DE:5,Kimi Räikkönen:FI:7
redbull|Aston Martin Red Bull Racing|Red Bull|AT|TAG Heuer|Christian Horner|Front-runner|Daniel Ricciardo:AU:3,Max Verstappen:NL:33
renault|Renault Sport F1 Team|Renault|FR|Renault|Cyril Abiteboul|Upper midfield|Nico Hülkenberg:DE:27,Carlos Sainz:ES:55
haas|Haas F1 Team|Haas|US|Ferrari|Guenther Steiner|Upper midfield|Romain Grosjean:FR:8,Kevin Magnussen:DK:20
mclaren|McLaren F1 Team|McLaren|GB|Renault|Zak Brown|Midfield|Fernando Alonso:ES:14,Stoffel Vandoorne:BE:2
forceindia|Force India / Racing Point Force India|Force India|IN|Mercedes|Otmar Szafnauer|Midfield|Sergio Pérez:MX:11,Esteban Ocon:FR:31
sauber|Alfa Romeo Sauber F1 Team|Sauber|CH|Ferrari|Frédéric Vasseur|Lower midfield|Marcus Ericsson:SE:9,Charles Leclerc:MC:16
tororosso|Red Bull Toro Rosso Honda|Toro Rosso|IT|Honda|Franz Tost|Lower midfield|Pierre Gasly:FR:10,Brendon Hartley:NZ:28
williams|Williams Martini Racing|Williams|GB|Mercedes|Claire Williams|Backmarker|Lance Stroll:CA:18,Sergey Sirotkin:RU:35`,
  "aus 03-25, bhr 04-08, chn 04-15, aze 04-29, esp 05-13, mon 05-27, can 06-10, fra 06-24, aut 07-01, gbr 07-08, ger 07-22, hun 07-29, bel 08-26, ita 09-02, sin 09-16, rus 09-30, jpn 10-07, usa 10-21, mex 10-28, bra 11-11, abu 11-25");

export const T2019 = S(2019, "Lewis Hamilton", "Mercedes", "Modern F1", Q, HY + ", fastest-lap point", `
mercedes|Mercedes AMG Petronas Motorsport|Mercedes|DE|Mercedes|Toto Wolff|Dominant|Lewis Hamilton:GB:44,Valtteri Bottas:FI:77
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Mattia Binotto|Front-runner|Sebastian Vettel:DE:5,Charles Leclerc:MC:16
redbull|Aston Martin Red Bull Racing|Red Bull|AT|Honda|Christian Horner|Front-runner|Pierre Gasly:FR:10,Max Verstappen:NL:33
mclaren|McLaren F1 Team|McLaren|GB|Renault|Andreas Seidl|Upper midfield|Carlos Sainz:ES:55,Lando Norris:GB:4
renault|Renault F1 Team|Renault|FR|Renault|Cyril Abiteboul|Midfield|Daniel Ricciardo:AU:3,Nico Hülkenberg:DE:27
tororosso|Red Bull Toro Rosso Honda|Toro Rosso|IT|Honda|Franz Tost|Midfield|Daniil Kvyat:RU:26,Alexander Albon:TH:23
racingpoint|SportPesa Racing Point F1 Team|Racing Point|GB|Mercedes|Otmar Szafnauer|Midfield|Sergio Pérez:MX:11,Lance Stroll:CA:18
alfaromeo|Alfa Romeo Racing|Alfa Romeo|CH|Ferrari|Frédéric Vasseur|Lower midfield|Kimi Räikkönen:FI:7,Antonio Giovinazzi:IT:99
haas|Rich Energy Haas F1 Team|Haas|US|Ferrari|Guenther Steiner|Lower midfield|Romain Grosjean:FR:8,Kevin Magnussen:DK:20
williams|ROKiT Williams Racing|Williams|GB|Mercedes|Claire Williams|Backmarker|George Russell:GB:63,Robert Kubica:PL:88`,
  "aus 03-17, bhr 03-31, chn 04-14, aze 04-28, esp 05-12, mon 05-26, can 06-09, fra 06-23, aut 06-30, gbr 07-14, ger 07-28, hun 08-04, bel 09-01, ita 09-08, sin 09-22, rus 09-29, jpn 10-13, mex 10-27, usa 11-03, bra 11-17, abu 12-01");
T2019.transfers = [["Pierre Gasly", "tororosso", 13], ["Alexander Albon", "redbull", 13]];

export const T2020 = S(2020, "Lewis Hamilton", "Mercedes", "Modern F1", Q, HY + ", pandemic calendar", `
mercedes|Mercedes-AMG Petronas F1 Team|Mercedes|DE|Mercedes|Toto Wolff|Dominant|Lewis Hamilton:GB:44,Valtteri Bottas:FI:77
redbull|Aston Martin Red Bull Racing|Red Bull|AT|Honda|Christian Horner|Front-runner|Max Verstappen:NL:33,Alexander Albon:TH:23
mclaren|McLaren F1 Team|McLaren|GB|Renault|Andreas Seidl|Upper midfield|Carlos Sainz:ES:55,Lando Norris:GB:4
racingpoint|BWT Racing Point F1 Team|Racing Point|GB|Mercedes|Otmar Szafnauer|Upper midfield|Sergio Pérez:MX:11,Lance Stroll:CA:18
renault|Renault DP World F1 Team|Renault|FR|Renault|Cyril Abiteboul|Midfield|Daniel Ricciardo:AU:3,Esteban Ocon:FR:31
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Mattia Binotto|Midfield|Sebastian Vettel:DE:5,Charles Leclerc:MC:16
alphatauri|Scuderia AlphaTauri Honda|AlphaTauri|IT|Honda|Franz Tost|Midfield|Pierre Gasly:FR:10,Daniil Kvyat:RU:26
alfaromeo|Alfa Romeo Racing ORLEN|Alfa Romeo|CH|Ferrari|Frédéric Vasseur|Backmarker|Kimi Räikkönen:FI:7,Antonio Giovinazzi:IT:99
haas|Haas F1 Team|Haas|US|Ferrari|Guenther Steiner|Backmarker|Romain Grosjean:FR:8,Kevin Magnussen:DK:20
williams|Williams Racing|Williams|GB|Mercedes|Simon Roberts|Backmarker|George Russell:GB:63,Nicholas Latifi:CA:6`,
  "aut 07-05, sty 07-12, hun 07-19, gbr 08-02, 70a 08-09, esp 08-16, bel 08-30, ita 09-06, tus 09-13, rus 09-27, eif 10-11, por 10-25, emi 11-01, tur 11-15, bhr 11-29, sak 12-06, abu 12-13");

export const T2021 = S(2021, "Max Verstappen", "Mercedes", "Modern F1", Q + "; sprint qualifying at 3 rounds", HY, `
mercedes|Mercedes-AMG Petronas F1 Team|Mercedes|DE|Mercedes|Toto Wolff|Dominant|Lewis Hamilton:GB:44,Valtteri Bottas:FI:77
redbull|Red Bull Racing Honda|Red Bull|AT|Honda|Christian Horner|Dominant|Max Verstappen:NL:33,Sergio Pérez:MX:11
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Mattia Binotto|Upper midfield|Charles Leclerc:MC:16,Carlos Sainz:ES:55
mclaren|McLaren F1 Team|McLaren|GB|Mercedes|Andreas Seidl|Upper midfield|Daniel Ricciardo:AU:3,Lando Norris:GB:4
alpine|Alpine F1 Team|Alpine|FR|Renault|Davide Brivio|Midfield|Fernando Alonso:ES:14,Esteban Ocon:FR:31
alphatauri|Scuderia AlphaTauri Honda|AlphaTauri|IT|Honda|Franz Tost|Midfield|Pierre Gasly:FR:10,Yuki Tsunoda:JP:22
astonmartin|Aston Martin Cognizant F1 Team|Aston Martin|GB|Mercedes|Otmar Szafnauer|Midfield|Sebastian Vettel:DE:5,Lance Stroll:CA:18
williams|Williams Racing|Williams|GB|Mercedes|Jost Capito|Lower midfield|George Russell:GB:63,Nicholas Latifi:CA:6
alfaromeo|Alfa Romeo Racing ORLEN|Alfa Romeo|CH|Ferrari|Frédéric Vasseur|Lower midfield|Kimi Räikkönen:FI:7,Antonio Giovinazzi:IT:99
haas|Uralkali Haas F1 Team|Haas|US|Ferrari|Guenther Steiner|Backmarker|Mick Schumacher:DE:47,Nikita Mazepin:RU:9`,
  "bhr 03-28, emi 04-18, por 05-02, esp 05-09, mon 05-23, aze 06-06, fra 06-20, sty 06-27, aut 07-04, gbr 07-18, hun 08-01, bel 08-29, ned 09-05, ita 09-12, rus 09-26, tur 10-10, usa 10-24, mxc 11-07, sao 11-14, qat 11-21, sau 12-05, abu 12-12", "gbr ita sao");

export const T2022 = S(2022, "Max Verstappen", "Red Bull", "Modern F1", Q + "; sprints at 3 rounds", GE, `
redbull|Oracle Red Bull Racing|Red Bull|AT|Red Bull Powertrains|Christian Horner|Dominant|Max Verstappen:NL:1,Sergio Pérez:MX:11
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Mattia Binotto|Front-runner|Charles Leclerc:MC:16,Carlos Sainz:ES:55
mercedes|Mercedes-AMG Petronas F1 Team|Mercedes|DE|Mercedes|Toto Wolff|Front-runner|Lewis Hamilton:GB:44,George Russell:GB:63
alpine|BWT Alpine F1 Team|Alpine|FR|Renault|Otmar Szafnauer|Upper midfield|Fernando Alonso:ES:14,Esteban Ocon:FR:31
mclaren|McLaren F1 Team|McLaren|GB|Mercedes|Andreas Seidl|Upper midfield|Daniel Ricciardo:AU:3,Lando Norris:GB:4
alfaromeo|Alfa Romeo F1 Team ORLEN|Alfa Romeo|CH|Ferrari|Frédéric Vasseur|Midfield|Valtteri Bottas:FI:77,Zhou Guanyu:CN:24
astonmartin|Aston Martin Aramco Cognizant F1 Team|Aston Martin|GB|Mercedes|Mike Krack|Midfield|Sebastian Vettel:DE:5,Lance Stroll:CA:18
haas|Haas F1 Team|Haas|US|Ferrari|Guenther Steiner|Lower midfield|Kevin Magnussen:DK:20,Mick Schumacher:DE:47
alphatauri|Scuderia AlphaTauri|AlphaTauri|IT|Red Bull Powertrains|Franz Tost|Lower midfield|Pierre Gasly:FR:10,Yuki Tsunoda:JP:22
williams|Williams Racing|Williams|GB|Mercedes|Jost Capito|Backmarker|Alexander Albon:TH:23,Nicholas Latifi:CA:6`,
  "bhr 03-20, sau 03-27, aus 04-10, emi 04-24, mia 05-08, esp 05-22, mon 05-29, aze 06-12, can 06-19, gbr 07-03, aut 07-10, fra 07-24, hun 07-31, bel 08-28, ned 09-04, ita 09-11, sin 10-02, jpn 10-09, usa 10-23, mxc 10-30, sao 11-13, abu 11-20", "emi aut sao");

export const T2023 = S(2023, "Max Verstappen", "Red Bull", "Modern F1", Q + "; sprint shootout at 6 rounds", GE, `
redbull|Oracle Red Bull Racing|Red Bull|AT|Honda RBPT|Christian Horner|Dominant|Max Verstappen:NL:1,Sergio Pérez:MX:11
mercedes|Mercedes-AMG Petronas F1 Team|Mercedes|DE|Mercedes|Toto Wolff|Upper midfield|Lewis Hamilton:GB:44,George Russell:GB:63
ferrari|Scuderia Ferrari|Ferrari|IT|Ferrari|Frédéric Vasseur|Upper midfield|Charles Leclerc:MC:16,Carlos Sainz:ES:55
mclaren|McLaren F1 Team|McLaren|GB|Mercedes|Andrea Stella|Upper midfield|Lando Norris:GB:4,Oscar Piastri:AU:81
astonmartin|Aston Martin Aramco Cognizant F1 Team|Aston Martin|GB|Mercedes|Mike Krack|Upper midfield|Fernando Alonso:ES:14,Lance Stroll:CA:18
alpine|BWT Alpine F1 Team|Alpine|FR|Renault|Otmar Szafnauer|Midfield|Pierre Gasly:FR:10,Esteban Ocon:FR:31
williams|Williams Racing|Williams|GB|Mercedes|James Vowles|Lower midfield|Alexander Albon:TH:23,Logan Sargeant:US:2
alphatauri|Scuderia AlphaTauri|AlphaTauri|IT|Honda RBPT|Franz Tost|Backmarker|Nyck de Vries:NL:21,Yuki Tsunoda:JP:22
alfaromeo|Alfa Romeo F1 Team Stake|Alfa Romeo|CH|Ferrari|Alessandro Alunni Bravi|Backmarker|Valtteri Bottas:FI:77,Zhou Guanyu:CN:24
haas|MoneyGram Haas F1 Team|Haas|US|Ferrari|Guenther Steiner|Backmarker|Kevin Magnussen:DK:20,Nico Hülkenberg:DE:27`,
  "bhr 03-05, sau 03-19, aus 04-02, aze 04-30, mia 05-07, emi 05-21 x, mon 05-28, esp 06-04, can 06-18, aut 07-02, gbr 07-09, hun 07-23, bel 07-30, ned 08-27, ita 09-03, sin 09-17, jpn 09-24, qat 10-08, usa 10-22, mxc 10-29, sao 11-05, lvg 11-18, abu 11-26", "aze aut bel qat usa sao");
T2023.extraDrivers = [["Daniel Ricciardo", "AU", 3, 84]];
T2023.transfers = [["Nyck de Vries", null, 11], ["Daniel Ricciardo", "alphatauri", 11]];
