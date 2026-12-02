const {test}=require('node:test')
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')

function ambiente({agora='2026-11-27T08:59:59Z',bloqueado=false,oculto=false,simulacao=false,turno='0600'}={}){
  let atual=agora,intervalo
  const eventos={},eventosJanela={},memoria=new Map()
  class E{
    constructor(tag){this.tag=tag;this.children=[];this.events={};this.attrs={};this.className=''}
    append(...filhos){for(const filho of filhos){filho.pai=this;this.children.push(filho)}}
    setAttribute(n,v){this.attrs[n]=v}
    addEventListener(n,f){this.events[n]=f}
    remove(){this.pai.children=this.pai.children.filter(e=>e!==this)}
  }
  const body=new E('body');body.classList={contains:()=>false}
  const document={body,visibilityState:oculto?'hidden':'visible',createElement:t=>new E(t),getElementById:()=>null,addEventListener:(n,f)=>eventos[n]=f}
  const contexto={Intl,URLSearchParams,Date:class extends Date{constructor(...args){super(...(args.length?args:[atual]))}},document,
    localStorage:{getItem:k=>{if(bloqueado)throw Error('Bloqueado');return memoria.get(k)??null},setItem:(k,v)=>{if(bloqueado)throw Error('Bloqueado');memoria.set(k,v)}},
    window:{location:{search:simulacao?`?simularLembrete=1&turno=${turno}`:''},addEventListener:(n,f)=>eventosJanela[n]=f},requestAnimationFrame:f=>f(),setInterval:f=>{intervalo=f}}
  vm.createContext(contexto)
  contexto.inicializarAvisosSistema=()=>{}
  vm.runInContext(fs.readFileSync('src/public/js/core/lembrete-turno.js','utf8').replace(/^import[^\n]*\n/gm,'').replace(/export function/g,'function'),contexto)
  return {body,document,contexto,eventos,eventosJanela,memoria,mudar:v=>atual=v,tick:()=>intervalo()}
}

test('lembretes usam Brasilia e as duas janelas somente de segunda a sexta',()=>{
  const a=ambiente(),horario=a.contexto.horarioLembrete
  for(const [data,esperado] of [
    ['2026-11-27T08:59:59Z',false],['2026-11-27T09:00:00Z',true],
    ['2026-11-27T09:59:59Z',true],['2026-11-27T10:00:00Z',false],
    ['2026-11-27T10:29:59Z',false],['2026-11-27T10:30:00Z',true],
    ['2026-11-27T11:29:59Z',true],['2026-11-27T11:30:00Z',false],
    ['2026-11-28T10:30:00Z',false],['2026-11-29T10:30:00Z',false],
    ['2026-11-28T09:00:00Z',false],['2026-11-29T09:00:00Z',false],['2026-11-30T09:00:00Z',true]
  ])assert.equal(horario(new Date(data)).ativo,esperado,data)
  assert.equal(horario(new Date('2026-11-27T01:00:00Z')).dia,'2026-11-26')
})

test('inicializacao dos lembretes usa os avisos configurados no servidor',()=>{
 const a=ambiente();let chamadas=0;a.contexto.inicializarAvisosSistema=()=>chamadas++;a.contexto.inicializarLembreteTurno();assert.equal(chamadas,1)
})
