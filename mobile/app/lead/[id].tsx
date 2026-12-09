import { useSyncRefreshControl } from "@/components/Sync";
import type { VisitOrigin } from "@/lib/visit-origin";
import { useState, useMemo } from "react";
import { useBrand } from "@/theme/CompanyContext";
import type { BrandColors } from "@/theme";
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView, ActivityIndicator, Linking, Alert, Platform } from "react-native";
import * as Clipboard from "expo-clipboard";
import DateTimePicker from "@react-native-community/datetimepicker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  getLeadDetail,
  getLeadContacts,
  updateLead,
  addLeadContact,
  updateLeadContact,
  logOrMergeVisit,
  findTodaysVisitId,
  findTodaysPendingVisitId,
  scheduleReturnVisit,
  archiveLead,
  unarchiveLead,
  type LeadDetail,
  type LeadContact,
  type LeadActivitySummary,
  type LeadEditPatch,
  type ContactEditPatch,
  type ContactType,
} from "@/lib/leads";

interface EditState {
  businessName: string;
  phone: string;
  whatsapp: string;
  address: string;
  city: string;
  state: string;
  zipCode: string;
  website: string;
}

function toEditState(lead: LeadDetail): EditState {
  return {
    businessName: lead.businessName ?? "",
    phone: lead.phone ?? "",
    whatsapp: lead.whatsapp ?? "",
    address: lead.address ?? "",
    city: lead.city ?? "",
    state: lead.state ?? "",
    zipCode: lead.zipCode ?? "",
    website: lead.website ?? "",
  };
}

/** Only the fields that actually changed vs. the loaded lead — a partial PATCH. */
function diffPatch(lead: LeadDetail, edit: EditState): LeadEditPatch {
  const patch: LeadEditPatch = {};
  const orig = toEditState(lead);
  (Object.keys(edit) as (keyof EditState)[]).forEach((key) => {
    if (edit[key].trim() !== orig[key].trim()) patch[key] = edit[key].trim();
  });
  return patch;
}

function digits(s: string): string {
  return s.replace(/\D/g, "");
}

/** `tel:` needs the leading "+" to be recognized as an international number — stripping it
 *  (like wa.me's digits-only format wants) makes iOS silently fail to place the call. Phones
 *  are stored E.164 (+55...) so the "+" is normally there; preserved if present, omitted only
 *  for genuinely local/malformed numbers that never had one. */
function telHref(raw: string): string {
  return `tel:${raw.trim().startsWith("+") ? "+" : ""}${digits(raw)}`;
}

function contactsKey(id: string) {
  return ["lead-contacts", id];
}

