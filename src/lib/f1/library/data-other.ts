import type { SeasonTemplate } from "./types";

/** Legendary non-F1 seasons. Bikes/cars map onto the same team/driver model. */
export const MGP2006: SeasonTemplate = {
  series: "MotoGP", year: 2006, name: "2006 MotoGP World Championship", points: "MotoGP", champion: "Nicky Hayden", constructorChampion: "Honda",
  qualiFormat: "Two one-hour qualifying sessions, best lap sets grid", raceFormat: "~120 km race, 990cc four-strokes; Hayden beat Rossi by 5 points at Valencia",
  teams: [
    ["mgp06-repsol", "Repsol Honda Team", "Repsol Honda", "JP", "Honda", "Kazuhiko Yamano", "oklch(0.65 0.2 40)", "Dominant", [["Nicky Hayden", "US", 69, 90], ["Dani Pedrosa", "ES", 26, 89]]],
    ["mgp06-yamaha", "Camel Yamaha Team", "Yamaha", "JP", "Yamaha", "Davide Brivio", "oklch(0.6 0.14 250)", "Dominant", [["Valentino Rossi", "IT", 46, 96], ["Colin Edwards", "US", 5, 83]]],
    ["mgp06-ducati", "Ducati Marlboro Team", "Ducati", "IT", "Ducati", "Livio Suppo", "oklch(0.6 0.23 27)", "Front-runner", [["Loris Capirossi", "IT", 65, 88], ["Sete Gibernau", "ES", 15, 84]]],
    ["mgp06-gresini", "Fortuna Honda", "Gresini Honda", "IT", "Honda", "Fausto Gresini", "oklch(0.82 0.14 95)", "Front-runner", [["Marco Melandri", "IT", 33, 88], ["Toni Elías", "ES", 24, 82]]],
    ["mgp06-suzuki", "Rizla Suzuki MotoGP", "Suzuki", "JP", "Suzuki", "Paul Denning", "oklch(0.55 0.15 255)", "Midfield", [["John Hopkins", "US", 21, 84], ["Chris Vermeulen", "AU", 71, 82]]],
    ["mgp06-lcr", "Honda LCR", "LCR Honda", "MC", "Honda", "Lucio Cecchinello", "oklch(0.9 0.01 0)", "Upper midfield", [["Casey Stoner", "AU", 27, 87]]],
    ["mgp06-konica", "Konica Minolta Honda", "Konica Minolta Honda", "JP", "Honda", "Gianni Nannini", "oklch(0.55 0.12 230)", "Midfield", [["Makoto Tamada", "JP", 6, 80]]],
    ["mgp06-kawasaki", "Kawasaki Racing Team", "Kawasaki", "JP", "Kawasaki", "Harald Eckl", "oklch(0.7 0.2 140)", "Lower midfield", [["Shinya Nakano", "JP", 56, 83], ["Randy de Puniet", "FR", 17, 80]]],
    ["mgp06-tech3", "Tech 3 Yamaha", "Tech 3 Yamaha", "FR", "Yamaha", "Hervé Poncharal", "oklch(0.75 0.02 260)", "Lower midfield", [["Carlos Checa", "ES", 7, 80], ["James Ellison", "GB", 77, 72]]],
    ["mgp06-pramac", "Pramac d'Antin MotoGP", "d'Antin Ducati", "ES", "Ducati", "Luis d'Antín", "oklch(0.5 0.1 300)", "Backmarker", [["Alex Hofmann", "DE", 66, 75], ["José Luis Cardoso", "ES", 30, 70]]],
    ["mgp06-kr", "Team Roberts", "KR211V", "US", "Honda", "Kenny Roberts", "oklch(0.7 0.17 55)", "Midfield", [["Kenny Roberts Jr.", "US", 10, 82]]],
  ],
  races: [
    ["Spanish GP", "Jerez", "ES", "2006-03-26"], ["Qatar GP", "Losail", "QA", "2006-04-08"], ["Turkish GP", "Istanbul Park", "TR", "2006-04-30"],
    ["Chinese GP", "Shanghai", "CN", "2006-05-14"], ["French GP", "Le Mans", "FR", "2006-05-21"], ["Italian GP", "Mugello", "IT", "2006-06-04"],
    ["Catalan GP", "Catalunya", "ES", "2006-06-18"], ["Dutch TT", "Assen", "NL", "2006-06-24"], ["British GP", "Donington Park", "GB", "2006-07-02"],
    ["German GP", "Sachsenring", "DE", "2006-07-16"], ["United States GP", "Laguna Seca", "US", "2006-07-23"], ["Czech GP", "Brno", "CZ", "2006-08-20"],
    ["Malaysian GP", "Sepang", "MY", "2006-09-10"], ["Australian GP", "Phillip Island", "AU", "2006-09-17"], ["Japanese GP", "Motegi", "JP", "2006-09-24"],
    ["Portuguese GP", "Estoril", "PT", "2006-10-15"], ["Valencian GP", "Ricardo Tormo", "ES", "2006-10-29"],
  ],
};

