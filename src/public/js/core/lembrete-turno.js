import {inicializarAvisosSistema} from './avisos-recebimento.js'

// Cada turno tem uma hora de tolerância para abrir a página ou voltar da suspensão.
export function horarioLembrete(agora = new Date()) {
  const partes = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
    weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(agora).map(p => [p.type, p.value]))
  const minutos = Number(partes.hour) * 60 + Number(partes.minute)
  const turno = minutos >= 360 && minutos < 420 ? '06:00' : minutos >= 450 && minutos < 510 ? '07:30' : null
  return {
    dia: `${partes.year}-${partes.month}-${partes.day}`,
    turno,
    ativo: !['Sat', 'Sun'].includes(partes.weekday) && turno !== null
  }
}

export function inicializarLembreteTurno() {
  inicializarAvisosSistema()
}
