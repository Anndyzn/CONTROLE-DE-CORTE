import {urlFotoResultadoManual} from './ficha.js'
import {criarEditorFoto} from './foto-editor.js'

export function criarEditorResultado({erro,alterar}){
  const el=id=>document.getElementById(id)
  let editor
  return {
    carregar(m){
      editor?.destruir();const raiz=el('fotoResultadoManualEditor');raiz.replaceChildren()
      editor=criarEditorFoto(raiz,{urlInicial:m?.tem_foto_resultado?urlFotoResultadoManual(m):'',erro,alterar})
      el('resultadoManual').value=m?.resultado||''
    },
    dados(){
      const d=editor.dados()
      return {resultado:el('resultadoManual').value.trim(),foto_resultado:d.foto,remover_foto_resultado:d.remover_foto}
    }
  }
}
