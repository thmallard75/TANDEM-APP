import { AppearanceButton } from '@/components/AppearanceButton';
import { alert } from '@/lib/alert';
import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { partnerOf, useStore } from '@/lib/store';
import { syncDeviceCalendars } from '@/lib/calendar';
import { getIcsConnector, removeIcs, saveIcsUrl, syncIcs, type IcsConnector } from '@/lib/ics';
import { Avatar, Button, Card, Header, Input, P, Screen, SectionTitle } from '@/components/ui';
import { theme } from '@/lib/theme';
import { shareInvite } from '@/lib/invite';
import { isoWeek } from '@/lib/school';

const CUSTODY: { value: 'always' | 'even' | 'odd'; label: string }[] = [
  { value: 'always', label: 'Toujours là' },
  { value: 'even', label: 'Semaines paires' },
  { value: 'odd', label: 'Semaines impaires' },
];
import { feedLinks } from '@/lib/feed';
import { disablePush, enablePush, pushState, sendTestPush, type PushState } from '@/lib/push';
import { pickAndUploadAvatar, removeAvatar } from '@/lib/avatar';

export default function Foyer() {
  const { household, members, me, children, load } = useStore();
  const partner = partnerOf(me, members);
  const [childName, setChildName] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [ics, setIcs] = useState<IcsConnector | null>(null);
  const [icsUrl, setIcsUrl] = useState('');
  const [icsBusy, setIcsBusy] = useState(false);
  const [feedBusy, setFeedBusy] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [push, setPush] = useState<PushState>('unsupported');
  const [pushBusy, setPushBusy] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [opinion, setOpinion] = useState('');
  const [opinionBusy, setOpinionBusy] = useState(false);

  async function invite() {
    if (household) await shareInvite(household.invite_code);
  }

  // Abonnement au calendrier Tandem depuis le calendrier Apple (iPhone, Mac).
  async function subscribeFeed() {
    setFeedBusy(true);
    try {
      const { webcal } = await feedLinks();
      if (Platform.OS === 'web') window.location.href = webcal;
      else await Linking.openURL(webcal);
    } catch (e: any) {
      alert('Calendrier Tandem', e?.message ?? 'Impossible d’ouvrir le calendrier.');
    } finally {
      setFeedBusy(false);
    }
  }

  // Pour Google Agenda et Outlook : on copie le lien, à coller dans « À partir de l'URL ».
  async function copyFeed(renew = false) {
    setFeedBusy(true);
    try {
      const { https } = await feedLinks(renew);
      if (Platform.OS === 'web') {
        await navigator.clipboard?.writeText(https);
        alert(
          renew ? 'Nouveau lien copié' : 'Lien copié',
          renew
            ? 'L’ancien lien ne fonctionne plus. Réabonne ton agenda avec ce nouveau lien.'
            : 'Sur ordinateur, ouvre Google Agenda → « Autres agendas » → + → « À partir de l’URL », colle le lien et valide. Google met ensuite quelques heures à afficher les nouveautés.'
        );
      } else {
        await Share.share({ message: https });
      }
    } catch (e: any) {
      alert('Calendrier Tandem', e?.message ?? 'Impossible de copier le lien.');
    } finally {
      setFeedBusy(false);
    }
  }

  async function setCustody(childId: string, custody: 'always' | 'even' | 'odd') {
    const { error } = await supabase.from('children').update({ custody }).eq('id', childId);
    if (error) return alert('Oups', error.message);
    await load();
  }

  async function setZone(zone: 'A' | 'B' | 'C' | null) {
    if (!household) return;
    const { error } = await supabase.from('households').update({ school_zone: zone }).eq('id', household.id);
    if (error) return alert('Oups', error.message);
    await load();
  }

  async function sendOpinion() {
    if (opinion.trim().length < 3) return;
    setOpinionBusy(true);
    const { error } = await supabase.rpc('send_feedback', { p_message: opinion.trim() });
    setOpinionBusy(false);
    if (error) return alert('Oups', error.message);
    setOpinion('');
    alert('Merci !', 'Ton avis est bien arrivé. C’est lui qui décide de la suite de Tandem.');
  }

  async function addChild() {
    if (!childName.trim() || !household) return;
    const { error } = await supabase.from('children').insert({ household_id: household.id, first_name: childName.trim() });
    if (error) return alert('Oups', error.message);
    setChildName('');
    await load();
  }

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setIsGuest(!!data.user?.is_anonymous));
    supabase.rpc('is_admin').then(({ data }) => setIsAdmin(data === true));
  }, []);

  useEffect(() => {
    setPush(pushState());
  }, []);

  async function turnPushOn() {
    setPushBusy(true);
    try {
      const next = await enablePush();
      setPush(next);
      if (next === 'denied') alert('Notifications refusées', 'Réautorise-les dans les réglages du téléphone, rubrique Tandem.');
    } catch (e: any) {
      alert('Oups', e.message ?? 'Activation impossible pour le moment.');
    } finally {
      setPushBusy(false);
    }
  }

  async function turnPushOff() {
    setPushBusy(true);
    try {
      await disablePush();
      setPush(pushState());
      alert('Rappels coupés', 'Cet appareil ne recevra plus de notifications de Tandem.');
    } catch (e: any) {
      alert('Oups', e.message ?? 'Réessaie dans un instant.');
    } finally {
      setPushBusy(false);
    }
  }

  async function testPush() {
    try {
      const n = await sendTestPush();
      alert(n ? 'Envoyée' : 'Aucun appareil', n ? 'Elle arrive dans quelques secondes. Verrouille l\u2019écran pour la voir.' : 'Active d\u2019abord les rappels sur cet appareil.');
    } catch (e: any) {
      alert('Oups', e.message ?? 'Envoi impossible.');
    }
  }

  async function changePhoto() {
    if (!me) return;
    setPhotoBusy(true);
    try {
      if (await pickAndUploadAvatar(me.id)) await load();
    } catch (e: any) {
      alert('Photo non enregistrée', e.message ?? 'Réessaie avec une autre image.');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function deletePhoto() {
    if (!me) return;
    try {
      await removeAvatar(me.id);
      await load();
    } catch (e: any) {
      alert('Oups', e.message ?? 'Suppression impossible');
    }
  }

  async function savePassword() {
    if (newPassword.length < 6) return alert('Mot de passe trop court', 'Il faut au moins 6 caractères.');
    setPwBusy(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setPwBusy(false);
    if (error) return alert('Oups', error.message);
    setNewPassword('');
    alert('C\u2019est enregistré', 'Tu peux maintenant te connecter partout avec ton email et ce mot de passe.');
  }

  useEffect(() => {
    if (me) getIcsConnector(me.id).then(setIcs);
  }, [me?.id]);

  async function syncOnline() {
    if (!household || !me) return;
    setIcsBusy(true);
    try {
      const n = await syncIcs(household.id, me.id);
      alert('Agenda lu', n ? `${n} nouvelle(s) tâche(s) repérée(s).` : 'Rien de nouveau côté famille dans les 30 prochains jours.');
      setIcs(await getIcsConnector(me.id));
      await load();
    } catch (e: any) {
      alert('Oups', e.message ?? 'La lecture de l\u2019agenda a échoué');
    } finally {
      setIcsBusy(false);
    }
  }

  async function connectIcs() {
    if (!me) return;
    const url = icsUrl.trim();
    if (!/^(https|webcal):\/\//i.test(url)) return alert('Lien incomplet', 'Colle le lien entier, il commence par https://');
    setIcsBusy(true);
    try {
      await saveIcsUrl(me.id, url);
      setIcsUrl('');
      setIcs(await getIcsConnector(me.id));
    } catch (e: any) {
      setIcsBusy(false);
      return alert('Oups', e.message ?? 'Enregistrement impossible');
    }
    await syncOnline();
  }

  async function disconnectIcs() {
    if (!me) return;
    try {
      await removeIcs(me.id);
      setIcs(null);
    } catch (e: any) {
      alert('Oups', e.message ?? 'Suppression impossible');
    }
  }

  async function sync() {
    if (!household || !me) return;
    setSyncing(true);
    try {
      const r = await syncDeviceCalendars(household.id, me.id);
      if (r.denied) alert('Accès refusé', 'Autorise le calendrier dans les réglages du téléphone.');
      else alert('Synchronisé', `${r.synced} nouvelle(s) tâche(s) repérée(s).`);
      await load();
    } catch (e: any) {
      alert('Oups', e.message ?? 'La synchro a échoué');
    } finally {
      setSyncing(false);
    }
  }

  return (
    <Screen style={{ paddingHorizontal: 0 }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40, gap: 16 }} showsVerticalScrollIndicator={false}>
        <Header right={<AppearanceButton />} eyebrow="Foyer" title={household?.name ?? ''} />

        <SectionTitle>L'équipe</SectionTitle>
        <Card>
          {members.map((m) => (
            <View key={m.id} style={styles.row}>
              <Avatar name={m.display_name} uri={m.avatar_url} size={36} tone={m.id === me?.id ? 'primary' : 'sand'} />
              <Text style={styles.name}>{m.display_name}</Text>
              {m.id === me?.id && <Text style={styles.you}>toi</Text>}
            </View>
          ))}
          <Button title={me?.avatar_url ? 'Changer ma photo' : 'Ajouter ma photo'} onPress={changePhoto} loading={photoBusy} variant="ghost" icon={<Ionicons name="camera" size={16} color={theme.mint} />} />
          {me?.avatar_url ? <Button title="Retirer ma photo" onPress={deletePhoto} variant="quiet" /> : null}
          {!partner && (
            <>
              <View style={styles.inviteBox}>
                <Text style={styles.code}>{household?.invite_code}</Text>
                <Text style={styles.codeLabel}>code du foyer · à donner à ton partenaire</Text>
              </View>
              <Button title="Inviter mon partenaire" onPress={invite} icon={<Ionicons name="paper-plane" size={16} color={theme.onGradient} />} />
            </>
          )}
        </Card>

        <SectionTitle>Les enfants</SectionTitle>
        <Card>
          {children.length === 0 && <P muted>Ajoute leurs prénoms : Tandem s'en sert pour relier les tâches au bon enfant.</P>}
          {children.map((c) => (
            <View key={c.id} style={{ gap: 6 }}>
              <Text style={styles.name}>{c.first_name}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {CUSTODY.map((k) => {
                  const on = (c.custody ?? 'always') === k.value;
                  return (
                    <Pressable key={k.value} onPress={() => setCustody(c.id, k.value)} style={[styles.opt, on && styles.optOn]}>
                      <Text style={[styles.optText, on && { color: theme.ink }]}>{k.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
          {children.some((c) => c.custody && c.custody !== 'always') && (
            <Text style={styles.sub}>Garde alternée : la vue Semaine indique qui est à la maison. Nous sommes en semaine {isoWeek(new Date())} ({isoWeek(new Date()) % 2 === 0 ? 'paire' : 'impaire'}).</Text>
          )}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Input placeholder="Prénom" value={childName} onChangeText={setChildName} onSubmitEditing={addChild} autoCapitalize="words" />
            </View>
            <Pressable onPress={addChild} style={styles.addBtn}>
              <Ionicons name="add" size={24} color={theme.onGradient} />
            </Pressable>
          </View>
        </Card>

        <SectionTitle>Vacances scolaires</SectionTitle>
        <Card>
          <P muted>Choisis ta zone : la vue Semaine affiche les vacances. Zone A : Lyon, Bordeaux, Grenoble… Zone B : Strasbourg, Lille, Nantes, Marseille… Zone C : Paris, Toulouse, Montpellier.</P>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(['A', 'B', 'C'] as const).map((z) => {
              const on = household?.school_zone === z;
              return (
                <Pressable key={z} onPress={() => setZone(on ? null : z)} style={[styles.opt, on && styles.optOn]}>
                  <Text style={[styles.optText, on && { color: theme.ink }]}>Zone {z}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {Platform.OS === 'web' && (
          <>
            <SectionTitle>Rappels</SectionTitle>
            <Card>
              <View style={styles.row}>
                <View style={[styles.iconBox, { backgroundColor: theme.primarySoft }]}>
                  <Ionicons name="notifications" size={20} color={theme.mint} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name}>Notifications</Text>
                  <Text style={styles.sub}>
                    {push === 'granted'
                      ? 'Activées sur cet appareil'
                      : push === 'denied'
                        ? 'Refusées : à réautoriser dans les réglages du téléphone'
                        : push === 'needs-install'
                          ? 'Disponibles une fois Tandem ajouté à l\u2019écran d\u2019accueil'
                          : push === 'default'
                            ? 'Le matin, un merci ou un conseil reçu, et le dimanche'
                            : 'Pas disponibles dans ce navigateur'}
                  </Text>
                </View>
              </View>
              {push === 'default' && <Button title="Activer les rappels" onPress={turnPushOn} loading={pushBusy} />}
              {push === 'needs-install' && (
                <P muted>Dans Safari : bouton Partager, puis « Sur l'écran d'accueil ». Ouvre ensuite Tandem depuis sa nouvelle icône et reviens ici.</P>
              )}
              {push === 'granted' && (
                <>
                  <Button title="Envoyer une notification de test" onPress={testPush} variant="ghost" />
                  <Button title="Couper les rappels sur cet appareil" onPress={turnPushOff} loading={pushBusy} variant="quiet" />
                </>
              )}
            </Card>
          </>
        )}

        <SectionTitle>Agendas</SectionTitle>
        <Card>
          <View style={styles.row}>
            <View style={[styles.iconBox, { backgroundColor: theme.primarySoft }]}>
              <Ionicons name="link" size={20} color={theme.mint} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>Agenda en ligne</Text>
              <Text style={styles.sub}>
                {ics
                  ? ics.last_sync_at
                    ? `Connecté · relu tout seul toutes les 4 h · dernière lecture le ${new Date(ics.last_sync_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à ${new Date(ics.last_sync_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Connecté · relu tout seul toutes les 4 h'
                  : 'Google Agenda, Outlook, iCloud · lecture seule'}
              </Text>
            </View>
          </View>
          {ics ? (
            <>
              <Button title="Synchroniser maintenant" onPress={syncOnline} loading={icsBusy} variant="ghost" />
              <Button title="Retirer cet agenda" onPress={disconnectIcs} variant="quiet" />
            </>
          ) : (
            <>
              <P muted>
                Dans Google Agenda : Paramètres → ton agenda → « Adresse secrète au format iCal ». Copie ce lien et colle-le ici.
              </P>
              <Input placeholder="https://calendar.google.com/calendar/ical/…" autoCapitalize="none" autoCorrect={false} value={icsUrl} onChangeText={setIcsUrl} />
              <Button title="Connecter mon agenda" onPress={connectIcs} loading={icsBusy} />
              <Text style={styles.sub}>Ce lien donne accès en lecture à ton agenda : ne le partage avec personne d'autre.</Text>
            </>
          )}
        </Card>

        <Card>
          <View style={styles.row}>
            <View style={[styles.iconBox, { backgroundColor: theme.primarySoft }]}>
              <Ionicons name="calendar-outline" size={20} color={theme.mint} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>Voir Tandem dans mon agenda</Text>
              <Text style={styles.sub}>Les tâches datées du foyer s'affichent dans ton agenda habituel</Text>
            </View>
          </View>
          <Button title="Ajouter au calendrier iPhone / Mac" onPress={subscribeFeed} loading={feedBusy} variant="ghost" />
          <Button title="Copier le lien (Google Agenda, Outlook)" onPress={() => copyFeed(false)} variant="ghost" />
          <Text style={styles.sub}>
            C'est un affichage : pour modifier ou cocher une tâche, passe par Tandem. Ce lien est personnel, ne le partage pas.
          </Text>
          <Button title="Changer de lien (coupe l'ancien)" onPress={() => copyFeed(true)} variant="quiet" />
        </Card>

        {Platform.OS !== 'web' && (
          <Card>
            <View style={styles.row}>
              <View style={[styles.iconBox, { backgroundColor: theme.primarySoft }]}>
                <Ionicons name="calendar" size={20} color={theme.mint} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>Calendriers du téléphone</Text>
                <Text style={styles.sub}>Lecture seule · 30 prochains jours</Text>
              </View>
            </View>
            <Button title="Synchroniser maintenant" onPress={sync} loading={syncing} variant="ghost" />
          </Card>
        )}

        <Card style={{ opacity: 0.6 }}>
          <View style={styles.row}>
            <View style={[styles.iconBox, { backgroundColor: theme.accentSoft }]}>
              <Ionicons name="mail" size={20} color={theme.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>Gmail</Text>
              <Text style={styles.sub}>Bientôt · en attente de validation Google</Text>
            </View>
          </View>
        </Card>

        {!isGuest && (
          <>
            <SectionTitle>Mon compte</SectionTitle>
            <Card>
              <P muted>Choisis un mot de passe pour te connecter sur tes autres appareils sans passer par un mail.</P>
              <Input placeholder="Nouveau mot de passe" secureTextEntry autoCapitalize="none" value={newPassword} onChangeText={setNewPassword} />
              <Button title="Enregistrer le mot de passe" onPress={savePassword} loading={pwBusy} variant="ghost" />
            </Card>
          </>
        )}

        <SectionTitle>Donner mon avis</SectionTitle>
        <Card>
          <P muted>Ce qui te plaît, ce qui te gêne, ce qui manque : tout est lu, et c'est ce qui décide des prochaines évolutions.</P>
          <Input
            placeholder="Par exemple : j'aimerais pouvoir…"
            value={opinion}
            onChangeText={setOpinion}
            multiline
            maxLength={2000}
            style={{ minHeight: 90, textAlignVertical: 'top' }}
          />
          <Button title="Envoyer mon avis" onPress={sendOpinion} loading={opinionBusy} variant="ghost" />
        </Card>

        {isAdmin && <Button title="Pilotage du test" onPress={() => router.push('/pilotage')} variant="ghost" />}

        <Button title="Se déconnecter" onPress={() => supabase.auth.signOut()} variant="quiet" />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontFamily: theme.bodyMedium, fontSize: 16, color: theme.ink, flex: 1 },
  sub: { fontFamily: theme.body, fontSize: 13, color: theme.muted },
  you: { fontFamily: theme.bodyMedium, fontSize: 12, color: theme.muted },
  inviteBox: { backgroundColor: theme.field, borderWidth: 1, borderColor: theme.line, borderRadius: theme.radiusSm, padding: 14, alignItems: 'center', gap: 2 },
  code: { fontFamily: theme.display, fontSize: 24, color: theme.mint, letterSpacing: 2 },
  codeLabel: { fontFamily: theme.body, fontSize: 12, color: theme.muted },
  chip: { backgroundColor: theme.primarySoft, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  opt: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1.5, borderColor: theme.line },
  optOn: { borderColor: theme.mint, backgroundColor: theme.primarySoft },
  optText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.muted },
  chipText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.mint },
  addBtn: { width: 50, height: 50, borderRadius: 14, backgroundColor: theme.mint, alignItems: 'center', justifyContent: 'center' },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
