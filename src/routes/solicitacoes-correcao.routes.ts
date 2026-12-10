import {Router, Response} from 'express'
import {ErroRegra} from '../services/corte-bloqueado'
import {criarSolicitacao, listarSolicitacoes, atenderSolicitacao,resumoCorrecoes,caixaCorrecoes,marcarRespostaVista} from '../services/solicitacoes-correcao'
const router = Router()
function falha(res: Response, erro: unknown) {
  if (erro instanceof ErroRegra) return res.status(erro.status).json({erro: erro.message})
  return res.status(500).json({erro: 'Não foi possível concluir o pedido. Tente novamente.'})
}
router.post('/solicitacoes-correcao', async (req, res) => {try {res.status(201).json({pedido: await criarSolicitacao(req.body)})} catch(e) {falha(res,e)}})
router.get('/solicitacoes-correcao', async (req, res) => {try {res.json(await listarSolicitacoes(req.query,false))} catch(e) {falha(res,e)}})
router.get('/solicitacoes-correcao/resumo',async(req,res)=>{try{res.json(await resumoCorrecoes())}catch(e){falha(res,e)}})
router.get('/solicitacoes-correcao/caixa',async(req,res)=>{try{res.json(await caixaCorrecoes(req.query))}catch(e){falha(res,e)}})
router.put('/solicitacoes-correcao/:id/visto',async(req,res)=>{try{res.json({pedido:await marcarRespostaVista(req.params.id,req.body)})}catch(e){falha(res,e)}})
router.get('/admin/solicitacoes-correcao', async (req, res) => {try {res.json(await listarSolicitacoes(req.query,true))} catch(e) {falha(res,e)}})
router.put('/admin/solicitacoes-correcao/:id/atender', async (req, res) => {try {res.json({pedido: await atenderSolicitacao(req.params.id,req.body)})} catch(e) {falha(res,e)}})
export default router
