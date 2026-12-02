import {AsyncLocalStorage} from 'async_hooks'
import {Acesso} from './autenticacao'
export const contextoAcesso = new AsyncLocalStorage<Acesso>()
