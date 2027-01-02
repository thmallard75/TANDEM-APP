import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useStore } from '@/lib/store';
import { supabase } from '@/lib/supabase';
import { formatDue } from '@/lib/dates';
import { theme } from '@/lib/theme';
import type { Task } from '@/lib/types';
import { Button, P } from './ui';

export function nextDate(task: Task) {
  if (!task.repeat || !task.due_at) return null;
  const date = new Date(task.due_at);
  if (task.repeat === 'monthly') {
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth()+1);
    const end = new Date(date.getFullYear(),date.getMonth()+1,0).getDate();
    date.setDate(Math.min(day,end));
  } else date.setDate(date.getDate() + (task.repeat === 'weekly' ? 7 : 14));
  return date;
}

export function CancelTask({ task, full, onChange }: { task: Task; full?: boolean; onChange?: (task:Task)=>void }) {
  const { me, load, celebrate } = useStore();
  const [open,setOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  if (task.status !== 'todo' || !me || me.household_id !== task.household_id) return null;
  const next = nextDate(task);
  function close() { if (!busy) setOpen(false); }

  async function cancel(onlyOnce:boolean) {
    if (busy || (onlyOnce && !next)) return;
    setBusy(true);
    setError('');
    try {
      // La répétition est portée par la tâche courante. Sauter une date ne crée
      // ni tâche réalisée ni seconde série.
      const change = onlyOnce && next ? {due_at:next.toISOString()} : {status:'dismissed'};
      let q = supabase.from('tasks').update(change).eq('id',task.id)
        .eq('household_id',task.household_id).eq('status','todo');
      q = task.due_at ? q.eq('due_at',task.due_at) : q.is('due_at',null);
      q = task.repeat ? q.eq('repeat',task.repeat) : q.is('repeat',null);
      const {data,error:problem} = await q.select('*').maybeSingle();
      if (problem || !data) {
        setError('Annulation non confirmée. Actualise ton planning et vérifie cette tâche.');
        return;
      }
      setOpen(false);
      onChange?.(data);
      celebrate(onlyOnce ? 'Occurrence annulée · Prochaine date ' + formatDue(next!) : 'Tâche annulée · Restaurer dans Historique');
      await load();
    } catch { setError('Vérifie ta connexion et actualise le planning.'); }
    finally { setBusy(false); }
  }
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={'Annuler la tâche ' + task.title}
        onPress={()=>{setError('');setOpen(true);}}
        style={{minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:6,borderRadius:14,backgroundColor:full?theme.accentSoft:'transparent'}}>
        <Text style={{fontSize:full?16:13,color:theme.accent,fontFamily:theme.bodyBold}}>{full?'Annuler cette tâche':'Annuler'}</Text>
      </Pressable>
      {open && <Modal visible transparent animationType="fade" onRequestClose={close}>
        <View style={{flex:1,justifyContent:'center',alignItems:'center',padding:18,backgroundColor:'rgba(12,28,30,0.55)'}}>
          <View style={{backgroundColor:theme.card,borderRadius:22,width:'100%',maxWidth:420,maxHeight:'90%'}}>
            <ScrollView contentContainerStyle={{padding:20,gap:12}}>
              <Text style={{fontFamily:theme.display,color:theme.ink,fontSize:24}}>Annuler cette tâche ?</Text>
              <Text style={{fontFamily:theme.bodyBold,color:theme.ink,fontSize:16}}>{task.title}</Text>
              {task.due_at && <P muted>{formatDue(task.due_at)}</P>}
              <P>Elle ne comptera pas comme faite.{task.source === 'calendar' ? ' L’agenda d’origine reste inchangé.' : ''}</P>
              {next && <P muted>Pour cette fois seulement, la tâche passera au {formatDue(next)}.</P>}
              {!!error && <P>{error}</P>}
              {next && <Button title="Annuler cette fois" onPress={()=>cancel(true)} loading={busy} />}
              <Button title={task.repeat?'Annuler toute la série':'Confirmer l’annulation'} variant={next?'ghost':'primary'} onPress={()=>cancel(false)} loading={busy} />
              <Button title="Garder la tâche" variant="quiet" onPress={close} />
            </ScrollView>
          </View>
        </View>
      </Modal>}
    </>
  );
}
