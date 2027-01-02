import { computeSeason } from "@/lib/f1/compute";
import { declineOffer, negotiateOffer, playerTeam, seasonReview, signOffer } from "@/lib/f1/careerMarket";
import { STATUS_LABEL } from "@/lib/f1/careerDepth";
import { teamVars } from "@/lib/f1/teamIdentity";
import { useStudio } from "@/lib/f1/store";
import type { ContractOffer, Season } from "@/lib/f1/types";

type Update = (fn: (s: Season) => void) => void;

export function OfferTerms({ o }: { o: ContractOffer }) {
  return (
    <span className="num text-xs text-muted-foreground">
      €{o.salary}M / yr · {o.seasons} season{o.seasons > 1 ? "s" : ""} · {STATUS_LABEL[o.role]} · target P{o.target}{o.underContract ? " · under contract" : ""}
    </span>
  );
}

/** Current deal, how it is going, and any offers on the table for next season. */
export function ContractPanel({ season, update }: { season: Season; update: Update }) {
  const teams = useStudio((s) => s.teams);
  const c = season.driverMode!, deal = c.contract;
  const name = (id: string) => teams[id]?.constructor ?? id;
  const review = seasonReview(season);
  const started = computeSeason(season).completed > 0;
  const current = playerTeam(season);
  const open = c.offers ?? [];
  return (
    <section className="panel grid content-start gap-3 p-4 text-sm" aria-label="Contract and transfer market">
      <div className="eyebrow">Contract</div>
      {deal ? (
        <div className="grid gap-1 border-l-4 pl-3" style={{ borderColor: teams[deal.teamId]?.color }}>
          <div className="font-display text-lg uppercase">{name(current ?? deal.teamId)}</div>
          <div className="num text-xs text-muted-foreground">€{deal.salary}M / yr · {deal.seasons} season{deal.seasons > 1 ? "s" : ""} left · signed as {STATUS_LABEL[deal.role]}</div>
          <div>Target: <b>P{deal.target}</b> or better{started && <span className={review.met ? "text-emerald-400" : "text-destructive"}> · currently P{review.pos || "—"} ({review.met ? "on track" : "behind"})</span>}</div>
          {!!c.earnings && <div className="num text-xs text-muted-foreground">Career earnings so far: €{c.earnings}M</div>}
        </div>
      ) : <p className="text-muted-foreground">No contract on file.</p>}

      <div className="eyebrow mt-1">Transfer market</div>
      {c.preSigned ? (
        <div className="team-card p-3" style={teamVars(teams[c.preSigned.teamId])}>
          <div className="stat-label">Signed for next season</div>
          <div className="font-display text-lg uppercase">{name(c.preSigned.teamId)}</div>
          <OfferTerms o={c.preSigned} />
        </div>
      ) : c.seasonNumber >= c.totalSeasons ? <p className="text-muted-foreground">This is your final season.</p>
        : open.length === 0 ? <p className="text-muted-foreground">No offers on the table. They start arriving after the first third of the season; results, market value and press answers attract them.</p>
        : open.map((o) => (
          <div key={o.id} className="grid gap-1.5 border-t pt-2">
            <div className="flex items-center gap-2"><span className="team-bar" style={{ background: teams[o.teamId]?.color }} /><b>{name(o.teamId)}</b><span className="ml-auto text-xs text-muted-foreground">expires after round {o.expires}</span></div>
            <OfferTerms o={o} />
            <div className="flex flex-wrap gap-1">
              <button className="btn btn-sm btn-primary" onClick={() => confirm(`Sign for ${name(o.teamId)} next season? Your current team will know.`) && update((s) => { signOffer(s, o.id); })}>Sign</button>
              <button className="btn btn-sm" disabled={o.negotiated} onClick={() => { let res: string | null = null; update((s) => { res = negotiateOffer(s, o.id); }); if (res) alert(res === "improved" ? "They raised the salary." : res === "held" ? "They will not move." : "They withdrew the offer."); }}>{o.negotiated ? "Negotiated" : "Ask for more"}</button>
              <button className="btn btn-sm btn-ghost" onClick={() => update((s) => { declineOffer(s, o.id); })}>Decline</button>
            </div>
          </div>))}
    </section>
  );
}

export function PaddockNews({ season }: { season: Season }) {
  const teams = useStudio((s) => s.teams), drivers = useStudio((s) => s.drivers);
  const team = (id: string) => teams[id]?.constructor ?? id, driver = (id: string) => drivers[id]?.name ?? id;
  const words = (text: string) => {
    const [kind, a, b, c, d] = text.split(":");
    if (kind === "OFFER") return `${team(a)} have tabled a contract offer for next season.`;
    if (kind === "SIGNED") return `Done deal: you will drive for ${team(a)} next season.`;
    if (kind === "SWAP") return `Seat swap: ${driver(a)} moves to ${team(b)}, ${driver(c)} goes to ${team(d)} from the next round.`;
    return text;
  };
  const items = season.driverMode?.news ?? [];
  if (!items.length) return null;
  return (
    <section className="panel grid content-start gap-1 p-4 text-sm" aria-label="Paddock news">
      <div className="eyebrow">Paddock news</div>
      {items.slice(0, 8).map((n, i) => <div key={i} className="border-t pt-1.5 text-xs">{n.round > 0 && <span className="num mr-2 text-muted-foreground">R{n.round}</span>}{words(n.text)}</div>)}
    </section>
  );
}
