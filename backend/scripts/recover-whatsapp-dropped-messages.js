/**
 * Recovery: re-imports WhatsApp messages that the Evolution API captured but the CRM dropped
 * with "No phone match found" — typically because the CRM phone had the Brazilian 9th digit
 * (+5547999511223) while WhatsApp addressed the chat by the legacy JID (554799511223).
 * Fixed in phoneVariations; this script replays what was lost before the fix.
 *
 * Input: a JSON array exported from the Evolution database (see the SQL below).
 * Default is a DRY RUN — nothing is written unless --apply is passed.
 *
 *   # 1. export (on the server, host shell)
 *   docker exec evolution_postgres psql -U evolution -d evolution_db -At -c "SELECT json_agg(t) FROM (
 *     SELECT m.key->>'id' AS id, m.key->>'remoteJid' AS jid, m.key->>'remoteJidAlt' AS alt,
 *            (m.key->>'fromMe')::boolean AS \"fromMe\", m.\"pushName\" AS \"pushName\",
 *            m.\"messageType\" AS \"messageType\", m.message AS message, m.\"messageTimestamp\" AS ts
 *     FROM \"Message\" m JOIN \"Instance\" i ON i.id = m.\"instanceId\"
 *     WHERE i.name = 'wbdigital' AND m.key->>'remoteJid' NOT LIKE '%@g.us'
 *       AND m.\"messageTimestamp\" > extract(epoch from now() - interval '30 days')
 *     ORDER BY m.\"messageTimestamp\") t" > /tmp/evo.json
 *
 *   # 2. copy + dry run + apply
 *   docker cp /tmp/evo.json wb-crm-backend:/tmp/evo.json
 *   docker cp recover-whatsapp-dropped-messages.js wb-crm-backend:/tmp/recover.js
 *   docker exec -e NODE_PATH=/app/node_modules wb-crm-backend node /tmp/recover.js /tmp/evo.json
 *   docker exec -e NODE_PATH=/app/node_modules wb-crm-backend node /tmp/recover.js /tmp/evo.json --apply
 *
 * Idempotent: skips any messageId already in whatsapp_messages. Text messages only — media
 * without a caption is counted and skipped (its transcription flow needs the live pipeline).
 */

"use strict";

const fs = require("fs");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const file = process.argv[2];
const APPLY = process.argv.includes("--apply");
const SESSION_WINDOW_MS = 2 * 60 * 60 * 1000;
const ownerId = process.env.EVOLUTION_DEFAULT_OWNER_ID;
// The instance's own number: server alerts sent to itself are not conversations.
const SKIP_PHONES = (process.env.SKIP_PHONES ?? "5511982864581").split(",");

// Same logic as phoneVariations() in phone-matcher.service.ts (including the 9th digit).
function phoneVariations(phone) {
  const digits = phone.replace(/\D/g, "");
  const v = new Set([digits]);
  if (digits.startsWith("55") && digits.length >= 12) {
    const nat = digits.slice(2);
    v.add(nat);
    if (nat.length >= 10) v.add(nat.slice(2));
  }
  if (digits.length === 11 || digits.length === 10) v.add(digits.slice(2));
  if (!digits.startsWith("55") && digits.length >= 10) v.add("55" + digits);

  const national =
    digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
      ? digits.slice(2)
      : !digits.startsWith("55") && (digits.length === 10 || digits.length === 11)
        ? digits
        : null;
  if (national) {
    const ddd = national.slice(0, 2);
    const sub = national.slice(2);
    let other = null;
    if (sub.length === 9 && sub.startsWith("9")) other = ddd + sub.slice(1);
    else if (sub.length === 8 && /^[6-9]/.test(sub)) other = ddd + "9" + sub;
    if (other) {
      v.add(other);
      v.add("55" + other);
    }
  }
  return [...v].filter((x) => x.length >= 8);
}

async function match(phone) {
  const vars = phoneVariations(phone);
  const c = await prisma.$queryRaw`
    SELECT id FROM contacts WHERE (
      regexp_replace(COALESCE(phone,''),'[^0-9]','','g') = ANY(${vars}::text[])
      OR regexp_replace(COALESCE(whatsapp,''),'[^0-9]','','g') = ANY(${vars}::text[])) LIMIT 1`;
  if (c[0]) {
    const ok = await prisma.contact.findFirst({
      where: { id: c[0].id, OR: [{ organizationId: null }, { organization: { inOperationsAt: null } }] },
      select: { id: true },
    });
    return ok ? { contactId: c[0].id } : null;
  }
  let leadId = (
    await prisma.$queryRaw`
    SELECT id FROM leads WHERE (
      regexp_replace(COALESCE(phone,''),'[^0-9]','','g') = ANY(${vars}::text[])
      OR regexp_replace(COALESCE(phone2,''),'[^0-9]','','g') = ANY(${vars}::text[])
      OR regexp_replace(COALESCE(whatsapp,''),'[^0-9]','','g') = ANY(${vars}::text[])) LIMIT 1`
  )[0]?.id;
  if (!leadId) {
    leadId = (
      await prisma.$queryRaw`
      SELECT "leadId" FROM lead_contacts WHERE (
        regexp_replace(COALESCE(phone,''),'[^0-9]','','g') = ANY(${vars}::text[])
        OR regexp_replace(COALESCE(whatsapp,''),'[^0-9]','','g') = ANY(${vars}::text[])) LIMIT 1`
    )[0]?.leadId;
  }
  if (leadId) {
    const ok = await prisma.lead.findFirst({ where: { id: leadId, inOperationsAt: null }, select: { id: true } });
    return ok ? { leadId } : null;
  }
  const p = await prisma.$queryRaw`
    SELECT id FROM partners WHERE (
      regexp_replace(COALESCE(phone,''),'[^0-9]','','g') = ANY(${vars}::text[])
      OR regexp_replace(COALESCE(whatsapp,''),'[^0-9]','','g') = ANY(${vars}::text[])) LIMIT 1`;
  return p[0] ? { partnerId: p[0].id } : null;
}