export default function LeadDetailScreen() {
  const refreshControl = useSyncRefreshControl();
  const c = useBrand();
  const styles = useMemo(() => makeStyles(c), [c]);
  const { id: rawId } = useLocalSearchParams<{ id: string | string[] }>();
  const router = useRouter();
  const id = Array.isArray(rawId) ? rawId[0] : rawId;
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState<EditState | null>(null);
  const [addingContact, setAddingContact] = useState(false);
  const [loggingVisit, setLoggingVisit] = useState(false);
  const [visitNotes, setVisitNotes] = useState("");
  const [visitContactType, setVisitContactType] = useState<ContactType | "">("");

  const detailQuery = useQuery({ queryKey: ["lead-detail", id], queryFn: () => getLeadDetail(id) });
  const contactsQuery = useQuery({ queryKey: ["lead-contacts", id], queryFn: () => getLeadContacts(id) });

  const saveMutation = useMutation({
    mutationFn: (patch: LeadEditPatch) => updateLead(id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-detail", id] });
      setEditing(false);
      setEdit(null);
    },
    onError: () => Alert.alert("Erro", "Não foi possível salvar. Tente novamente."),
  });

  const [visitOrigin, setVisitOrigin] = useState<VisitOrigin>("door_to_door");

  // "Agendar retorno": books a pending physical_visit so the lead shows up on the chosen day's visit list.
  const defaultReturnAt = () => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(19, 0, 0, 0); // many fight academies only open at class time, in the evening
    return d;
  };
  const [schedulingReturn, setSchedulingReturn] = useState(false);
  const [returnAt, setReturnAt] = useState<Date>(defaultReturnAt);
  const [returnNote, setReturnNote] = useState("");
  const [returnOrigin, setReturnOrigin] = useState<VisitOrigin>("door_to_door");

  function setReturnDay(offsetDays: number) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    d.setHours(returnAt.getHours(), returnAt.getMinutes(), 0, 0);
    setReturnAt(d);
  }

  const returnMutation = useMutation({
    mutationFn: (vars: { businessName: string }) => scheduleReturnVisit(id, vars.businessName, returnAt, returnNote, returnOrigin),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["lead-detail", id] });
      queryClient.invalidateQueries({ queryKey: ["today-scheduled-visits"] });
      queryClient.invalidateQueries({ queryKey: ["scheduled-visits-for-day"] });
      queryClient.invalidateQueries({ queryKey: ["overdue-visits"] });
      setSchedulingReturn(false);
      setReturnNote("");
      setReturnOrigin("door_to_door");
      setReturnAt(defaultReturnAt());
      Alert.alert("Retorno agendado", "Ele vai aparecer nas Visitas do dia escolhido.");
    },
    onError: () => Alert.alert("Erro", "Não foi possível agendar o retorno. Tente novamente."),
  });

  const [archiveAfterVisit, setArchiveAfterVisit] = useState(false);
  const [archiveReason, setArchiveReason] = useState("");

  const refreshVisitLists = () => {
    queryClient.invalidateQueries({ queryKey: ["lead-detail", id] });
    queryClient.invalidateQueries({ queryKey: ["today-visits"] });
    queryClient.invalidateQueries({ queryKey: ["visits-for-day"] });
    queryClient.invalidateQueries({ queryKey: ["visit-counts"] });
    queryClient.invalidateQueries({ queryKey: ["today-scheduled-visits"] });
    queryClient.invalidateQueries({ queryKey: ["scheduled-visits-for-day"] });
  };

  const archiveMutation = useMutation({
    mutationFn: (reason: string) => archiveLead(id, reason),
    onSuccess: refreshVisitLists,
    onError: () => Alert.alert("Erro", "Não foi possível arquivar o lead. Tente novamente."),
  });
  const unarchiveMutation = useMutation({
    mutationFn: () => unarchiveLead(id),
    onSuccess: refreshVisitLists,
    onError: () => Alert.alert("Erro", "Não foi possível desarquivar o lead. Tente novamente."),
  });

  const visitMutation = useMutation({
    mutationFn: async (vars: { businessName: string; notes: string; contactType: ContactType | ""; activities: LeadActivitySummary[]; origin: VisitOrigin; archiveReason?: string }) => {
      const result = await logOrMergeVisit(id, vars.businessName, vars.notes || undefined, vars.contactType || undefined, vars.activities, vars.origin);
      // Archive only after the visit is safely saved; a failure here must not look like the visit failed.
      let archived = false;
      let archiveFailed = false;
      if (vars.archiveReason !== undefined) {
        try {
          await archiveLead(id, vars.archiveReason);
          archived = true;
        } catch {
          archiveFailed = true;
        }
      }
      return { ...result, archived, archiveFailed };
    },
    onSuccess: ({ merged, updated, closedScheduled, archived, archiveFailed }) => {
      refreshVisitLists();
      // Sem isto o card continua "pendente" na tela de Visitas do dia até um refresh manual —
      // que era exatamente o sintoma relatado.
      queryClient.invalidateQueries({ queryKey: ["today-scheduled-visits"] });
      queryClient.invalidateQueries({ queryKey: ["scheduled-visits-for-day"] });
      setLoggingVisit(false);
      setVisitNotes("");
      setVisitContactType("");
      setVisitOrigin("door_to_door");
      setArchiveAfterVisit(false);
      setArchiveReason("");
      // A visit was already logged today for this lead — the note was appended to it instead of
      // creating a second "Visita porta a porta" activity for the same day. If nothing was
      // actually filled in, don't claim a note was added — just acknowledge the existing visit.
      // closedScheduled: a visita que estava MARCADA para hoje foi concluída, em vez de nascer
      // uma segunda atividade ao lado dela. Vale dizer isso explicitamente, porque é o que
      // explica o card sair de "pendente" na lista de visitas do dia.
      Alert.alert(
        merged
          ? updated
            ? "Observação adicionada"
            : "Já registrado hoje"
          : closedScheduled
            ? "Visita concluída"
            : "Visita registrada",
        (merged
          ? updated
            ? "Já havia uma visita hoje — a observação foi adicionada a ela."
            : "Você já tinha registrado uma visita aqui hoje."
          : closedScheduled
            ? "A visita que estava agendada para hoje foi marcada como concluída."
            : "A visita foi registrada com sucesso.") +
          (archived ? "\n\nO lead foi arquivado." : "") +
          (archiveFailed ? "\n\nMas não foi possível arquivar o lead — arquive pela tela do lead." : ""),
      );
    },
    onError: () => Alert.alert("Erro", "Não foi possível registrar a visita. Tente novamente."),
  });

  if (detailQuery.isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={c.text} size="large" />
      </View>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Não foi possível carregar o lead.</Text>
      </View>
    );
  }

  const lead = detailQuery.data;
  const contacts = contactsQuery.data ?? [];
  const activities = [...(lead.activities ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8);
  // Drives "Registrar visita" vs "Adicionar observação" below — a same-day revisit (e.g. came
  // back to note something forgotten) merges into today's visit instead of creating another one.
  const hasVisitToday = !!findTodaysVisitId(lead.activities ?? []);
  // A visit already booked for today keeps the origin it was booked with.
  const hasBookedVisit = !hasVisitToday && !!findTodaysPendingVisitId(lead.activities ?? []);

  function startEdit() {
    setEdit(toEditState(lead));
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setEdit(null);
  }

  function save() {
    if (!edit) return;
    if (!edit.businessName.trim()) {
      Alert.alert("Nome do negócio", "O nome do negócio não pode ficar em branco.");
      return;
    }
    const patch = diffPatch(lead, edit);
    if (Object.keys(patch).length === 0) {
      setEditing(false);
      setEdit(null);
      return;
    }
    saveMutation.mutate(patch);
  }

  const setField = <K extends keyof EditState>(key: K, value: string) =>
    setEdit((p) => (p ? { ...p, [key]: value } : p));

  return (
    <ScrollView
      refreshControl={refreshControl}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Text style={styles.name}>{lead.businessName}</Text>
      <View style={styles.badgeRow}>
        {lead.isArchived && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>🗄️ Arquivado</Text>
          </View>
        )}
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{lead.status}</Text>
        </View>
        {!!lead.quality && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>⭐ {lead.quality}</Text>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.section}>Informações</Text>
          {!editing ? (
            <Pressable onPress={startEdit} hitSlop={8}>
              <Text style={styles.editLink}>✏️ Editar</Text>
            </Pressable>
          ) : (
            <View style={styles.editActions}>
              <Pressable onPress={cancelEdit} hitSlop={8} disabled={saveMutation.isPending}>
                <Text style={styles.cancelLink}>Cancelar</Text>
              </Pressable>
              <Pressable onPress={save} hitSlop={8} disabled={saveMutation.isPending}>
                <Text style={styles.saveLink}>{saveMutation.isPending ? "Salvando…" : "💾 Salvar"}</Text>
              </Pressable>
            </View>
          )}
        </View>

        {!editing || !edit ? (
          <View style={styles.readRows}>
            <InfoRow
              label="Endereço"
              value={[lead.address, lead.city, lead.state, lead.zipCode].filter(Boolean).join(", ")}
              kind="address"
              latitude={lead.latitude}
              longitude={lead.longitude}
            />
            <InfoRow label="Telefone" value={lead.phone} kind="phone" />
            <InfoRow label="WhatsApp" value={lead.whatsapp} kind="whatsapp" />
            <InfoRow label="Site" value={lead.website} kind="url" />
          </View>
        ) : (
          <View style={styles.readRows}>
            <Field label="Nome do negócio" value={edit.businessName} onChangeText={(v) => setField("businessName", v)} />
            <Field label="Endereço" value={edit.address} onChangeText={(v) => setField("address", v)} />
            <View style={styles.row}>
              <View style={styles.grow}>
                <Field label="Cidade" value={edit.city} onChangeText={(v) => setField("city", v)} />
              </View>
              <View style={styles.uf}>
                <Field label="UF" value={edit.state} onChangeText={(v) => setField("state", v)} autoCapitalize="characters" maxLength={2} />
              </View>
            </View>
            <Field label="CEP" value={edit.zipCode} onChangeText={(v) => setField("zipCode", v)} keyboardType="numbers-and-punctuation" />
            <Field label="Telefone" value={edit.phone} onChangeText={(v) => setField("phone", v)} keyboardType="phone-pad" />
            <Field label="WhatsApp" value={edit.whatsapp} onChangeText={(v) => setField("whatsapp", v)} keyboardType="phone-pad" />
            <Field label="Site" value={edit.website} onChangeText={(v) => setField("website", v)} autoCapitalize="none" keyboardType="url" />
          </View>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.section}>Contatos ({contacts.length})</Text>
          {!addingContact && (
            <Pressable onPress={() => setAddingContact(true)} hitSlop={8}>
              <Text style={styles.editLink}>+ Novo contato</Text>
            </Pressable>
          )}
        </View>
        {contactsQuery.isLoading && <ActivityIndicator color={c.text} style={{ marginTop: 8 }} />}
        {contactsQuery.isError && <Text style={styles.errorText}>Não foi possível carregar os contatos.</Text>}
        {!contactsQuery.isLoading && !contactsQuery.isError && contacts.length === 0 && !addingContact && (
          <Text style={styles.empty}>Nenhum contato registrado.</Text>
        )}
        {contacts.map((c) => (
          <ContactRow key={c.id} leadId={id} contact={c} queryClient={queryClient} />
        ))}
        {addingContact && <NewContactForm leadId={id} queryClient={queryClient} onDone={() => setAddingContact(false)} />}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.section}>Visita</Text>
          {!loggingVisit && (
            <Pressable onPress={() => setLoggingVisit(true)} hitSlop={8}>
              <Text style={styles.editLink}>{hasVisitToday ? "✏️ Adicionar observação" : "📍 Registrar visita"}</Text>
            </Pressable>
          )}
        </View>
        {!loggingVisit ? (
          <Text style={styles.empty}>
            {hasVisitToday
              ? "Já tem uma visita registrada hoje — toque acima para adicionar mais alguma observação a ela."
              : hasBookedVisit
                ? "Há uma visita agendada para hoje — registrar conclui ela."
                : "Registre a visita porta a porta e o que foi conversado."}
          </Text>
        ) : (
          <View style={styles.readRows}>
            <Field
              label={hasVisitToday ? "O que você quer adicionar" : "O que conversamos / pontos de interesse"}
              value={visitNotes}
              onChangeText={setVisitNotes}
              placeholder="Anote os pontos que o cliente se interessou"
              multiline
            />
            {!hasVisitToday && !hasBookedVisit && (
              <View style={styles.chipsRow}>
                <Chip label="Porta a porta" active={visitOrigin === "door_to_door"} onPress={() => setVisitOrigin("door_to_door")} />
                <Chip label="Retorno" active={visitOrigin === "return_visit"} onPress={() => setVisitOrigin("return_visit")} />
              </View>
            )}
            <View style={styles.chipsRow}>
              <Chip
                label="Decisor"
                active={visitContactType === "decisor"}
                onPress={() => setVisitContactType(visitContactType === "decisor" ? "" : "decisor")}
              />
              <Chip
                label="Atendente"
                active={visitContactType === "gatekeeper"}
                onPress={() => setVisitContactType(visitContactType === "gatekeeper" ? "" : "gatekeeper")}
              />
            </View>
            {!lead.isArchived && (
              <>
                <View style={styles.chipsRow}>
                  <Chip label="🗄️ Arquivar este lead" active={archiveAfterVisit} onPress={() => setArchiveAfterVisit((v) => !v)} />
                </View>
                {archiveAfterVisit && (
                  <>
                    <View style={styles.chipsRow}>
                      {["Sem interesse", "Não é cliente potencial", "Fechou / encerrou"].map((r) => (
                        <Chip key={r} label={r} active={archiveReason === r} onPress={() => setArchiveReason(r)} />
                      ))}
                    </View>
                    <Field label="Motivo do arquivamento" value={archiveReason} onChangeText={setArchiveReason} placeholder="Opcional" />
                  </>
                )}
              </>
            )}
            <View style={styles.editActions}>
              <Pressable
                onPress={() => {
                  setLoggingVisit(false);
                  setVisitNotes("");
                  setVisitContactType("");
                  setArchiveAfterVisit(false);
                  setArchiveReason("");
                }}
                hitSlop={8}
                disabled={visitMutation.isPending}
              >
                <Text style={styles.cancelLink}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() =>
                  visitMutation.mutate({ businessName: lead.businessName, notes: visitNotes, contactType: visitContactType, activities: lead.activities ?? [], origin: visitOrigin, archiveReason: archiveAfterVisit ? archiveReason : undefined })
                }
                hitSlop={8}
                disabled={visitMutation.isPending}
              >
                <Text style={styles.saveLink}>
                  {visitMutation.isPending ? "Salvando…" : hasVisitToday ? "💾 Adicionar" : "💾 Salvar visita"}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.section}>Retorno</Text>
          {!schedulingReturn && (
            <Pressable onPress={() => setSchedulingReturn(true)} hitSlop={8}>
              <Text style={styles.editLink}>📅 Agendar retorno</Text>
            </Pressable>
          )}
        </View>
        {!schedulingReturn ? (
          <Text style={styles.empty}>Estava fechado ou abre só à noite? Agende para voltar em outro dia.</Text>
        ) : (
          <View style={styles.readRows}>
            <View style={styles.chipsRow}>
              <Chip label="Amanhã" active={false} onPress={() => setReturnDay(1)} />
              <Chip label="Em 2 dias" active={false} onPress={() => setReturnDay(2)} />
              <Chip label="Em 1 semana" active={false} onPress={() => setReturnDay(7)} />
            </View>
            <Text style={styles.empty}>Quando</Text>
            {/* mode="datetime" is iOS-only (target is iPhone). */}
            <DateTimePicker
              value={returnAt}
              mode="datetime"
              display={Platform.OS === "ios" ? "compact" : "default"}
              minimumDate={new Date()}
              onChange={(_e, d) => d && setReturnAt(d)}
              themeVariant="dark"
            />
            <Field label="Motivo (opcional)" value={returnNote} onChangeText={setReturnNote} placeholder="Ex.: fechado, só abre à noite no horário das aulas" multiline />
            <View style={styles.chipsRow}>
              <Chip label="Porta a porta" active={returnOrigin === "door_to_door"} onPress={() => setReturnOrigin("door_to_door")} />
              <Chip label="Retorno" active={returnOrigin === "return_visit"} onPress={() => setReturnOrigin("return_visit")} />
            </View>
            <View style={styles.editActions}>
              <Pressable
                onPress={() => {
                  setSchedulingReturn(false);
                  setReturnNote("");
                  setReturnAt(defaultReturnAt());
                }}
                hitSlop={8}
                disabled={returnMutation.isPending}
              >
                <Text style={styles.cancelLink}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  if (returnAt.getTime() <= Date.now()) {
                    Alert.alert("Retorno", "Escolha uma data/hora futura.");
                    return;
                  }
                  returnMutation.mutate({ businessName: lead.businessName });
                }}
                hitSlop={8}
                disabled={returnMutation.isPending}
              >
                <Text style={styles.saveLink}>{returnMutation.isPending ? "Salvando…" : "💾 Agendar"}</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.section}>Arquivo</Text>
          {lead.isArchived ? (
            <Pressable
              hitSlop={8}
              disabled={unarchiveMutation.isPending}
              onPress={() =>
                Alert.alert("Desarquivar lead", "Ele volta para a lista de leads ativos.", [
                  { text: "Cancelar", style: "cancel" },
                  { text: "Desarquivar", onPress: () => unarchiveMutation.mutate() },
                ])
              }
            >
              <Text style={styles.editLink}>♻️ Desarquivar</Text>
            </Pressable>
          ) : (
            <Pressable
              hitSlop={8}
              disabled={archiveMutation.isPending}
              onPress={() =>
                Alert.prompt(
                  "Arquivar lead",
                  "Motivo (opcional) — ex.: não é cliente potencial",
                  [
                    { text: "Cancelar", style: "cancel" },
                    { text: "Arquivar", onPress: (v?: string) => archiveMutation.mutate(v ?? "") },
                  ],
                  "plain-text",
                )
              }
            >
              <Text style={styles.editLink}>🗄️ Arquivar</Text>
            </Pressable>
          )}
        </View>
        {lead.isArchived && !!lead.archivedReason && <Text style={styles.empty}>Motivo: {lead.archivedReason}</Text>}
      </View>

      <View style={styles.card}>
        <Text style={styles.section}>Atividades recentes</Text>
        {activities.length === 0 && <Text style={styles.empty}>Nenhuma atividade registrada.</Text>}
        {activities.map((a) => (
          <Pressable
            key={a.id}
            style={({ pressed }) => [styles.activityRow, pressed && styles.activityRowPressed]}
            onPress={() => router.push(`/activity/${a.id}`)}
          >
            <View style={styles.activityRowInner}>
              <View style={styles.activityRowText}>
                <Text style={styles.activitySubject}>{a.subject}</Text>
                <Text style={styles.activityMeta}>
                  {a.type} · {new Date(a.createdAt).toLocaleDateString("pt-BR")}
                  {a.completedAt ? " · concluída" : ""}
                </Text>
              </View>
              <Text style={styles.activityChevron}>›</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

type InfoKind = "text" | "phone" | "whatsapp" | "url" | "address";

/** label/value row with a copy action, plus a kind-specific quick action (call, open WhatsApp,
 *  open site, navigate with Waze) — mirrors the tel:/wa.me actions already on each contact row
 *  below. */
function InfoRow({
  label,
  value,
  kind = "text",
  latitude,
  longitude,
}: {
  label: string;
  value: string | null | undefined;
  kind?: InfoKind;
  latitude?: number | null;
  longitude?: number | null;
}) {
  const c = useBrand();
  const styles = useMemo(() => makeStyles(c), [c]);
  const [copied, setCopied] = useState(false);
  const hasValue = !!(value && value.trim());
  const trimmed = hasValue ? value!.trim() : "";

  async function copy() {
    if (!hasValue) return;
    await Clipboard.setStringAsync(trimmed);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  function openPrimary() {
    if (!hasValue) return;
    if (kind === "phone") Linking.openURL(telHref(trimmed));
    else if (kind === "whatsapp") Linking.openURL(`https://wa.me/${digits(trimmed)}`);
    // Only bare domains get "https://" prepended — an already-explicit scheme (ftp:, mailto:, ...)
    // is left as-is instead of getting "https://" wrongly stacked in front of it.
    else if (kind === "url") Linking.openURL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
    // Prefer coordinates (already captured for this lead) over the address text — more precise
    // and works even for a business without a clean, geocodable street address. The universal
    // waze.com/ul link works whether or not Waze is installed (falls back to app-store/web).
    else if (kind === "address") {
      const url =
        latitude != null && longitude != null
          ? `https://waze.com/ul?ll=${latitude},${longitude}&navigate=yes`
          : `https://waze.com/ul?q=${encodeURIComponent(trimmed)}&navigate=yes`;
      Linking.openURL(url);
    }
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.infoValueRow}>
        <Text style={styles.value}>{hasValue ? trimmed : "—"}</Text>
        {hasValue && (
          <View style={styles.infoActions}>
            <Pressable onPress={copy} hitSlop={8}>
              <Text style={styles.actionIcon}>{copied ? "✅" : "📋"}</Text>
            </Pressable>
            {kind === "phone" && (
              <Pressable onPress={openPrimary} hitSlop={8}>
                <Text style={styles.actionIcon}>📞</Text>
              </Pressable>
            )}
            {kind === "whatsapp" && (
              <Pressable onPress={openPrimary} hitSlop={8}>
                <Text style={styles.actionIcon}>💬</Text>
              </Pressable>
            )}
            {kind === "url" && (
              <Pressable onPress={openPrimary} hitSlop={8}>
                <Text style={styles.actionIcon}>🌐</Text>
              </Pressable>
            )}
            {kind === "address" && (
              <Pressable onPress={openPrimary} hitSlop={8}>
                <Text style={styles.actionIcon}>🚗</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

interface ContactEditState {
  name: string;
  role: string;
  phone: string;
  whatsapp: string;
}

function toContactEditState(contact: LeadContact): ContactEditState {
  return {
    name: contact.name ?? "",
    role: contact.role ?? "",
    phone: contact.phone ?? "",
    whatsapp: contact.whatsapp ?? "",
  };
}

function ContactRow({ leadId, contact, queryClient }: { leadId: string; contact: LeadContact; queryClient: QueryClient }) {
  const c = useBrand();
  const styles = useMemo(() => makeStyles(c), [c]);
  const [editing, setEditing] = useState(false);
  const [edit, setEdit] = useState<ContactEditState>(() => toContactEditState(contact));

  const mutation = useMutation({
    mutationFn: (patch: ContactEditPatch) => updateLeadContact(leadId, contact.id, patch),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: contactsKey(leadId) });
      setEditing(false);
    },
    onError: () => Alert.alert("Erro", "Não foi possível salvar o contato. Tente novamente."),
  });

  function startEdit() {
    setEdit(toContactEditState(contact));
    setEditing(true);
  }

  function save() {
    if (!edit.name.trim()) {
      Alert.alert("Nome", "O nome do contato não pode ficar em branco.");
      return;
    }
    const orig = toContactEditState(contact);
    const patch: ContactEditPatch = {};
    (Object.keys(edit) as (keyof ContactEditState)[]).forEach((key) => {
      if (edit[key].trim() !== orig[key].trim()) patch[key] = edit[key].trim();
    });
    if (Object.keys(patch).length === 0) {
      setEditing(false);
      return;
    }
    mutation.mutate(patch);
  }

  if (editing) {
    return (
      <View style={styles.contactEditBlock}>
        <Field label="Nome" value={edit.name} onChangeText={(v) => setEdit((p) => ({ ...p, name: v }))} />
        <Field label="Cargo" value={edit.role} onChangeText={(v) => setEdit((p) => ({ ...p, role: v }))} />
        <Field label="Telefone" value={edit.phone} onChangeText={(v) => setEdit((p) => ({ ...p, phone: v }))} keyboardType="phone-pad" />
        <Field label="WhatsApp" value={edit.whatsapp} onChangeText={(v) => setEdit((p) => ({ ...p, whatsapp: v }))} keyboardType="phone-pad" />
        <View style={styles.editActions}>
          <Pressable onPress={() => setEditing(false)} hitSlop={8} disabled={mutation.isPending}>
            <Text style={styles.cancelLink}>Cancelar</Text>
          </Pressable>
          <Pressable onPress={save} hitSlop={8} disabled={mutation.isPending}>
            <Text style={styles.saveLink}>{mutation.isPending ? "Salvando…" : "💾 Salvar"}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.contactRow}>
      <View style={styles.grow}>
        <Text style={styles.contactName}>
          {contact.name}
          {contact.isPrimary ? " ⭐" : ""}
        </Text>
        {!!contact.role && <Text style={styles.contactRole}>{contact.role}</Text>}
      </View>
      <View style={styles.contactActions}>
        {!!contact.phone && (
          <Pressable onPress={() => Linking.openURL(telHref(contact.phone!))} hitSlop={8}>
            <Text style={styles.actionIcon}>📞</Text>
          </Pressable>
        )}
        {!!contact.whatsapp && (
          <Pressable onPress={() => Linking.openURL(`https://wa.me/${digits(contact.whatsapp!)}`)} hitSlop={8}>
            <Text style={styles.actionIcon}>💬</Text>
          </Pressable>
        )}
        <Pressable onPress={startEdit} hitSlop={8}>
          <Text style={styles.actionIcon}>✏️</Text>
        </Pressable>
      </View>
    </View>
  );
}

function NewContactForm({ leadId, queryClient, onDone }: { leadId: string; queryClient: QueryClient; onDone: () => void }) {
  const c = useBrand();
  const styles = useMemo(() => makeStyles(c), [c]);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");

  const mutation = useMutation({
    mutationFn: () => addLeadContact(leadId, { name, role, phone, whatsapp }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: contactsKey(leadId) });
      onDone();
    },
    onError: () => Alert.alert("Erro", "Não foi possível criar o contato. Tente novamente."),
  });

  function save() {
    if (!name.trim()) {
      Alert.alert("Nome", "Informe o nome do contato.");
      return;
    }
    mutation.mutate();
  }

  return (
    <View style={styles.contactEditBlock}>
      <Field label="Nome" value={name} onChangeText={setName} placeholder="Nome do contato" />
      <Field label="Cargo" value={role} onChangeText={setRole} />
      <Field label="Telefone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field label="WhatsApp" value={whatsapp} onChangeText={setWhatsapp} keyboardType="phone-pad" />
      <View style={styles.editActions}>
        <Pressable onPress={onDone} hitSlop={8} disabled={mutation.isPending}>
          <Text style={styles.cancelLink}>Cancelar</Text>
        </Pressable>
        <Pressable onPress={save} hitSlop={8} disabled={mutation.isPending}>
          <Text style={styles.saveLink}>{mutation.isPending ? "Salvando…" : "💾 Salvar contato"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const c = useBrand();
  const styles = useMemo(() => makeStyles(c), [c]);
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipOn]}>
      <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function Field({ label, multiline, ...props }: { label: string; multiline?: boolean } & React.ComponentProps<typeof TextInput>) {
  const c = useBrand();
  const styles = useMemo(() => makeStyles(c), [c]);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={c.textFaint}
        style={[styles.input, multiline && styles.multiline]}
        multiline={multiline}
        {...props}
      />
    </View>
  );
}

const makeStyles = (c: BrandColors) => StyleSheet.create({
  container: { padding: 20, gap: 14 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.bg },
  errorText: { color: "#f2a5a5" },
  name: { color: "#fff", fontSize: 22, fontWeight: "700" },
  badgeRow: { flexDirection: "row", gap: 8 },
  badge: { backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 },
  badgeText: { color: c.text, fontSize: 12, fontWeight: "600" },
  card: { backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 16, padding: 16, gap: 10 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  section: { color: c.textBright, fontSize: 13, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.5 },
  editLink: { color: c.text, fontWeight: "600", fontSize: 13 },
  editActions: { flexDirection: "row", gap: 16 },
  cancelLink: { color: c.textFaint, fontWeight: "600", fontSize: 13 },
  saveLink: { color: "#7ee0a0", fontWeight: "700", fontSize: 13 },
  readRows: { gap: 10 },
  field: { gap: 4 },
  label: { color: c.textMuted, fontSize: 13 },
  value: { color: "#fff", fontSize: 15, flex: 1 },
  infoValueRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  infoActions: { flexDirection: "row", gap: 12 },
  input: { backgroundColor: c.bg, borderColor: c.border, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: "#fff", fontSize: 15 },
  multiline: { minHeight: 80, textAlignVertical: "top" },
  row: { flexDirection: "row", gap: 10 },
  grow: { flex: 1 },
  uf: { width: 80 },
  empty: { color: c.textFaint, fontSize: 13 },
  contactRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border },
  contactName: { color: "#fff", fontSize: 15, fontWeight: "600" },
  contactRole: { color: c.textMuted, fontSize: 12, marginTop: 2 },
  contactActions: { flexDirection: "row", gap: 14 },
  actionIcon: { fontSize: 20 },
  contactEditBlock: { gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: c.border },
  chipsRow: { flexDirection: "row", gap: 8 },
  chip: { borderColor: c.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipOn: { backgroundColor: c.accent, borderColor: c.accent },
  chipText: { color: c.text, fontWeight: "600", fontSize: 13 },
  chipTextOn: { color: "#fff" },
  activityRowPressed: { opacity: 0.6 },
  activityRowInner: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  activityRowText: { flex: 1 },
  activityChevron: { color: c.textFaint2, fontSize: 20 },
  activityRow: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.border },
  activitySubject: { color: "#fff", fontSize: 14 },
  activityMeta: { color: c.textFaint, fontSize: 12, marginTop: 2, textTransform: "capitalize" },
});
