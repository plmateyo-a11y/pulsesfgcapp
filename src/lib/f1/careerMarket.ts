import { computeSeason, isRaceDone, lineup, seasonTeamIds } from "./compute";
import { ensureDepth, salaryM } from "./careerDepth";
import { driverR, teamR } from "./sim";
import { uid } from "./format";
import type { Contract, ContractOffer, DriverRatings, Season } from "./types";

/** Contracts, the in-season transfer market and AI seat swaps for the driver career. Mutates only the season it is given. */

type Rng = () => number;
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const overall = (d: DriverRatings) => (d.qualiPace + d.racePace * 2 + d.consistency) / 4;

/** Teams from strongest to weakest: the standings once three races are in, car ratings before that. */
export function teamOrder(s: Season): string[] {
  const st = computeSeason(s), ids = seasonTeamIds(s);
  const byCar = [...ids].sort((a, b) => teamR(s, b).racePace - teamR(s, a).racePace);
  if (st.completed < 3) return byCar;
  const ranked = st.teamStandings.map((t) => t.id).filter((id) => ids.includes(id));
  return [...ranked, ...byCar.filter((id) => !ranked.includes(id))];
}

const currentRound = (s: Season) => Math.max(1, s.races.reduce((n, r, i) => (isRaceDone(r) ? i + 1 : n), 0));
export const playerTeam = (s: Season) => lineup(s, currentRound(s)).find((x) => x.driverId === s.driverMode?.driverId)?.teamId ?? null;

export function news(s: Season, round: number, text: string) {
  const c = s.driverMode!;
  c.news = [{ round, text }, ...(c.news ?? [])].slice(0, 30);
}

/** The terms a team would offer: pay, role, length and the championship target. */
export function offerTerms(s: Season, teamId: string, maxSeasons?: number): Contract {
  const c = s.driverMode!, d = ensureDepth(c);
  const order = teamOrder(s), i = Math.max(0, order.indexOf(teamId)), f = order.length > 1 ? i / (order.length - 1) : 0;
  const field = lineup(s, currentRound(s));
  const mate = field.find((x) => x.teamId === teamId && x.driverId !== c.driverId);
  const gap = mate ? overall(driverR(s, c.driverId)) - overall(driverR(s, mate.driverId)) : 0;
  const role = gap >= 2 ? "n1" : gap >= -4 ? "equal" : "n2";
  const length = c.reputation >= 70 ? 3 : c.reputation >= 50 ? 2 : 1;
  const limit = maxSeasons ?? Math.max(1, c.totalSeasons - c.seasonNumber);
  return {
    teamId, role, seasons: Math.max(1, Math.min(length, limit)),
    salary: Math.max(1, Math.round(salaryM(d.marketValue) * (1.25 - 0.65 * f))),
    target: clamp(2 * i + 1 + (role === "n2" ? 2 : role === "equal" ? 1 : 0), 1, Math.max(1, field.length)),
  };
}

/** Careers started before contracts existed get one for their current seat. */
export function ensureContract(s: Season) {
  const c = s.driverMode;
  if (!c || c.contract) return;
  const teamId = playerTeam(s);
  if (teamId) c.contract = { ...offerTerms(s, teamId, c.totalSeasons), seasons: Math.max(1, Math.min(2, c.totalSeasons - c.seasonNumber + 1)) };
}

export function seasonReview(s: Season) {
  const c = s.driverMode!, st = computeSeason(s);
  const pos = st.driverStandings.findIndex((x) => x.id === c.driverId) + 1;
  const target = c.contract?.target ?? st.driverStandings.length;
  return { pos, target, met: pos > 0 && pos <= target, missedBadly: pos === 0 || pos > target + 4 };
}

/** Rival teams that would sign the player today. A good market value or a team's interest lowers the bar. */
function eligibleRivals(s: Season) {
  const c = s.driverMode!, d = ensureDepth(c), mine = playerTeam(s), order = teamOrder(s);
  const standing = c.reputation + (d.marketValue - 50) * 0.2;
  return order.filter((id, i) => id !== mine && standing + (d.interest[id] ?? 0) * 0.3 >= 85 - (i / Math.max(1, order.length - 1)) * 70);
}

/** After each race: expire old offers, maybe table a new one, and let the paddock make its own moves. */
export function marketTick(s: Season, round: number, rng: Rng) {
  const c = s.driverMode!, d = ensureDepth(c);
  const total = s.races.filter((r) => r.status !== "cancelled").length, done = s.races.filter(isRaceDone).length;
  (c.offers ?? []).filter((o) => o.expires < round).forEach(() => news(s, round, "A contract offer expired unsigned."));
  c.offers = (c.offers ?? []).filter((o) => o.expires >= round);
  if (c.seasonNumber < c.totalSeasons && !c.preSigned && done >= Math.ceil(total * 0.35) && done < total && c.offers.length < 3) {
    const rivals = eligibleRivals(s).filter((id) => !c.offers!.some((o) => o.teamId === id));
    const chance = clamp(0.18 + Math.max(0, ...Object.values(d.interest)) / 400 + (d.marketValue - 50) / 300, 0.05, 0.6);
    if (rivals.length && rng() < chance) {
      const keenest = [...rivals].sort((a, b) => (d.interest[b] ?? 0) - (d.interest[a] ?? 0));
      const teamId = (d.interest[keenest[0]] ?? 0) > 5 ? keenest[0] : rivals[Math.floor(rng() * rivals.length)];
      c.offers.push({ ...offerTerms(s, teamId), id: uid(), round, expires: round + 5 });
      news(s, round, `OFFER:${teamId}`);
    }
  }
  aiSwap(s, round, rng);
}