function textOf(message) {
  if (!message) return null;
  return (
    message.conversation ??
    message.extendedTextMessage?.text ??
    message.imageMessage?.caption ??
    message.videoMessage?.caption ??
    message.documentMessage?.caption ??
    null
  );
}

function line(fromMe, pushName, text, date) {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `[${hh}:${mm}] ${fromMe ? "Você" : (pushName || "Cliente")}: ${text}`;
}

async function main() {
  if (!file) throw new Error("usage: node recover.js <evolution.json> [--apply]");
  if (!ownerId) throw new Error("EVOLUTION_DEFAULT_OWNER_ID not set in the container env");
  const rows = JSON.parse(fs.readFileSync(file, "utf8")) ?? [];
  console.log(`${APPLY ? "APPLY" : "DRY RUN"} — ${rows.length} Evolution messages in the file`);

  const stats = { exists: 0, noJid: 0, noText: 0, noMatch: 0, appended: 0, created: 0 };
  // Activity currently being filled per chat, so a run of messages lands in ONE activity.
  const open = new Map();

  for (const r of rows) {
    if (await prisma.whatsAppMessage.findUnique({ where: { messageId: r.id }, select: { id: true } })) {
      stats.exists++;
      continue;
    }
    const jid = r.jid.endsWith("@lid") ? r.alt : r.jid;
    if (!jid) { stats.noJid++; continue; }
    const text = textOf(r.message);
    if (!text) { stats.noText++; continue; }

    const phone = jid.split("@")[0].replace(/\D/g, "");
    if (SKIP_PHONES.includes(phone)) { stats.noJid++; continue; }
    const entity = await match(phone);
    if (!entity) { stats.noMatch++; continue; }

    const when = new Date(r.ts * 1000);
    const l = line(r.fromMe, r.pushName, text, when);

    // Reuse the chat's open activity, else the entity's WhatsApp activity within the window.
    let act = open.get(jid);
    if (!act || when - act.lastAt > SESSION_WINDOW_MS) {
      const found = await prisma.activity.findFirst({
        where: {
          type: "whatsapp",
          ...(entity.leadId ? { leadId: entity.leadId } : entity.contactId ? { contactId: entity.contactId } : { partnerId: entity.partnerId }),
          dueDate: { gte: new Date(when.getTime() - SESSION_WINDOW_MS), lte: when },
        },
        orderBy: { dueDate: "desc" },
      });
      act = found ? { id: found.id, description: found.description ?? "", lastAt: when, isNew: false } : null;
    }

    const label = `${when.toISOString()} ${jid} ${r.fromMe ? "→" : "←"} ${JSON.stringify(entity)} "${text.slice(0, 35).replace(/\n/g, " ")}"`;
    if (act) {
      act.description = act.description ? `${act.description}\n${l}` : l;
      act.lastAt = when;
      open.set(jid, act);
      console.log(`append  ${label}`);
      stats.appended++;
      if (APPLY) await prisma.activity.update({ where: { id: act.id }, data: { description: act.description } });
    } else {
      console.log(`create  ${label}`);
      stats.created++;
      if (APPLY) {
        const created = await prisma.activity.create({
          data: {
            ownerId,
            type: "whatsapp",
            subject: `WhatsApp — ${r.pushName || phone}`,
            description: l,
            completed: true,
            completedAt: when,
            dueDate: when,
            ...entity,
          },
        });
        act = { id: created.id, description: l, lastAt: when, isNew: true };
        open.set(jid, act);
      } else {
        open.set(jid, { id: "dry-run", description: l, lastAt: when, isNew: true });
      }
    }
    if (APPLY) {
      await prisma.whatsAppMessage.create({
        data: {
          messageId: r.id,
          remoteJid: jid,
          fromMe: r.fromMe,
          messageType: r.messageType || "conversation",
          pushName: r.pushName || null,
          text,
          timestamp: when,
          activityId: act.id,
          ownerId,
        },
      });
    }
  }
  console.log("\nSummary:", stats);
  if (!APPLY) console.log("Dry run only — re-run with --apply to write.");
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
