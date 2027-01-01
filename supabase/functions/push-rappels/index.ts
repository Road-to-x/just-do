// Just do - push-rappels (v1.12) : taches a l'heure, prochaine chose, fin de
// journee, serie, objectif, citation, bilan, minuteur et duo.
// Chaque personne choisit ce qu'elle garde (push_subs.want, lu par push_take).
// Demande supabase/v1.12-rappels-semaine-duo.sql.
// Appelee toutes les 30 secondes par pg_cron (voir supabase/rappels-cron.exemple.sql).
// Secrets a definir dans Supabase (Edge Functions > Secrets) :
//   VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT, CRON_SECRET
// SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont fournis par Supabase.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

type Row = {
  endpoint: string; p256dh: string; auth: string; lang: string;
  streak: number; fails: number;
  kind: "serie" | "soir" | "next" | "task" | "quote" | "bilan" | "voeu" | "focus" | "brk" |
    "duo-join" | "duo-done" | "duo-nudge";
  who: string | null;   // pseudo de l'autre (duo)
  n: number;            // choses encore a faire aujourd'hui
};

function message(r: Row) {
  const en = r.lang === "en";
  if (r.kind === "focus") {
    return {
      kind: "focus", title: en ? "Focus done. Take a break!" : "Focus terminé. Pause !",
      body: en ? "Well done. Breathe, stretch, drink some water." : "Bien joué. Respire, étire-toi, bois un peu d'eau.",
      tag: "justdo-pomo", url: "./#pomo",
    };
  }
  if (r.kind === "brk") {
    return {
      kind: "brk", title: en ? "Break's over. Back to work!" : "Pause finie. Au travail !",
      body: en ? "Your next focus is waiting for you." : "Ton prochain focus t'attend.",
      tag: "justdo-pomo", url: "./#pomo",
    };
  }
  if (r.kind === "voeu") {
    // le texte de l'objectif est ajouté par le téléphone (jamais stocké sur le serveur)
    return {
      kind: "voeu", title: en ? "Remember why you do it" : "Rappelle-toi pourquoi tu le fais",
      body: en ? "Today, one action counts. Open Just do." : "Aujourd'hui, une action compte. Ouvre Just do.",
      tag: "justdo-voeu", url: "./#home",
    };
  }
  // le titre des taches n'est jamais sur le serveur : le telephone le met
  // lui-meme. Ces textes servent seulement s'il ne le trouve pas.
  if (r.kind === "task") {
    return {
      kind: "task", title: en ? "It's time" : "C'est l'heure",
      body: en ? "You planned something now." : "Tu avais prévu quelque chose maintenant.",
      tag: "justdo-task", url: "./#plan",
    };
  }
  if (r.kind === "next" || r.kind === "soir") {
    const n = r.n;
    const left = en ? `${n} ${n > 1 ? "things" : "thing"} left on your list.`
      : `Il te reste ${n} ${n > 1 ? "choses" : "chose"} dans ta liste.`;
    return {
      kind: r.kind,
      title: r.kind === "next" ? (en ? "What's next" : "La suite")
        : (en ? "The day is almost over" : "La journée est bientôt finie"),
      body: n > 0 ? left : (en ? "Five minutes still count." : "Cinq minutes, ça compte encore."),
      tag: "justdo-" + r.kind, url: n > 0 ? "./#plan" : "./#home",
    };
  }
  if (r.kind === "quote") {
    // la citation vient de citations.js, sur le telephone
    return {
      kind: "quote", title: en ? "Quote of the day" : "La citation du jour",
      body: en ? "Start with five minutes." : "Commence par cinq minutes.",
      tag: "justdo-quote", url: "./#home",
    };
  }
  if (r.kind === "duo-join" || r.kind === "duo-done" || r.kind === "duo-nudge") {
    const w = r.who ?? "?";
    const T = {
      "duo-join": en ? [`${w} joined your duo`, "Both active on the same day: bonus points for both."]
        : [`${w} a rejoint ton duo`, "Une action chacun le même jour : des points en plus pour vous deux."],
      "duo-done": en ? [`${w} did their day`, "Your turn: one action and you both get the bonus."]
        : [`C'est fait pour ${w}`, "À toi : une action et vous avez le bonus tous les deux."],
      "duo-nudge": en ? [`${w} is waiting for you`, "One action before midnight keeps both streaks alive."]
        : [`${w} compte sur toi`, "Une action avant minuit protège vos deux séries."],
    }[r.kind];
    return { kind: r.kind, title: T[0], body: T[1], tag: "justdo-duo", url: "./#home" };
  }
  if (r.kind === "bilan") {
    return {
      title: en ? "Your weekly recap is ready" : "Ton bilan de la semaine est prêt",
      body: en ? "See how your week went. The weekly leaderboard starts over at midnight."
        : "Regarde ta semaine. Le classement de la semaine repart à zéro à minuit.",
      tag: "justdo-bilan", url: "./#prog",
    };
  }
  const n = r.streak;
  return {
    title: en ? `Your ${n}-day streak is waiting` : `Ta série de ${n} jours t'attend`,
    body: en ? "One action before midnight is enough: log a habit or start a focus."
      : "Une action avant minuit suffit : note une habitude ou lance un focus.",
    tag: "justdo-serie", url: "./#home",
  };
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) {
    return new Response("unauthorized", { status: 401 });
  }
  webpush.setVapidDetails(
    Deno.env.get("VAPID_SUBJECT") ?? "https://road-to-x.github.io/just-do/",
    Deno.env.get("VAPID_PUBLIC")!,
    Deno.env.get("VAPID_PRIVATE")!,
  );
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // push_take marque chaque ligne comme envoyee : deux passages qui se
  // chevauchent ne peuvent pas envoyer deux fois la meme chose.
  const { data, error } = await sb.rpc("push_take", { p_max: 150 });
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  const rows = (data ?? []) as Row[];
  let sent = 0, gone = 0, failed = 0;
  async function send(r: Row) {
    try {
      await webpush.sendNotification(
        { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
        JSON.stringify(message(r)),
        r.kind === "focus" || r.kind === "brk" ? { TTL: 300, urgency: "high" }
          : r.kind === "task" ? { TTL: 1200, urgency: "high" }
          : { TTL: 3 * 3600, urgency: "normal" },
      );
      sent++;
      if (r.fails > 0) await sb.from("push_subs").update({ fails: 0 }).eq("endpoint", r.endpoint);
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) {
        gone++;
        await sb.from("push_subs").delete().eq("endpoint", r.endpoint);
      } else {
        failed++;
        await sb.from("push_subs").update({ fails: r.fails + 1 }).eq("endpoint", r.endpoint);
      }
    }
  }
  // 15 envois en meme temps
  for (let i = 0; i < rows.length; i += 15) await Promise.all(rows.slice(i, i + 15).map(send));
  return new Response(JSON.stringify({ due: rows.length, sent, gone, failed }), {
    headers: { "Content-Type": "application/json" },
  });
});
