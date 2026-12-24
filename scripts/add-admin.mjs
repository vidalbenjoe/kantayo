// Makes an admin in the local database. The password is typed here and goes to
// the local sign-in service only. Hosted projects: see docs/admin.md.
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { loadEnvFile } from "node:process";

const [email, option] = process.argv.slice(2);
if (!email?.includes("@") || (option && option !== "--reset-second-step")) {
  console.error("Usage: pnpm admin:add <email address> [--reset-second-step]");
  process.exit(1);
}

const quoted = (text) => `'${text.replaceAll("'", "''")}'`;
function sql(statement) {
  const { status, stdout, stderr } = spawnSync(
    "docker",
    [
      ...["exec", "-i", "supabase_db_kantayo", "psql", "-U", "postgres"],
      ...["-qAt", "-1", "-v", "ON_ERROR_STOP=1"],
    ],
    { input: statement, encoding: "utf8" },
  );
  if (status === 0) return stdout.trim();
  console.error(stderr || "The local database is not running: pnpm db:start");
  process.exit(1);
}
const user = `(select id from auth.users where email = lower(${quoted(email)}))`;

if (option) {
  sql(`delete from auth.mfa_factors where user_id = ${user}`);
  sql(`delete from auth.sessions where user_id = ${user}`);
  console.log("Signed out everywhere. The next sign-in sets up a new app.");
  process.exit(0);
}

function askPassword(question) {
  return new Promise((resolve) => {
    const input = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    // Shows nothing of what is typed.
    input._writeToOutput = (text) => {
      if (text.includes(question)) process.stdout.write(question);
    };
    input.question(question, (answer) => {
      input.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

if (sql(`select ${user} is null`) === "t") {
  loadEnvFile(".env.local");
  const password = await askPassword("New password, 12 characters or more: ");
  const answer = await fetch(`${process.env.SUPABASE_URL}/auth/v1/signup`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    },
    body: JSON.stringify({ email, password }),
  });
  if (!answer.ok) {
    const { msg } = await answer.json().catch(() => ({}));
    console.error(msg ?? "The account could not be made.");
    process.exit(1);
  }
}
sql(`insert into public.app_admins (user_id, role) values (${user}, 'admin')
  on conflict (user_id) do update set role = 'admin'`);
console.log(`${email} is an admin. Sign in at /admin.`);
