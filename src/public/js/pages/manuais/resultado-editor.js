import {urlFotoResultadoManual} from './ficha.js'
import {criarEditorFotos} from './foto-editor.js'

export function criarEditorResultado({erro,alterar}){
  const el=id=>document.getElementById(id)
  let editor
  return {
    carregar(m){
      editor?.destruir();const raiz=el('fotoResultadoManualEditor');raiz.replaceChildren()
      editor=criarEditorFotos(raiz,{legendasIniciais:m?.foto_resultado_legendas,urlsIniciais:[1,2,3].map(n=>(m?.fotos_resultado_posicoes??(m?.tem_foto_resultado?[1]:[])).includes(n)?urlFotoResultadoManual(m,n):''),erro,alterar})
      el('resultadoManual').value=m?.resultado||''
    },
    dados(){
      const d=editor.dados()
      return {resultado:el('resultadoManual').value.trim(),...Object.fromEntries(Object.entries(d).map(([k,v])=>[k.replace('foto','foto_resultado'),v]))}
    }
  }
}
