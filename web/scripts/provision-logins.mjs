import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";

const rosterUrl = new URL("../private/login-roster.json", import.meta.url);
const envUrl = new URL("../.env.local", import.meta.url);
const authEmailDomain = "login.noise-data-intel.invalid";

function parseEnv(text) {
  const result = new Map();
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    result.set(match[1], value);
  }
  return result;
}

async function readLocalEnv() {
  try {
    return parseEnv(await readFile(envUrl, "utf8"));
  } catch {
    return new Map();
  }
}

function readHiddenPassword() {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== "function") {
    throw new Error("Jalankan dari terminal interaktif atau set PROVISION_INITIAL_PASSWORD di environment.");
  }

  process.stdout.write("Kata sandi awal bersama: ");
  process.stdin.setRawMode(true);
  process.stdin.resume();

  return new Promise((resolve, reject) => {
    let password = "";
    const finish = (error) => {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.removeListener("data", onData);
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(password);
    };
    const onData = (chunk) => {
      for (const character of chunk.toString("utf8")) {
        if (character === "\u0003") return finish(new Error("Provisioning dibatalkan."));
        if (character === "\r" || character === "\n") return finish();
        if (character === "\u007f" || character === "\b") password = password.slice(0, -1);
        else password += character;
      }
    };
    process.stdin.on("data", onData);
  });
}

function validateRoster(roster) {
  if (!Array.isArray(roster) || roster.length === 0) throw new Error("Daftar login kosong atau formatnya salah.");
  const usernames = new Set();
  for (const person of roster) {
    const username = String(person.username ?? "").trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{1,31}$/.test(username)) throw new Error("Ada username dengan format yang tidak valid.");
    if (usernames.has(username)) throw new Error("Ada username duplikat di daftar login.");
    if (!String(person.full_name ?? "").trim()) throw new Error("Ada nama lengkap yang kosong di daftar login.");
    if (!["user", "student", "super_admin"].includes(person.role)) throw new Error("Ada role yang tidak dikenal di daftar login.");
    usernames.add(username);
  }
}

const localEnv = await readLocalEnv();
const env = (key) => process.env[key] || localEnv.get(key) || "";
const supabaseUrl = env("NEXT_PUBLIC_SUPABASE_URL");
const secretKey = env("SUPABASE_SECRET_KEY") || env("SUPABASE_SERVICE_ROLE_KEY");

if (!supabaseUrl || !secretKey) {
  throw new Error("Lengkapi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY (server-only) di .env.local.");
}
const initialPassword = process.env.PROVISION_INITIAL_PASSWORD || await readHiddenPassword();
if (initialPassword.length < 6) throw new Error("Kata sandi awal harus terdiri dari minimal 6 karakter.");

const roster = JSON.parse(await readFile(rosterUrl, "utf8"));
validateRoster(roster);

async function provisionWithAdminKey() {
  const supabase = createClient(supabaseUrl, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: existingData, error: listError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listError) throw new Error("Tidak dapat membaca akun Auth untuk provisioning.");

  const usersByEmail = new Map(existingData.users.map((user) => [user.email, user]));
  let createdCount = 0;
  let updatedCount = 0;
  let adminCount = 0;

  for (const person of roster) {
    const username = String(person.username).trim().toLowerCase();
    const fullName = String(person.full_name).trim();
    const role = person.role === "student" ? "user" : person.role;
    const email = `${username}@${authEmailDomain}`;
    const existingUser = usersByEmail.get(email);
    let user;

    if (existingUser) {
      const { data, error } = await supabase.auth.admin.updateUserById(existingUser.id, {
        user_metadata: { ...existingUser.user_metadata, username, full_name: fullName },
        app_metadata: { ...existingUser.app_metadata, role },
        email_confirm: true,
      });
      if (error || !data.user) throw new Error("Gagal menyelaraskan metadata akun yang sudah ada.");
      user = data.user;
      updatedCount += 1;
    } else {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password: initialPassword,
        email_confirm: true,
        user_metadata: { username, full_name: fullName },
      });
      if (error || !data.user) throw new Error("Gagal membuat akun Auth dari daftar login.");
      const { data: updatedData, error: metadataError } = await supabase.auth.admin.updateUserById(data.user.id, {
        app_metadata: { ...data.user.app_metadata, role },
      });
      if (metadataError || !updatedData.user) throw new Error("Akun dibuat, tetapi role tidak berhasil disetel.");
      user = updatedData.user;
      usersByEmail.set(email, user);
      createdCount += 1;
    }

    const { error: profileError } = await supabase.from("profiles").upsert({
      user_id: user.id,
      username,
      full_name: fullName,
      role,
    }, { onConflict: "user_id" });
    if (profileError) throw new Error("Akun Auth siap, tetapi profil tidak berhasil disimpan.");
    if (role === "super_admin") adminCount += 1;
  }

  return { createdCount, updatedCount, adminCount, totalCount: roster.length };
}

const result = await provisionWithAdminKey();
console.log(`Provisioning selesai: ${result.totalCount} akun (${result.createdCount} baru, ${result.updatedCount} diperbarui), ${result.adminCount} super admin.`);
console.log("Sandi tidak dicetak. Akun menggunakan username pada form masuk.");