export const FE2017: SeasonTemplate = {
  series: "Formula E", year: 2017, name: "2016–17 Formula E Championship", points: "Formula E", champion: "Lucas di Grassi", constructorChampion: "Renault e.dams",
  qualiFormat: "Group qualifying + Super Pole top 5", raceFormat: "~45-minute race with mandatory car swap; title settled in Montreal",
  teams: [
    ["fe17-renault", "Renault e.dams", "Renault e.dams", "FR", "Renault", "Jean-Paul Driot", "oklch(0.6 0.14 250)", "Dominant", [["Sébastien Buemi", "CH", 9, 93], ["Nicolas Prost", "FR", 8, 82]]],
    ["fe17-abt", "ABT Schaeffler Audi Sport", "ABT", "DE", "ABT Schaeffler", "Hans-Jürgen Abt", "oklch(0.8 0.02 260)", "Dominant", [["Lucas di Grassi", "BR", 11, 92], ["Daniel Abt", "DE", 66, 82]]],
    ["fe17-mahindra", "Mahindra Racing", "Mahindra", "IN", "Mahindra", "Dilbagh Gill", "oklch(0.6 0.2 25)", "Front-runner", [["Felix Rosenqvist", "SE", 19, 88], ["Nick Heidfeld", "DE", 23, 84]]],
    ["fe17-virgin", "DS Virgin Racing", "DS Virgin", "GB", "DS", "Alex Tai", "oklch(0.55 0.2 15)", "Upper midfield", [["Sam Bird", "GB", 2, 87], ["José María López", "AR", 37, 82]]],
    ["fe17-techeetah", "Techeetah", "Techeetah", "CN", "Renault", "Mark Preston", "oklch(0.7 0.15 75)", "Upper midfield", [["Jean-Éric Vergne", "FR", 25, 88], ["Ma Qinghua", "CN", 33, 70]]],
    ["fe17-jaguar", "Panasonic Jaguar Racing", "Jaguar", "GB", "Jaguar", "James Barclay", "oklch(0.45 0.05 260)", "Backmarker", [["Mitch Evans", "NZ", 20, 82], ["Adam Carroll", "GB", 47, 74]]],
    ["fe17-nio", "NextEV NIO", "NextEV NIO", "CN", "NextEV", "Gerry Hughes", "oklch(0.85 0.01 0)", "Lower midfield", [["Nelson Piquet Jr.", "BR", 1, 82], ["Oliver Turvey", "GB", 88, 80]]],
    ["fe17-andretti", "MS Amlin Andretti", "Andretti", "US", "Andretti", "Roger Griffiths", "oklch(0.6 0.13 230)", "Backmarker", [["Robin Frijns", "NL", 27, 82], ["António Félix da Costa", "PT", 28, 83]]],
    ["fe17-faraday", "Faraday Future Dragon", "Dragon", "US", "Penske", "Jay Penske", "oklch(0.5 0.12 300)", "Midfield", [["Jérôme d'Ambrosio", "BE", 7, 81], ["Loïc Duval", "FR", 6, 81]]],
    ["fe17-venturi", "Venturi Formula E", "Venturi", "MC", "Venturi", "Franck Baldet", "oklch(0.65 0.04 220)", "Lower midfield", [["Maro Engel", "DE", 5, 78], ["Stéphane Sarrazin", "FR", 4, 79]]],
  ],
  races: [
    ["Hong Kong ePrix", "Central Harbourfront", "HK", "2016-10-09"], ["Marrakesh ePrix", "Moulay El Hassan", "MA", "2016-11-12"],
    ["Buenos Aires ePrix", "Puerto Madero", "AR", "2017-02-18"], ["Mexico City ePrix", "Hermanos Rodríguez", "MX", "2017-04-01"],
    ["Monaco ePrix", "Circuit de Monaco", "MC", "2017-05-13"], ["Paris ePrix", "Les Invalides", "FR", "2017-05-20"],
    ["Berlin ePrix R1", "Tempelhof", "DE", "2017-06-10"], ["Berlin ePrix R2", "Tempelhof", "DE", "2017-06-11"],
    ["New York ePrix R1", "Red Hook", "US", "2017-07-15"], ["New York ePrix R2", "Red Hook", "US", "2017-07-16"],
    ["Montreal ePrix R1", "Montreal street circuit", "CA", "2017-07-29"], ["Montreal ePrix R2", "Montreal street circuit", "CA", "2017-07-30"],
  ],
};