/**
 * At most once a season, a struggling AI driver at a stronger team trades seats with an in-form driver lower down.
 * Never touches the player, drivers with a move already booked, or line-ups for races that have been run.
 */
export function aiSwap(s: Season, round: number, rng: Rng) {
  const c = s.driverMode!;
  const total = s.races.filter((r) => r.status !== "cancelled").length, done = s.races.filter(isRaceDone).length;
  const next = round + 1;
  if (c.swapDone || next > s.races.length || done < total * 0.35 || done > total * 0.65) return false;
  if (s.races.slice(round).some(isRaceDone)) return false;
  if (rng() >= 0.2) return false;
  const st = computeSeason(s), order = teamOrder(s), field = lineup(s, next);
  const pts = (id: string) => st.drivers[id]?.points ?? 0;
  const free = (id: string) => id !== c.driverId && !s.transfers.some((t) => t.driverId === id && t.effectiveRound >= next);
  const struggling = field
    .map((f) => ({ ...f, mate: field.find((x) => x.teamId === f.teamId && x.driverId !== f.driverId)?.driverId }))
    .filter((f) => free(f.driverId) && f.mate && pts(f.mate) >= 10 && pts(f.driverId) < pts(f.mate) * 0.35)
    .sort((a, b) => pts(a.driverId) / pts(a.mate!) - pts(b.driverId) / pts(b.mate!));
  for (const low of struggling) {
    const up = field
      .filter((x) => free(x.driverId) && order.indexOf(x.teamId) > order.indexOf(low.teamId) && overall(driverR(s, x.driverId)) >= overall(driverR(s, low.driverId)) - 4)
      .sort((a, b) => pts(b.driverId) - pts(a.driverId) || overall(driverR(s, b.driverId)) - overall(driverR(s, a.driverId)))[0];
    if (!up) continue;
    const move = (driverId: string, fromTeamId: string, toTeamId: string) => s.transfers.push({ id: uid(), driverId, fromTeamId, toTeamId, effectiveRound: next, fee: "", note: "Mid-season seat swap" });
    move(up.driverId, up.teamId, low.teamId);
    move(low.driverId, low.teamId, up.teamId);
    c.swapDone = true;
    news(s, round, `SWAP:${up.driverId}:${low.teamId}:${low.driverId}:${up.teamId}`);
    return true;
  }
  return false;
}

export function signOffer(s: Season, offerId: string) {
  const c = s.driverMode!, d = ensureDepth(c), offer = c.offers?.find((o) => o.id === offerId);
  if (!offer || c.preSigned) return false;
  c.preSigned = offer; c.offers = [];
  // Your current garage knows you are leaving.
  c.teamMorale = clamp(d.teamMorale - 12); c.politics = clamp(d.politics - 0.08, -0.3, 0.3);
  news(s, currentRound(s), `SIGNED:${offer.teamId}`);
  return true;
}

export function declineOffer(s: Season, offerId: string) {
  const c = s.driverMode!, d = ensureDepth(c), offer = c.offers?.find((o) => o.id === offerId);
  if (!offer) return false;
  c.offers = c.offers!.filter((o) => o.id !== offerId);
  d.interest[offer.teamId] = Math.max(0, (d.interest[offer.teamId] ?? 0) - 15);
  c.teamMorale = clamp(d.teamMorale + 3);
  return true;
}

export type NegotiationResult = "improved" | "held" | "withdrawn" | null;
/** One counter-offer per deal. Your market value and the team's interest decide how it goes. */
export function negotiateOffer(s: Season, offerId: string, rng: Rng = Math.random): NegotiationResult {
  const c = s.driverMode!, d = ensureDepth(c), offer = c.offers?.find((o) => o.id === offerId);
  if (!offer || offer.negotiated) return null;
  offer.negotiated = true;
  if (rng() < clamp(0.35 + (d.marketValue - 50) / 100 + (d.interest[offer.teamId] ?? 0) / 300, 0.15, 0.85)) {
    offer.salary = Math.max(offer.salary + 1, Math.round(offer.salary * 1.2));
    return "improved";
  }
  if (rng() < 0.35) { c.offers = c.offers!.filter((o) => o.id !== offerId); return "withdrawn"; }
  return "held";
}

/** Settle last season's contract and apply the new one to the freshly built season `n`. */
export function applyContract(n: Season, prev: Season, offer: ContractOffer) {
  const c = n.driverMode!, old = prev.driverMode!.contract, review = seasonReview(prev);
  const d = ensureDepth(c);
  c.reputation = clamp(c.reputation + (review.met ? 4 : review.missedBadly ? -4 : -1));
  c.marketValue = clamp(d.marketValue + (review.met ? 5 : -3));
  c.earnings = (prev.driverMode!.earnings ?? 0) + (old?.salary ?? 0);
  const teamId = playerTeam(n) ?? offer.teamId;
  if (offer.underContract && old) c.contract = { ...old, teamId, seasons: Math.max(1, old.seasons - 1) };
  else {
    if (old && old.seasons > 1 && offer.teamId !== old.teamId) c.reputation = clamp(c.reputation - 4); // bought out of a running deal
    c.contract = { teamId, seasons: offer.seasons, salary: offer.salary, role: offer.role, target: offer.target };
  }
  c.status = c.contract.role;
  c.offers = []; c.preSigned = null; c.processed = []; c.swapDone = false;
  c.news = [{ round: 0, text: `${review.met ? "Target met" : "Target missed"} last season: P${review.pos || "—"} against a P${review.target} target.` }];
}
