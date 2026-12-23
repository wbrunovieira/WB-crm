import { useSyncRefreshControl } from "@/components/Sync";
import { visitOriginLabel } from "@/lib/visit-origin";
import { useEffect, useRef, useState, useMemo } from "react";
import { useBrand } from "@/theme/CompanyContext";
import type { BrandColors } from "@/theme";
import { View, Text, Pressable, StyleSheet, ScrollView, ActivityIndicator, Linking, Alert, Modal, TextInput } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import MapView, { Marker, type Region } from "react-native-maps";
import { useRouter } from "expo-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { listScheduledVisitsForDay, listOverdueVisits, adiarVisita, desistirDaVisita, filtrarVisitasPorNome, resolveTodayVisitPins, type TodayScheduledVisit, type TodayVisitStatus, type TodayVisitMapPin } from "@/lib/visits";

const DEFAULT_DELTA = { latitudeDelta: 0.05, longitudeDelta: 0.05 };
const LEAD_COLOR = "#14b8a6"; // same teal the web CRM uses for physical_visit activities
const ORG_COLOR = "#f59e0b";
// A visit already handled must not look like one still to do — on the map it would otherwise
// send the rep driving somewhere they had already been.
const DONE_COLOR = "#6b7280";

/** Midnight of today + N days (local time). */
function emDiasFn(dias: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + dias);
  return d;
}

const STATUS_LABEL: Record<TodayVisitStatus, { label: string; color: string }> = {
  pending: { label: "Pendente", color: "#f59e0b" },
  done: { label: "✓ Concluída", color: "#22c55e" },
  failed: { label: "Falhou", color: "#ef4444" },
  skipped: { label: "Pulada", color: "#94a3b8" },
};

function typeIcon(type: string): string {
  return type === "meeting" ? "🤝" : "📍";
}

function dayOffsetDate(dayOffset: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + dayOffset);
  return d;
}

/** "Hoje"/"Ontem"/"Amanhã" for the adjacent days, else a short weekday + dd/mm — same labeling
 *  convention as today.tsx's day navigator, extended to also cover future days (positive
 *  dayOffset) since scheduled visits/meetings can be due tomorrow or later, unlike that
 *  screen's synced-visits history which only ever looks backward. */
function dayLabel(dayOffset: number): string {
  if (dayOffset === 0) return "Hoje";
  if (dayOffset === -1) return "Ontem";
  if (dayOffset === 1) return "Amanhã";
  return dayOffsetDate(dayOffset).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
}

function digits(s: string): string {
  return s.replace(/\D/g, "");
}

/** `tel:` needs the leading "+" to be recognized as international — same fix as lead/[id].tsx. */
function telHref(raw: string): string {
  return `tel:${raw.trim().startsWith("+") ? "+" : ""}${digits(raw)}`;
}

/** "3 pendentes · 2 concluídas" — the answer to "já fiz tudo hoje?", which a list of only the
 *  pending ones could never give (an empty list looked identical to nothing being scheduled). */
function summaryLine(visits: TodayScheduledVisit[]): string {
  const count = (s: TodayVisitStatus) => visits.filter((v) => v.status === s).length;
  const parts: string[] = [];
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  if (count("pending") > 0) parts.push(plural(count("pending"), "pendente", "pendentes"));
  if (count("done") > 0) parts.push(plural(count("done"), "concluída", "concluídas"));
  if (count("failed") > 0) parts.push(plural(count("failed"), "falhou", "falharam"));
  if (count("skipped") > 0) parts.push(plural(count("skipped"), "pulada", "puladas"));
  return parts.join(" · ");
}

