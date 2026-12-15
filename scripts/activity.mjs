// Build the profile's activity panel from the same calendar shown on GitHub.
import { writeFile, mkdir } from "node:fs/promises";

const account = process.env.GITHUB_REPOSITORY_OWNER;
const query = `query Calendar($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
    }
  }
}`;

async function fetchCalendar() {
  const response = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + process.env.GH_TOKEN,
      "User-Agent": "profile-activity"
    },
    body: JSON.stringify({ query, variables: { login: account } }),
    signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) throw new Error("GitHub returned " + response.status);
  const {data, errors} = await response.json();
  if (errors?.length) throw new Error(errors.map(e => e.message).join(", "));
  return data.user.contributionsCollection.contributionCalendar.weeks;
}

function render(weeks) {
  const columns = weeks.slice(-26);
  const days = columns.flatMap(week => week.contributionDays);
  if (days.length < 176 || days.some(d => !Number.isInteger(d.contributionCount) || d.contributionCount < 0))
    throw new Error("Incomplete contribution calendar");
  const counts = days.map(d => d.contributionCount);
  let run = 0, longest = 0;
  for (const n of counts) {
    run = n ? run + 1 : 0;
    longest = Math.max(run, longest);
  }
  const numbers = [
    [counts.reduce((sum,n) => sum+n, 0), "Contributions"],
    [counts.filter(Boolean).length, "Active days"],
    [longest + (longest === 1 ? " day" : " days"), "Best streak"]
  ];
  const color = n => !n ? "#25304a" : n < 2 ? "#195653" : n < 4 ? "#21856d" : n < 7 ? "#3aca8d" : "#8df5bb";
  const tiles = columns.map((col,i) => col.contributionDays.map(day => {
    const row = new Date(day.date + "T00:00:00Z").getUTCDay();
    return `<rect x="${26+15*i}" y="${55+15*row}" width="12" height="12" rx="1" fill="${color(day.contributionCount)}"/>`;
  }).join("")).join("\n");
  const stats = numbers.map(([n,label],i) =>
    `<text x="461" y="${70+i*40}" fill="#d9e3f0" font-size="17">${label}</text><text x="786" y="${71+i*40}" text-anchor="end" fill="#fff3d4" font-size="23" font-weight="bold">${n}</text>`
  ).join("\n");
  const fmt = date => new Date(date+"T00:00:00Z").toLocaleDateString("en-GB",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 812 182" width="812" height="182" role="img">
<title>GitHub activity over 26 weeks</title>
<desc>${numbers.map(([n,l]) => l+" "+n).join(", ")}</desc>
<rect width="812" height="182" rx="12" fill="#141b2d"/>
<g font-family="ui-monospace,Consolas,'Liberation Mono',monospace">
<text x="24" y="33" fill="#7fe7ae" font-weight="bold" font-size="17" letter-spacing="1.8">&gt; GITHUB ACTIVITY</text>
<text x="786" y="32" fill="#adbed7" font-size="15" text-anchor="end">${fmt(days[0].date)} – ${fmt(days.at(-1).date)}</text>
${tiles}
<path d="M437 53V158 M461 88H786 M461 128H786" stroke="#304058"/>
${stats}
</g></svg>\n`;
}

const svg = render(await fetchCalendar());
await mkdir("assets", {recursive: true});
await writeFile("assets/activity.svg", svg);
console.log(svg.match(/<desc>(.*?)<\/desc>/)[1]);
