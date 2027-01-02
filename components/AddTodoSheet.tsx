import { useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { partnerOf, useStore } from '@/lib/store';
import { alert } from '@/lib/alert';
import { dayFromNow, nextWeekday, parseFrenchDate } from '@/lib/dates';
import { canDictate, pickDocument, scanDocument, parseText, proposalDue, startDictation, type Proposal } from '@/lib/parse';
import { formatted, localTasks, readDate } from '@/lib/assistant';
import { Button, Input } from '@/components/ui';
import { theme } from '@/lib/theme';
import { REPEATS, type Repeat } from '@/lib/types';

// Ajouter ce qu'il faut prévoir. Deux façons :
// - « Une tâche » : un titre, une date en un tap, qui s'en occupe, et si elle revient.
// - « Plusieurs d'un coup » : une phrase dictée ou la photo d'un document ; l'assistant propose, on valide.

type Who = 'me' | 'partner' | 'undecided';

export function AddTodoSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { me, members, load, celebrate } = useStore();
  const partner = partnerOf(me, members);
  const [mode, setMode] = useState<'one' | 'many' | 'scan'>('one');
  const [title, setTitle] = useState('');
  const [when, setWhen] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const [who, setWho] = useState<Who>('me');
  const [repeat, setRepeat] = useState<Repeat | null>(null);
  const [busy, setBusy] = useState(false);
  const [free, setFree] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [datesText, setDatesText] = useState<string[]>([]);
  const session = useRef(0);
  const [proposals, setProposals] = useState<Proposal[] | null>(null);
  const [listening, setListening] = useState(false);
  const voice = useRef<ReturnType<typeof startDictation>>(null);
  const field = useRef<TextInput>(null);
  const [voiceStatus, setVoiceStatus] = useState('');
  useEffect(() => () => { voice.current?.cancel(); }, []);
  function cancelVoice() {
    voice.current?.cancel();
    voice.current = null;
    setListening(false);
    setVoiceStatus('');
  }

  const dates: { label: string; date: Date }[] = [
    { label: "Aujourd'hui", date: dayFromNow(0) },
    { label: 'Demain', date: dayFromNow(1) },
    { label: 'Samedi', date: nextWeekday(6) },
    { label: 'Lundi prochain', date: nextWeekday(1) },
  ];

  function close(force = false) {
    if (busy && !force) return;
    session.current++;
    setListening(false);
    setPhoto(null);
    setNotice('');
    setDatesText([]);
    cancelVoice();
    setTitle('');
    setWhen(null);
    setCustom('');
    setWho('me');
    setRepeat(null);
    setFree('');
    setProposals(null);
    setMode('one');
    onClose();
  }

  async function saveOne() {
    if (title.trim().length < 2) return alert('Titre trop court', 'Ajoute au moins deux caractères.');
    let due: Date | null = dates.find((d) => d.label === when)?.date ?? null;
    if (custom.trim()) {
      due = parseFrenchDate(custom.trim());
      if (!due) return alert('Date non comprise', 'Écris-la comme 17/11 ou 17/11 14:30, ou choisis un des boutons.');
    }
    if (repeat && !due) return alert('Il manque une date', 'Pour une tâche qui revient, choisis le premier jour.');
    setBusy(true);
    const { error } = await supabase.rpc('add_todo', {
      p_title: title.trim(),
      p_due: due ? due.toISOString() : null,
      p_owner: who === 'partner' ? partner?.id ?? null : null,
      p_undecided: who === 'undecided',
      p_repeat: repeat,
    });
    setBusy(false);
    if (error) return alert('Oups', error.message);
    close(true);
    celebrate(who === 'me' ? 'C’est noté, tu n’as plus à y penser ✍️' : 'C’est noté ✍️');
    await load();
  }

  function dictate() {
    if (voice.current) {
      setVoiceStatus('Fin de la dictée…');
      voice.current.stop();
      return;
    }
    const prefix = free.trimEnd();
    setNotice('');
    setListening(true);
    setVoiceStatus('Démarrage du micro… Autorise le micro si nécessaire.');
    let finished = false;
    voice.current = startDictation(
      () => setVoiceStatus('Je t’écoute… Parle maintenant.'),
      phrase => setFree((prefix ? prefix + ' ' + phrase : phrase).slice(0,2000)),
      message => {
        finished = true;
        voice.current = null;
        setListening(false);
        setVoiceStatus(message);
      },
    );
    if (!voice.current && !finished) {
      setListening(false);
      setVoiceStatus('Utilise le micro du clavier pour dicter tes tâches.');
    }
  }

  function openKeyboard() {
    cancelVoice();
    setNotice('');
    setVoiceStatus('Touche le micro du clavier pour dicter, puis relis le texte.');
    field.current?.focus();
  }

  function review(found: Proposal[]) {
    if (!found.length) return setNotice('Aucune tâche repérée. Reformule ou essaie une photo plus nette.');
    setDatesText(found.map(formatted));
    setProposals(found);
  }

  async function understand(local = false) {
    if (busy || listening) return;
    if (mode === 'many' && free.trim().length < 3) return setNotice('Écris ou dicte une phrase avant de continuer.');
    setNotice('');
    if (local) return review(localTasks(free));
    setBusy(true);
    try {
      review(mode === 'scan' && photo ? await scanDocument(photo) : await parseText(free.trim()));
    } catch {
      if (mode === 'scan') setNotice('Lecture indisponible. Réessaie ou colle le texte de la photo dans Dictée.');
      else {
        setNotice('Assistant indisponible. Découpage local utilisé, vérifie les dates et les titres.');
        review(localTasks(free));
      }
    } finally { setBusy(false); }
  }

  async function choose(camera: boolean) {
    const id = ++session.current;
    setNotice('');
    try {
      const uri = await pickDocument(camera);
      if (uri && id === session.current) setPhoto(uri);
    } catch (e) {
      if (id === session.current) setNotice(e instanceof Error ? e.message : 'Photo illisible. Choisis une autre image.');
    }
  }

  function edit(i: number, patch: Partial<Proposal>) {
    setProposals(prev => prev?.map((p,j) => i === j ? {...p, ...patch} : p) ?? null);
  }

  async function saveAll() {
    if (busy || !proposals?.length) return;
    const batch: Proposal[] = [];
    for (const [i,p] of proposals.entries()) {
      const raw = datesText[i].trim();
      const date = raw ? readDate(raw) : null;
      if (raw && !date) return alert('Tâche ' + (i+1), 'Date invalide. Exemple 17/11/2027 14:30.');
      if (p.repeat && !date) return alert('Tâche ' + (i+1), 'Indique le début de la répétition.');
      if (p.title.trim().length < 2 || p.title.trim().length > 200) return alert('Tâche ' + (i+1), 'Le titre doit contenir entre 2 et 200 caractères.');
      batch.push({...p, title:p.title.trim(), date:date?.date ?? null, time:date?.time ?? null});
    }
    setBusy(true);
    let ok = 0;
    try {
      for (const p of batch) {
        const { error } = await supabase.rpc('add_todo', {
          p_title: p.title, p_due: proposalDue(p)?.toISOString() ?? null,
          p_owner: p.who === 'partner' ? partner?.id ?? null : null,
          p_undecided: p.who === 'undecided' || (p.who === 'partner' && !partner),
          p_repeat: p.repeat,
        });
        if (error) break;
        ok++;
      }
    } catch {
      // Garder les tâches sans confirmation dans le brouillon.
    } finally {
      setBusy(false);
      if (ok === batch.length) {
        close(true);
        celebrate(ok === 1 ? 'Une tâche ajoutée' : ok + ' tâches ajoutées');
      } else {
        review(batch.slice(ok));
        setNotice(ok + ' ajoutée(s). Vérifie le planning avant de réessayer les tâches sans confirmation.');
      }
      await load();
    }
  }

  const whoLabel = (w: Who) => (w === 'me' ? 'Moi' : w === 'partner' ? partner?.display_name ?? 'Partenaire' : 'À décider');
  const nextWho = (w: Who): Who => (w === 'me' ? (partner ? 'partner' : 'undecided') : w === 'partner' ? 'undecided' : 'me');
  const whoChoices: Who[] = partner ? ['me', 'partner', 'undecided'] : ['me', 'undecided'];

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={() => close()}>
      <Pressable style={styles.backdrop} onPress={() => close()} />
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <ScrollView key={proposals ? "review" : mode} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
          <View style={{ flexDirection:'row', alignItems:'center', gap:10 }}>
            <Text style={[styles.title,{flex:1}]}>{proposals ? 'Vérifie les tâches' : 'Ajouter au planning'}</Text>
            <Pressable disabled={busy} onPress={() => close()} accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={10}>
              <Ionicons name="close" size={24} color={theme.ink} />
            </Pressable>
          </View>
          {!!notice && <Text accessibilityLiveRegion="polite" style={styles.label}>{notice}</Text>}

          {!proposals && (
            <View style={styles.tabs}>
              {(['one', 'many', 'scan'] as const).map((m) => (
                <Pressable key={m} accessibilityRole="tab" accessibilityState={{selected: mode === m}} disabled={busy}
                  onPress={() => { session.current++; cancelVoice(); setListening(false); setNotice(''); setMode(m); }} style={[styles.tab, mode === m && styles.tabOn]}>
                  <Ionicons name={m === 'one' ? 'create-outline' : m === 'many' ? 'mic-outline' : 'scan-outline'} size={21} color={mode === m ? theme.mint : theme.muted} />
                  <Text style={[styles.tabText, mode === m && { color: theme.ink }]}>{m === 'one' ? 'Manuel' : m === 'many' ? 'Dictée' : 'Scanner'}</Text>
                </Pressable>
              ))}
            </View>
          )}

          {proposals ? (
            <>
              <Text style={styles.label}>Modifie ou retire les propositions avant de les ajouter au foyer.</Text>
              {proposals.map((p, i) => (
                <View key={i} style={styles.prop}>
                  <View style={{flexDirection:'row', alignItems:'center', justifyContent:'space-between'}}>
                    <Text style={styles.propTitle}>Tâche {i+1} sur {proposals.length}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={'Retirer la tâche ' + (i+1)} disabled={busy} hitSlop={10}
                      onPress={() => {
                        setDatesText(datesText.filter((_,j) => j !== i));
                        setProposals(proposals.length > 1 ? proposals.filter((_,j) => j !== i) : null);
                        setNotice('');
                      }}>
                      <Ionicons name="close-circle" size={24} color={theme.muted} />
                    </Pressable>
                  </View>
                  <Input accessibilityLabel={'Titre ' + (i+1)} editable={!busy} value={p.title} onChangeText={title=>edit(i,{title})} multiline maxLength={200} />
                  <Input label="Date et heure facultatives" placeholder="JJ/MM/AAAA 14:30" editable={!busy} value={datesText[i]}
                    onChangeText={v=>setDatesText(prev=>prev.map((x,j)=>j===i?v:x))} />
                  <View style={styles.chips}>
                    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>edit(i,{who:nextWho(p.who)})} style={styles.whoTag}>
                      <Text style={styles.whoTagText}>{whoLabel(p.who)} ↻</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>edit(i,{repeat:REPEATS[(REPEATS.findIndex(r=>r.value===p.repeat)+1)%REPEATS.length].value})} style={styles.whoTag}>
                      <Text style={styles.whoTagText}>{REPEATS.find(r=>r.value===p.repeat)?.label} ↻</Text>
                    </Pressable>
                  </View>
                </View>
              ))}
              <Button title={proposals.length===1 ? 'Ajouter cette tâche' : 'Ajouter les ' + proposals.length + ' tâches'} onPress={saveAll} loading={busy} />
              {!busy && <Button title="Revenir à la saisie" onPress={()=>{setProposals(null); setNotice('');}} variant="quiet" />}
            </>
          ) : mode === 'one' ? (
            <>
              <Input placeholder="Acheter un cadeau pour l'anniversaire de Lucas" value={title} onChangeText={setTitle} maxLength={200} />

              <Text style={styles.label}>Pour quand ?</Text>
              <View style={styles.chips}>
                {dates.map((d) => {
                  const on = when === d.label && !custom.trim();
                  return (
                    <Pressable key={d.label} onPress={() => { setWhen(on ? null : d.label); setCustom(''); }} style={[styles.chip, on && styles.chipOn]}>
                      <Text style={[styles.chipText, on && { color: theme.ink }]}>{d.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Input placeholder="Autre date : 17/11 ou 17/11 14:30 (facultatif)" value={custom} onChangeText={setCustom} />

              <Text style={styles.label}>Qui s'en occupe ?</Text>
              <View style={styles.chips}>
                {whoChoices.map((c) => (
                  <Pressable key={c} onPress={() => setWho(c)} style={[styles.chip, who === c && styles.chipOn]}>
                    <Text style={[styles.chipText, who === c && { color: theme.ink }]}>{whoLabel(c)}</Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Ça revient ?</Text>
              <View style={styles.chips}>
                {REPEATS.map((r) => (
                  <Pressable key={r.label} onPress={() => setRepeat(r.value)} style={[styles.chip, repeat === r.value && styles.chipOn]}>
                    <Text style={[styles.chipText, repeat === r.value && { color: theme.ink }]}>{r.label}</Text>
                  </Pressable>
                ))}
              </View>

              <Button title="Ajouter" onPress={saveOne} loading={busy} />
            </>
          ) : mode === 'scan' ? (
            <>
              <Text style={styles.label}>Photographie une invitation, un mot de l’école ou un planning. Masque les informations inutiles.</Text>
              {photo ? (
                <>
                  <Image source={{uri:photo}} accessibilityLabel="Document à analyser" style={{width:'100%',height:195,borderRadius:14,backgroundColor:theme.field}} resizeMode="contain" />
                  <Text style={styles.propMeta}>« Analyser » envoie la photo et les prénoms du foyer à OpenAI. Seules les tâches que tu valides seront ajoutées.</Text>
                  <Button title="Analyser la photo" onPress={()=>understand()} loading={busy} />
                  {!busy && <Button title="Retirer la photo" onPress={()=>{setPhoto(null);setNotice('');}} variant="quiet" />}
                </>
              ) : (
                <>
                  <Button title="Prendre une photo" onPress={()=>choose(true)} />
                  <Button title="Choisir une image" variant="ghost" onPress={()=>choose(false)} />
                  <Text style={styles.propMeta}>Tu pourras vérifier l’image avant de l’envoyer.</Text>
                </>
              )}
            </>
          ) : (
            <>
              <Text style={styles.label}>Dicte plusieurs tâches ou écris-les en une fois. Sépare-les par « puis » ou par un retour à la ligne.</Text>
              {canDictate() && !busy && (
                <Pressable accessibilityRole="button" onPress={dictate}
                  style={({pressed})=>({ minHeight:52, borderRadius:16, flexDirection:'row', alignItems:'center', justifyContent:'center', gap:8,
                    backgroundColor:listening ? theme.accentSoft : theme.primarySoft, opacity:pressed ? 0.65 : 1 })}>
                  <Ionicons name={listening ? 'stop-circle' : 'mic'} size={22} color={listening ? theme.accent : theme.mint} />
                  <Text style={{fontFamily:theme.bodyBold, color:listening ? theme.accent : theme.mint}}>
                    {listening ? 'Arrêter la dictée' : 'Dicter mes tâches'}
                  </Text>
                </Pressable>
              )}
              {!!voiceStatus && <Text accessibilityLiveRegion="polite" style={styles.label}>{voiceStatus}</Text>}
              <TextInput ref={field} accessibilityLabel="Texte de la dictée"
                placeholder="Demain je fais les courses à 17h, puis samedi récupérer le colis" placeholderTextColor={theme.muted}
                value={free} editable={!busy} onFocus={() => { if (voice.current) cancelVoice(); }}
                onChangeText={value => { setFree(value); setVoiceStatus(''); }} multiline maxLength={2000}
                style={{ minHeight:100, textAlignVertical:'top', borderRadius:16, padding:14, fontSize:16, color:theme.ink,
                  backgroundColor:theme.field, borderWidth:1, borderColor:theme.line, fontFamily:theme.body }} />
              {!busy && <Pressable accessibilityRole="button" onPress={openKeyboard}
                style={{minHeight:44,justifyContent:'center',alignItems:'center'}}>
                <Text style={{color:theme.mint,fontFamily:theme.bodyBold}}>Utiliser le micro du clavier</Text>
              </Pressable>}
              {!free && !busy && !listening && <Button title="Essayer un exemple" variant="quiet" onPress={()=>setFree('Demain je fais les courses à 17h, puis samedi récupérer le colis, puis lundi prendre rendez-vous')} />}
              <Text style={styles.propMeta}>La dictée dépend du service vocal du navigateur. « Analyser » envoie le texte et les prénoms du foyer à OpenAI. Le découpage local reste sur cet appareil.</Text>
              {!listening && <Button title="Analyser le texte" onPress={()=>understand()} loading={busy} />}
              {!busy && !listening && <Button title="Découper localement" onPress={()=>understand(true)} variant="quiet" />}
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(8,12,26,0.65)' },
  sheet: { backgroundColor: theme.card, borderTopWidth: 1, borderColor: theme.hairline, width: '100%', maxWidth: 480, maxHeight: '88%', alignSelf: 'center', padding: 20, paddingBottom: 32, gap: 12, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  handle: { width: 40, height: 5, borderRadius: 3, backgroundColor: theme.line, alignSelf: 'center', marginBottom: 4 },
  title: { fontFamily: theme.display, fontSize: 22, color: theme.ink },
  label: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.inkSoft, lineHeight: 20 },
  tabs: { flexDirection: 'row', backgroundColor: theme.bg, borderRadius: 999, padding: 4 },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: 'center' },
  tabOn: { backgroundColor: theme.cardTint },
  tabText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1.5, borderColor: theme.line },
  chipOn: { borderColor: theme.mint, backgroundColor: theme.primarySoft },
  chipText: { fontFamily: theme.bodyMedium, fontSize: 14, color: theme.muted },
  prop: { gap: 10, padding: 12, borderRadius: 16, backgroundColor: theme.cardTint },
  propTitle: { fontFamily: theme.bodyMedium, fontSize: 15, color: theme.ink },
  propMeta: { fontFamily: theme.body, fontSize: 12, color: theme.muted, lineHeight: 17 },
  whoTag: { alignSelf: 'flex-start', paddingVertical: 12, paddingHorizontal: 10, borderRadius: 999, backgroundColor: theme.primarySoft },
  whoTagText: { fontFamily: theme.bodyMedium, fontSize: 12, color: theme.mint },
});
