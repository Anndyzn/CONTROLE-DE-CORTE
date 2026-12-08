import db from '../database-pg'
import {PoolClient} from 'pg'

// O relógio vem do servidor; a janela vai de 15 minutos antes até a saída.
export function janelasExpediente(agora:Date) {
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{
    timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
  }).formatToParts(agora).map(p=>[p.type,p.value]))
  if(['Sat','Sun'].includes(p.weekday))return []
  const dia=`${p.year}-${p.month}-${p.day}`,minutos=Number(p.hour)*60+Number(p.minute)
  const saidas=p.weekday==='Fri'?[15*60,16*60+30]:[16*60,17*60+30]
  return saidas.flatMap((saida,i)=>{
    if(minutos<saida-15||minutos>=saida)return []
    const instante=(minuto:number)=>new Date(agora.getTime()+(minuto-minutos)*60000-Number(p.second)*1000-agora.getUTCMilliseconds()).toISOString()
    const horario=`${String(Math.floor(saida/60)).padStart(2,'0')}:${String(saida%60).padStart(2,'0')}`
    return [{id:`expediente:${dia}:${i}`,dia,equipe:i===0?'06:00':'07:30',horario,inicio_em:instante(saida-15),fim_em:instante(saida)}]
  })
}

export async function obterLembretesExpediente(agora:Date,som:boolean,consulta:Pick<PoolClient,'query'>=db) {
  const janelas=janelasExpediente(agora)
  if(!janelas.length)return []
  const r=await consulta.query(`SELECT t.id,t.numero_corte,t.mesa,t.operador,t.turno,t.atividade,
    TO_CHAR(t.data_trabalho,'YYYY-MM-DD') AS data
    FROM trabalhos_corte t JOIN cortes c ON c.numero=t.numero_corte
    WHERE t.status='EM_TRABALHO' AND t.data_trabalho<=$1::date AND c.itens_finalizados=0
      AND COALESCE((SELECT p.status FROM producao p WHERE p.numero_corte=c.numero ORDER BY p.id DESC LIMIT 1),'')<>'FINALIZADO'
    ORDER BY t.data_trabalho,t.iniciado_em,t.id LIMIT 100`,[janelas[0].dia])
  if(!r.rows.length)return []
  return janelas.map(j=>({...j,tipo:'expediente',som,
    titulo:'Antes de sair, lance sua produção',
    mensagem:`Equipe das ${j.equipe}: saída às ${j.horario}. Confira os trabalhos pendentes abaixo. Informe o término real e a folha final de cada trabalho.`,
    trabalhos:r.rows
  }))
}