function dueTime(dueDate: string | null): string | null {
  if (!dueDate) return null;
  return new Date(dueDate).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/** Everything pending on a given day, leads + organizations — list mode (default) or map mode,
 *  with a ◀ ▶ navigator to browse other days (past = overdue/already handled, future = upcoming). */
/** Um card de visita. Extraido para ser usado por DUAS listas — as do dia e as atrasadas —
 *  de modo que as duas nunca divirjam no que mostram nem nas acoes que oferecem. */
function CartaoVisita({
  visita, onSelect, onAdiar, onDesistir,
}: {
  visita: TodayScheduledVisit;
  onSelect: (v: { kind: string; entityId: string }) => void;
  onAdiar: (v: TodayScheduledVisit) => void;
  onDesistir: (v: TodayScheduledVisit) => void;
}) {
  const c = useBrand();
  const styles = useMemo(() => makeStyles(c), [c]);
  return (
          <Pressable
            key={visita.activityId}
            style={({ pressed }) => [
              styles.card,
              pressed && styles.cardPressed,
              visita.status !== "pending" && styles.cardDone,
            ]}
            onPress={() => onSelect(visita)}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>
                {typeIcon(visita.type)} {visita.name}
              </Text>
              <View style={[styles.kindBadge, visita.kind === "lead" ? styles.kindBadgeLead : styles.kindBadgeOrg]}>
                <Text style={styles.kindBadgeText}>{visita.kind === "lead" ? "Lead" : "Cliente"}</Text>
              </View>
            </View>
            <Text style={styles.cardSubject}>{visita.subject}</Text>
            {visita.visitOrigin && <Text style={styles.cardMeta}>{visitOriginLabel(visita.visitOrigin)}</Text>}
            {visita.isArchived && <Text style={styles.cardMeta}>🗄️ Lead arquivado</Text>}
            {visita.openDealsCount > 0 && (
              <Text style={styles.dealBadge}>
                💼 {visita.openDealsCount === 1 ? "Negócio em aberto" : `${visita.openDealsCount} negócios em aberto`}
              </Text>
            )}
            <View style={styles.cardMetaRow}>
              {dueTime(visita.dueDate) && <Text style={styles.cardMeta}>⏰ {dueTime(visita.dueDate)}</Text>}
              <Text style={[styles.statusText, { color: STATUS_LABEL[visita.status].color }]}>
                {STATUS_LABEL[visita.status].label}
              </Text>
            </View>
      {visita.postponedCount > 0 && (
        <Text style={styles.adiadaBadge}>adiada {visita.postponedCount}x</Text>
      )}
      {visita.status === "pending" && (
        <View style={styles.acoes}>
          <Pressable onPress={() => onAdiar(visita)} hitSlop={8} style={({ pressed }) => [styles.acaoBotao, pressed && styles.acaoPressed]}>
            <Text style={styles.acaoTexto}>Adiar</Text>
          </Pressable>
          <Pressable onPress={() => onDesistir(visita)} hitSlop={8} style={({ pressed }) => [styles.acaoBotao, pressed && styles.acaoPressed]}>
            <Text style={[styles.acaoTexto, styles.acaoDescartar]}>Não vou</Text>
          </Pressable>
        </View>
      )}
            {(visita.phone || visita.whatsapp) && (
              <View style={styles.orgActions}>
                {visita.phone && (
                  <Pressable onPress={() => Linking.openURL(telHref(visita.phone!))} hitSlop={8}>
                    <Text style={styles.orgActionIcon}>📞</Text>
                  </Pressable>
                )}
                {visita.whatsapp && (
                  <Pressable onPress={() => Linking.openURL(`https://wa.me/${digits(visita.whatsapp!)}`)} hitSlop={8}>
                    <Text style={styles.orgActionIcon}>💬</Text>
                  </Pressable>
                )}
              </View>
            )}
          </Pressable>
  );
}

export default function TodayVisitsScreen() {
  const refreshControl = useSyncRefreshControl();
  const c = useBrand();
  const styles = useMemo(() => makeStyles(c), [c]);
  const router = useRouter();
  const [mode, setMode] = useState<"list" | "map">("list");
  const [dayOffset, setDayOffset] = useState(0);
  const [gpsRegion, setGpsRegion] = useState<Region | null>(null);
  const [locating, setLocating] = useState(true);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  const visitsQuery = useQuery({
    // Same key the home hub's pill would use for today (dayOffset 0) — shares its cache.
    queryKey: dayOffset === 0 ? ["today-scheduled-visits"] : ["scheduled-visits-for-day", dayOffset],
    queryFn: () => listScheduledVisitsForDay(dayOffset),
    refetchInterval: 30_000,
  });
  const [busca, setBusca] = useState("");
  const todasVisitas = visitsQuery.data ?? [];
  const visits = filtrarVisitasPorNome(todasVisitas, busca);

  // Rede de seguranca. A lista do dia e estrita por data, entao uma visita nao feita fica no dia
  // dela e some da vista: esquecer de adiar equivalia a perder a visita. E justamente nos dias
  // corridos, quando a visita nao acontece, que ninguem para para reagendar.
  const overdueQuery = useQuery({
    queryKey: ["overdue-visits"],
    queryFn: listOverdueVisits,
    enabled: dayOffset === 0,
    refetchInterval: 60_000,
  });
  const atrasadas = dayOffset === 0 ? filtrarVisitasPorNome(overdueQuery.data ?? [], busca) : [];

  const queryClient = useQueryClient();
  // Visit being rescheduled via "Outra data..." and the date picked so far. Kept in state (not
  // `new Date()` per render) so the 30s/60s refetches don't reset the picker under the user's finger.
  const [escolhendoData, setEscolhendoData] = useState<string | null>(null);
  const [dataEscolhida, setDataEscolhida] = useState<Date>(() => emDiasFn(0));

  const recarregar = () => {
    queryClient.invalidateQueries({ queryKey: ["today-scheduled-visits"] });
    queryClient.invalidateQueries({ queryKey: ["scheduled-visits-for-day"] });
    queryClient.invalidateQueries({ queryKey: ["overdue-visits"] });
  };

  const adiar = useMutation({
    mutationFn: ({ activityId, data }: { activityId: string; data: Date }) => adiarVisita(activityId, data),
    onSuccess: recarregar,
    onError: () => Alert.alert("Erro", "Não foi possível adiar a visita. Tente novamente."),
  });
  const desistir = useMutation({
    mutationFn: (activityId: string) => desistirDaVisita(activityId),
    onSuccess: recarregar,
    onError: () => Alert.alert("Erro", "Não foi possível atualizar a visita. Tente novamente."),
  });

  const emDias = emDiasFn;

  // Alert nativo em vez de folha propria: sao poucas escolhas e ele aparece instantaneo, com o
  // aparelho na mao. A data mais provavel vem primeiro.
  const abrirAdiar = (v: TodayScheduledVisit) => {
    Alert.alert("Adiar visita", v.name, [
      { text: "Hoje", onPress: () => adiar.mutate({ activityId: v.activityId, data: emDias(0) }) },
      { text: "Amanhã", onPress: () => adiar.mutate({ activityId: v.activityId, data: emDias(1) }) },
      { text: "Depois de amanhã", onPress: () => adiar.mutate({ activityId: v.activityId, data: emDias(2) }) },
      {
        text: "Outra data...",
        onPress: () => {
          setDataEscolhida(emDiasFn(0));
          setEscolhendoData(v.activityId);
        },
      },
      { text: "Cancelar", style: "cancel" },
    ]);
  };

  const abrirDesistir = (v: TodayScheduledVisit) => {
    Alert.alert(
      "Não vou fazer esta visita",
      `${v.name}\n\nEla sai da sua lista de pendências.`,
      [
        { text: "Não vou", style: "destructive", onPress: () => desistir.mutate(v.activityId) },
        { text: "Cancelar", style: "cancel" },
      ],
    );
  };

  // Only geocode organization addresses (Fase 2's geocodeAddress) when the rep actually switches
  // to map mode — no point spending on-device geocoding calls for a screen they may never open.
  const pinsQuery = useQuery({
    queryKey: ["scheduled-visits-pins", dayOffset, visits.map((v) => v.activityId).join(",")],
    queryFn: () => resolveTodayVisitPins(visits),
    enabled: mode === "map" && visits.length > 0,
    // Addresses/coordinates don't change within a workday for this screen's purpose — a long
    // staleTime keeps toggling list/map back and forth from re-hammering the on-device geocoder.
    staleTime: 5 * 60_000,
  });
  const pins = pinsQuery.data ?? [];

  useEffect(() => {
    if (mode !== "map") return;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") return;
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!mounted.current) return;
        setGpsRegion({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, ...DEFAULT_DELTA });
      } catch {
        // Silent — same convention as map.tsx: not a user-initiated action, just falls back below.
      } finally {
        if (mounted.current) setLocating(false);
      }
    })();
  }, [mode]);

  function onSelect(v: { kind: string; entityId: string }) {
    router.push(v.kind === "lead" ? `/lead/${v.entityId}` : `/org/${v.entityId}`);
  }

  return (
    <View style={styles.container}>
      <View style={styles.tabsRow}>
        <Pressable
          style={[styles.tab, mode === "list" && styles.tabActive]}
          onPress={() => setMode("list")}
        >
          <Text style={[styles.tabText, mode === "list" && styles.tabTextActive]}>📋 Lista</Text>
        </Pressable>
        <Pressable
          style={[styles.tab, mode === "map" && styles.tabActive]}
          onPress={() => setMode("map")}
        >
          <Text style={[styles.tabText, mode === "map" && styles.tabTextActive]}>🗺️ Mapa</Text>
        </Pressable>
      </View>

      <View style={styles.dayNav}>
        <Pressable onPress={() => setDayOffset((d) => d - 1)} hitSlop={8}>
          <Text style={styles.dayNavArrow}>◀</Text>
        </Pressable>
        <Text style={styles.dayNavLabel}>{dayLabel(dayOffset)}</Text>
        <Pressable onPress={() => setDayOffset((d) => d + 1)} hitSlop={8}>
          <Text style={styles.dayNavArrow}>▶</Text>
        </Pressable>
      </View>

      {mode === "list" ? (
        <ScrollView contentContainerStyle={styles.listContent} refreshControl={refreshControl}>
          <TextInput
            value={busca}
            onChangeText={setBusca}
            placeholder="Buscar por nome..."
            placeholderTextColor={c.textFaint}
            autoCorrect={false}
            clearButtonMode="while-editing"
            style={styles.busca}
          />
          {visitsQuery.isLoading && <ActivityIndicator color={c.text} style={{ marginTop: 24 }} />}
          {visitsQuery.isError && <Text style={styles.errorText}>Não foi possível carregar as visitas de hoje.</Text>}
          {!visitsQuery.isLoading && !visitsQuery.isError && visits.length === 0 && (
            <Text style={styles.emptyText}>
              {busca.trim() && todasVisitas.length > 0
                ? `Nenhuma visita com "${busca.trim()}".`
                : `Nada agendado para ${dayLabel(dayOffset).toLowerCase()}.`}
            </Text>
          )}
          {atrasadas.length > 0 && (
            <>
              <Text style={styles.atrasadasTitulo}>⚠ Atrasadas ({atrasadas.length})</Text>
              {atrasadas.map((v) => (
                <CartaoVisita key={v.activityId} visita={v} onSelect={onSelect} onAdiar={abrirAdiar} onDesistir={abrirDesistir} />
              ))}
              <View style={styles.atrasadasSeparador} />
            </>
          )}
          {visits.length > 0 && <Text style={styles.summary}>{summaryLine(visits)}</Text>}
          {visits.map((v) => (
            <CartaoVisita key={v.activityId} visita={v} onSelect={onSelect} onAdiar={abrirAdiar} onDesistir={abrirDesistir} />
          ))}
        </ScrollView>
      ) : (
        <MapModeContent
          locating={locating}
          gpsRegion={gpsRegion}
          pinsLoading={visitsQuery.isLoading || pinsQuery.isLoading}
          pins={pins}
          visitsCount={visits.length}
          onSelect={onSelect}
          emptyLabel={dayLabel(dayOffset).toLowerCase()}
        />
      )}
      <Modal visible={!!escolhendoData} transparent animationType="slide" onRequestClose={() => setEscolhendoData(null)}>
        <View style={styles.modalFundo}>
          <View style={styles.modalCaixa}>
            <Text style={styles.modalTitulo}>Adiar para quando?</Text>
            <DateTimePicker
              value={dataEscolhida}
              mode="date"
              display="inline"
              minimumDate={emDiasFn(0)}
              themeVariant="dark"
              onChange={(_evento, data) => data && setDataEscolhida(data)}
            />
            <View style={styles.modalAcoes}>
              <Pressable onPress={() => setEscolhendoData(null)} hitSlop={8}>
                <Text style={styles.modalCancelar}>Cancelar</Text>
              </Pressable>
              <Pressable
                hitSlop={8}
                onPress={() => {
                  const id = escolhendoData;
                  setEscolhendoData(null);
                  if (id) adiar.mutate({ activityId: id, data: dataEscolhida });
                }}
              >
                <Text style={styles.modalConfirmar}>Confirmar</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function MapModeContent({
  locating,
  gpsRegion,
  pinsLoading,
  pins,
  visitsCount,
  onSelect,
  emptyLabel,
}: {
  locating: boolean;
  gpsRegion: Region | null;
  pinsLoading: boolean;
  pins: TodayVisitMapPin[];
  visitsCount: number;
  onSelect: (v: { kind: string; entityId: string }) => void;
  emptyLabel: string;
}) {
  const c = useBrand();
  const styles = useMemo(() => makeStyles(c), [c]);
  const fallbackRegion: Region | undefined = pins.length
    ? { latitude: pins[0].latitude, longitude: pins[0].longitude, ...DEFAULT_DELTA }
    : undefined;
  const initialRegion = gpsRegion ?? fallbackRegion;

  if (locating || pinsLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={c.text} size="large" />
      </View>
    );
  }

  if (visitsCount === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>Nada agendado para {emptyLabel}.</Text>
      </View>
    );
  }

  if (!initialRegion) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyText}>
          Sem localização disponível e nenhuma das visitas tem coordenadas.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.mapContainer}>
      <MapView style={styles.map} initialRegion={initialRegion} showsUserLocation showsMyLocationButton>
        {pins.map((pin) => (
            <Marker
              key={pin.activityId}
              coordinate={{ latitude: pin.latitude, longitude: pin.longitude }}
              title={pin.name}
              description={pin.subject}
              pinColor={pin.status !== "pending" ? DONE_COLOR : pin.kind === "lead" ? LEAD_COLOR : ORG_COLOR}
              onPress={() => onSelect(pin)}
            />
        ))}
      </MapView>
      <View style={styles.countPill}>
        <Text style={styles.countPillText}>
          {pins.length} de {visitsCount} no mapa
        </Text>
      </View>
    </View>
  );
}

