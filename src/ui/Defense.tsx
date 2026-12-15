import {useMemo,useState} from 'react';
import {expedition} from '../content/expedition.ts';
import type {City} from '../domain/city.ts';
import {defense,defenseKey} from '../domain/defense.ts';
import {browserStorage} from '../persistence/browser.ts';

export function Defense({city}:{city:City}){
  const level=expedition!;
  const task=useMemo(()=>defense(level,city),[level,city]);
  const [guess,setGuess]=useState<number>();
  const [saved,setSaved]=useState(false);
  if(!task)return null;
  const correct=guess===task.after;
  return <section className="viva">
    <small>方案答辩　 /　 单变量实验</small>
    <p>保持当前人口和其他设施不变，在本关考验下，若撤去{task.name}，{task.label}将变成多少？</p>
    {task.choices.map(n=><button key={n} disabled={guess!==undefined}
      className={n===guess?'':'alt'} onClick={()=>{
        setGuess(n);
        if(n===task.after){
          try{const port=browserStorage();port?.setItem(defenseKey(level),'1');setSaved(!!port);}catch{setSaved(false);}
        }
      }}>{n} 人</button>)}
    {guess!==undefined&&<p role="status"><b>{correct?(saved?'已获答辩印章':'预测正确 · 本机未保存'):'再看一次对照'}　{task.base} → {task.after} 人</b><br/>{task.mechanism} 本次推演没有拆除实际建筑。</p>}
  </section>;
}
