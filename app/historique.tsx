import { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Header, Input, P, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/lib/store';
import { theme } from '@/lib/theme';
import type { Task, Status } from '@/lib/types';
import { formatDue } from '@/lib/dates';

const tabs = [['dismissed', 'Annulées'], ['done', 'Faites'], ['todo', 'À faire']] as const;
const pageSize = 25;
type Row = Pick<Task, 'id' | 'title' | 'due_at' | 'done_at' | 'created_at'>;

export default function History() {
  const household = useStore(s => s.me?.household_id);
  const [status, setStatus] = useState<Status>('dismissed');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [retry, setRetry] = useState(0);
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setBusy(true);
    setFailed(false);
    setRows([]);
    async function read() {
      if (!household) return;
      try {
        let q = supabase.from('tasks').select('id,title,due_at,done_at,created_at')
          .eq('household_id',household).eq('status',status);
        const term = query.trim().replace(/[%_*\\]/g,' ');
        if (term.trim()) q = q.ilike('title', '%' + term + '%');
        const { data, error } = await q.order(status === 'done' ? 'done_at' : 'created_at', { ascending:false })
          .order('id').range(page * pageSize, (page + 1) * pageSize);
        if (!active) return;
        if (error) setFailed(true);
        else if (!data?.length && page > 0) setPage(page - 1);
        else setRows(data ?? []);
      } catch { if (active) setFailed(true); }
      finally { if (active) setBusy(false); }
    }
    const timer = setTimeout(read, query ? 240 : 0);
    return () => { active = false; clearTimeout(timer); };
  },[household,query,status,page,retry]));

  return (
    <Screen>
      <Header eyebrow="Foyer" title="Historique" right={
        <Pressable accessibilityRole="button" accessibilityLabel="Fermer" onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)')}
          style={{padding:10, borderRadius:24, backgroundColor:theme.card}}>
          <Ionicons name="close" size={24} color={theme.ink} />
        </Pressable>
      } />
      <View style={{flexDirection:'row',gap:6}}>
        {tabs.map(([key,label]) => (
          <Pressable key={key} accessibilityRole="tab" accessibilityState={{selected:status===key}}
            onPress={()=>{setStatus(key);setPage(0);}}
            style={{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:16,backgroundColor:key===status?theme.mint:theme.card}}>
            <Text style={{fontFamily:theme.bodyBold,fontSize:14,color:key===status?theme.card:theme.ink}}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Input accessibilityLabel="Rechercher une tâche" placeholder="Rechercher par titre" value={query} onChangeText={v=>{setQuery(v);setPage(0);}} />
      <ScrollView key={status + page} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:10,paddingBottom:40}}>
        <P muted>{status==='dismissed' ? 'Tâches annulées, archivées et suggestions écartées, par date de création. Touche une tâche pour la restaurer.' :
          status==='done' ? 'Touche une tâche pour la rouvrir.' : 'Toutes les tâches à faire, même sans date. Ouvre une fiche pour l’annuler.'}</P>
        {busy ? <P>Chargement…</P> : failed ? <Button title="Réessayer le chargement" onPress={()=>setRetry(retry+1)} /> :
          rows.length === 0 ? <P>{query ? 'Aucun résultat dans cette liste.' : 'Aucune tâche dans cette liste.'}</P> :
          rows.slice(0,pageSize).map(t=>(
            <Pressable key={t.id} accessibilityRole="button" onPress={()=>router.push(`/task/${t.id}`)}
              style={{backgroundColor:theme.card,borderColor:theme.hairline,borderWidth:1,borderRadius:18,padding:16,flexDirection:'row',alignItems:'center',gap:10}}>
              <View style={{flex:1,gap:5}}>
                <Text style={{fontFamily:theme.bodyBold,color:theme.ink,fontSize:16}}>{t.title}</Text>
                <Text style={{fontFamily:theme.body,color:theme.muted,fontSize:13}}>
                  {t.done_at ? 'Faite le ' + formatDue(t.done_at) : t.due_at ? 'Prévue le ' + formatDue(t.due_at) : 'Créée le ' + formatDue(t.created_at)}
                </Text>
              </View>
              <Ionicons name={status==='todo'?'chevron-forward':'arrow-undo-outline'} color={theme.mint} size={22} />
            </Pressable>
          ))}
        {!busy && page>0 && <Button title="Page précédente" variant="ghost" onPress={()=>setPage(page-1)} />}
        {!busy && rows.length>pageSize && <Button title="Page suivante" variant="ghost" onPress={()=>setPage(page+1)} />}
      </ScrollView>
    </Screen>
  );
}