const makeStyles = (c: BrandColors) => StyleSheet.create({
  dealBadge: {
    color: "#34d399",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 4,
  },
  busca: {
    backgroundColor: c.card,
    borderColor: c.border,
    borderWidth: 1,
    borderRadius: 10,
    color: c.textBright,
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 10,
  },
  adiadaBadge: {
    color: "#f59e0b",
    fontSize: 11,
    fontWeight: "600",
    marginTop: 6,
  },
  acoes: {
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
  },
  acaoBotao: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#3f3550",
  },
  acaoPressed: { opacity: 0.6 },
  acaoTexto: { color: c.text, fontSize: 13, fontWeight: "600" },
  acaoDescartar: { color: "#94a3b8" },
  atrasadasTitulo: {
    color: "#f59e0b",
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 8,
    marginTop: 4,
  },
  atrasadasSeparador: {
    height: 1,
    backgroundColor: "#3f3550",
    marginVertical: 14,
  },
  summary: { color: c.text, fontSize: 13, marginBottom: 6 },
  cardMetaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  statusText: { fontSize: 12, fontWeight: "700" },
  cardDone: { opacity: 0.62 },
  container: { flex: 1 },
  tabsRow: { flexDirection: "row", gap: 8, padding: 16, paddingBottom: 8 },
  tab: {
    flex: 1,
    alignItems: "center",
    borderColor: c.border,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 10,
  },
  tabActive: { backgroundColor: c.accent, borderColor: c.accent },
  tabText: { color: c.text, fontWeight: "600", fontSize: 14 },
  dayNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
    paddingBottom: 12,
  },
  dayNavArrow: { color: c.text, fontSize: 18, fontWeight: "700", paddingHorizontal: 8, paddingVertical: 4 },
  dayNavLabel: { color: "#fff", fontSize: 15, fontWeight: "700", textTransform: "capitalize", minWidth: 110, textAlign: "center" },
  tabTextActive: { color: "#fff" },
  listContent: { padding: 16, paddingTop: 8, gap: 10 },
  errorText: { color: "#f2a5a5", textAlign: "center", marginTop: 24 },
  emptyText: { color: c.textFaint, textAlign: "center", marginTop: 24, paddingHorizontal: 24 },
  card: { backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 14, padding: 14 },
  cardPressed: { opacity: 0.7 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  cardTitle: { color: "#fff", fontSize: 16, fontWeight: "600", flex: 1 },
  cardSubject: { color: c.textMuted, fontSize: 13, marginTop: 4 },
  modalFundo: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  modalCaixa: { backgroundColor: c.bgDeep, padding: 20, paddingBottom: 36, borderTopLeftRadius: 16, borderTopRightRadius: 16 },
  modalTitulo: { color: c.textBright, fontSize: 17, fontWeight: "700", marginBottom: 8 },
  modalAcoes: { flexDirection: "row", justifyContent: "space-between", marginTop: 12 },
  modalCancelar: { color: c.textFaint, fontSize: 16 },
  modalConfirmar: { color: c.accentLight, fontSize: 16, fontWeight: "700" },
  cardMeta: { color: c.textFaint, fontSize: 12, marginTop: 6 },
  kindBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3, borderWidth: 1 },
  kindBadgeLead: { backgroundColor: "#0d3b36", borderColor: LEAD_COLOR },
  kindBadgeOrg: { backgroundColor: "#3a2e12", borderColor: ORG_COLOR },
  kindBadgeText: { color: c.textBright, fontSize: 11, fontWeight: "700" },
  orgActions: { flexDirection: "row", gap: 16, marginTop: 10 },
  orgActionIcon: { fontSize: 20 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.bg, padding: 24 },
  mapContainer: { flex: 1 },
  map: { flex: 1 },
  countPill: {
    position: "absolute",
    top: 12,
    alignSelf: "center",
    backgroundColor: c.card,
    borderColor: c.border,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  countPillText: { color: c.textBright, fontSize: 12, fontWeight: "600" },
});
