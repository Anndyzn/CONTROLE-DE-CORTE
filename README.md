# Sistema de Controle de Corte

Controle interno da produção têxtil: cortes, ocupação das mesas, operadores,
turnos, folhas produzidas, consumo e peças cortadas. Também organiza códigos
para facilitar o lançamento manual no Sankhya.

## Uso diário

O sistema exige login. A conta **equipe** usa as funções diárias; **admin** também
pode corrigir/excluir registros, reabrir cortes/PIs, padronizar nomes, gerenciar
vínculos Sankhya e arquivar manuais. A equipe também pode criar, editar e
duplicar manuais, com as fotos e legendas. Tecidos com defeito mantém as
ações atuais para a equipe. Os operadores continuam informados nos lançamentos;
a conta compartilhada não identifica qual pessoa estava usando o computador.

A equipe pode corrigir **somente a hora de início de um trabalho ainda aberto**,
informando responsável e motivo. Data, operador e turno permanecem como estavam;
cancelar o início e corrigir produção já lançada continuam restritos ao Admin.
O servidor confere a versão, impede horários futuros e registra antes/depois no
histórico, inclusive a conta compartilhada que fez a correção.

**Solicitar correção:** com um corte aberto na Home ou na Consulta, a equipe pode
clicar em **Solicitar correção**, informar seu nome e descrever o erro. O pedido
não muda produção ou PIs. Em **Admin → Pedidos**, o administrador abre o corte na
aba Correções, faz o ajuste com a justificativa existente e depois responde e
conclui o pedido. Os filtros separam pendentes e atendidos; a equipe consulta a
resposta em **Pedidos deste corte**, no mesmo botão, ou em **Correções** no topo
das telas da equipe. O contador mostra respostas não vistas; a central reúne
**Respostas novas**, **Pendentes** e **Histórico**, sem abrir o corte. **Marcar como
visto** retira o destaque para toda a equipe e mantém a resposta no histórico.
O contador é atualizado a cada 30 segundos com a aba visível, sem som. Reenviar após falha de rede
não duplica o pedido, e respostas concorrentes não sobrescrevem uma resposta salva.

Para retomar produção finalizada, edite o último lançamento no Admin e mude o
status para **Em produção**; a mesa deve estar livre. **Reabrir PIs** é uma ação
separada. Correções em registros existentes podem ser feitas diretamente pelo
Admin, sem transformar o pedido em uma reabertura automática.

Antes de **Confirmar PIs**, a equipe pode editar ou excluir os itens cadastrados.
Essas alterações registram automaticamente a conta, os valores anteriores e os novos
no histórico. Após confirmar, o servidor bloqueia alterações da equipe, inclusive
em telas que ficaram abertas; somente o Admin pode reabrir os PIs para corrigir.

### Configurar os acessos antes de iniciar ou publicar

```powershell
npm.cmd run auth:setup
npm.cmd run dev
```

O primeiro comando pede, no terminal, um **código de ativação da equipe** e as
senhas de **admin** e **teste**, com pelo menos 6 caracteres e sem exibir a digitação.
Salva apenas hashes scrypt em `.auth.local.json`, ignorado pelo Git. Entregue o
código à equipe: na tela de login, **Primeiro acesso da equipe** permite informar
esse código e escolher/confirmar a senha compartilhada. Após criar, todos entram
com o usuário **equipe** e essa senha. O código não serve para os acessos seguintes.
A senha escolhida fica como hash no PostgreSQL e não é apagada por reinício ou deploy;
tentativas simultâneas de cadastro não substituem a primeira senha salva.

Não envie senhas pelo chat nem adicione esse arquivo ao repositório. Para gerar
outro código de ativação e redefinir as senhas de admin/teste, execute
`npm.cmd run auth:setup -- --redefinir` e reinicie o servidor. A troca invalida as
sessões antigas e permite que a equipe escolha outra senha. No Render, atualize
também `AUTH_CREDENTIALS` com o novo arquivo antes de reiniciar. Configurações antigas
com hash direto de equipe continuam aceitas; para habilitar o primeiro acesso,
gere a configuração nova. Não há cadastro livre ou recuperação por e-mail nesta etapa.

**Render:** antes do deploy desta mudança, crie a variável secreta `AUTH_CREDENTIALS`
com o conteúdo JSON de `.auth.local.json` (hashes, não senhas), mantenha
`APP_ENV=producao` e `NODE_ENV=production`. O servidor recusa iniciar sem a
configuração dos acessos. Use o endereço HTTPS do serviço. Em Docker Compose,
forneça também `AUTH_CREDENTIALS` no ambiente do comando Compose.

As sessões duram 12 horas, ficam no PostgreSQL e usam cookies HttpOnly/SameSite;
em HTTPS também usam Secure. Sair revoga a sessão no servidor. Cinco tentativas
por conta/IP em 15 minutos bloqueiam novas tentativas; também há um limite de 30
por IP no período. Toda alteração confere a origem e as permissões no servidor.
O histórico administrativo mantém o responsável informado e registra também a
conta autenticada. Se a sessão expirar durante um formulário, um aviso permite
entrar novamente em outra aba, preservando o preenchimento da tela aberta.
Rascunhos ficam separados por conta e ambiente; os antigos são migrados para
**equipe** no primeiro uso. Sair não apaga os rascunhos daquela conta.

### Ambiente de testes separado, neste PC

Com o Docker Desktop aberto e as senhas já configuradas:

```powershell
npm.cmd run teste:iniciar
```

Abra `http://localhost:3002` e entre com **teste** para simular a equipe ou **admin**
para testar correções. Uma faixa amarela identifica esse ambiente. O comando cria
um PostgreSQL local exclusivo na porta 5434, com volume persistente e banco vazio;
nenhum corte, foto ou cadastro real é importado. Credenciais técnicas locais ficam
em `.teste.local.json`, ignorado pelo Git. Ao encerrar o servidor com Ctrl+C,
o banco permanece disponível; pode ser parado com `docker stop controle-corte-teste-db`.

**teste** não entra em produção, **equipe** não entra no ambiente de testes, e os
cookies de cada ambiente são separados. Para hospedar testes em outro serviço,
use `APP_ENV=teste`, `TEST_DATABASE_URL` de outro banco já inicializado e os hashes
em `AUTH_CREDENTIALS`; o servidor rejeita a mesma identidade de banco quando
`DATABASE_URL` também estiver definida. Não há troca de banco dentro de uma sessão.

Verificação de acesso em PostgreSQL descartável: `npm.cmd run test:acesso`.

### Lançamentos

**Admin → Avisos:** edite a frase e o complemento dos lembretes, adicione/remova
horários (até 10) e escolha segunda a sexta ou todos os dias. Os padrões continuam
06:00 e 07:30 em Brasília. Os lembretes recorrentes ficam disponíveis por uma hora;
desativá-los não impede um aviso avulso. A configuração e os avisos ficam no banco
e são incluídos no backup. Atualizações concorrentes da configuração são recusadas.

Na mesma aba, **Enviar um aviso** permite publicar agora ou agendar uma data/hora
de Brasília, com validade de 15 minutos, 30 minutos, 1 hora ou 2 horas. O histórico
mostra os últimos 20 avisos avulsos e permite cancelar os ativos/agendados.
O envio pode ser repetido após falha de rede sem duplicar o aviso.

Os computadores consultam os avisos a cada 15 segundos com a página visível, e
ao voltar para ela. O relógio do servidor define a disponibilidade; não há envio
de push com o navegador fechado. Avisos simultâneos são exibidos em sequência.
**Entendi/Fechar** dispensa somente naquela estação/conta, inclusive nas outras
abas dela. O som toca uma vez por aviso e pode ser silenciado naquele computador.
O navegador precisa liberar áudio após interação; há **Ativar som** no aviso e
**Testar som neste PC** no Admin. O teste de som não envia uma mensagem para a equipe.

1. Crie um corte em uma mesa livre, usando as sugestões de nomes existentes.
2. Use **Assumir** para registrar operador, turno e início do trabalho.
3. Ao lançar a produção, confirme o início e informe término real, folha final
   e se o corte continua em produção ou foi finalizado.
4. Após finalizar, cadastre os PIs com modelo, cor, tecido, consumo e quantidade;
   confira os itens e confirme os PIs.
5. No **Sankhya**, confira os produtos, copie os códigos e marque manualmente
   os produtos que já foram lançados no ERP.

O servidor impede valores negativos, folha final menor que a inicial, produção
em cortes finalizados e criação de outro corte em mesa ocupada.

## Recursos por tela

As telas compartilham espaçamentos, ações e destaque de foco. Na Home, a mesa
com trabalho iniciado hoje destaca operador e horário, mantendo a última produção
separada. Na Consulta, filtros ficam no topo e, em telas de computador, os detalhes
abrem ao lado dos resultados; **Fechar detalhes** preserva a busca. Também é
possível abrir uma linha com Enter ou Espaço. No Sankhya, os PIs ficam agrupados
por cor, com códigos destacados e situação por PI; copiar continua sem marcar
um lançamento. Em Tecidos, o primeiro registro de cada NF resume as peças e
metros daquela página e a seleção fica próxima da tabela. No Admin, as seções
Correções, Nomenclaturas e Histórico têm uma orientação curta por área.
Os cartões dos Manuais exibem miniatura do resultado (ou de uma peça), versão e
componentes. As imagens são carregadas conforme se aproximam da área visível.
Nos cartões dos Manuais, o menu **⋯** oferece Editar, Duplicar e Arquivar. Duplicar
cria outra ficha com produto/versão próprios e copia peças, medidas, observações e
fotos; alterações posteriores na cópia não mudam a original. O envio pode ser
repetido após falha de rede sem criar outra cópia. Um original alterado durante
a conferência exige atualizar a lista antes de duplicar.
Na Consulta, os detalhes têm abas **Resumo**, **Produção** e **PIs**, sem limpar a
busca nem os dados ao alternar. Em tabelas das outras áreas, a primeira coluna
e as ações permanecem visíveis ao rolar para os lados no computador.
**Ver foto** e **Ampliar foto** oferecem zoom, giro de 90° e ajuste à tela. Esses
controles alteram somente a visualização, mantendo o arquivo e a impressão originais.

**Manuais de corte:** cadastre uma ficha por nome de produto e variação opcional
(por exemplo, Casal ou Queen). Dentro da ficha, **Adicionar peça** identifica
componentes como Blazer e Vestido, cada um com suas medidas, orientações e até 3 fotos
do risco. A nomenclatura do produto permanece igual. Para uma peça só, seu nome
é opcional; para várias, cada uma precisa de um nome diferente (até 6 peças).
Abaixo das peças, **Resultado do corte** reúne observações gerais e até 3 fotos
opcionais do corte completo. Esses campos também aparecem na consulta e na
impressão, quando preenchidos. Cada foto segue o limite de 2 MB.
As fotos já cadastradas aparecem na edição, com **Ver foto**, **Substituir foto**,
**Tirar foto** e **Excluir foto**. A câmera é oferecida nos dispositivos compatíveis;
no computador, o seletor de arquivos continua disponível. Use **Adicionar foto** para abrir mais espaços, até 3 por bloco. A última foto escolhida
substitui apenas a imagem daquele espaço ao salvar o manual. Fotos de câmera maiores que 2 MB são
ajustadas no navegador (originais de até 30 MB), mantendo o limite de armazenamento.
**Desfazer** recupera a foto cadastrada antes de salvar a alteração.
Cada imagem pode ter uma **Legenda (opcional)** de até 200 caracteres, como
“Frente do blazer”. A legenda aparece na consulta, ao ampliar e na impressão,
e acompanha a foto ao duplicar a ficha. Excluir uma foto também limpa sua legenda ao salvar.
Use o mesmo nome do corte, sugerido enquanto digita. No corte selecionado, **Ver
manual** abre as fichas correspondentes sem limpar os lançamentos; escolha a
variação e consulte ou imprima. As medidas são texto livre e devem incluir as
unidades. A foto é opcional (JPG, PNG ou WebP, até 2 MB), armazenada no banco e
incluída no backup completo. Cada peça pode ter até 3 fotos, todas disponíveis na consulta e na impressão. Editar mantém as fotos existentes até substituí-las ou
marcar sua remoção. Arquivar retira a ficha da consulta e preserva o registro.
Se duas pessoas editarem a mesma ficha, a segunda gravação é bloqueada para
evitar sobrescrever uma alteração sem conferência.

A navegação usa um menu lateral que pode ser recolhido e lembra a preferência neste
navegador. Na Home, a busca fica compacta acima das mesas. Abrir um corte destaca a
área de lançamento; **Voltar às mesas** e **Continuar corte** alternam a visualização
sem limpar os campos ou o corte selecionado, recuperando a posição de rolagem.
No corte, a barra de atalhos leva a Produção, PIs e Histórico. Os painéis de andamento,
finalizados e PIs pendentes lembram se foram deixados abertos ou recolhidos neste
navegador. As animações respeitam a preferência por movimento reduzido do computador.
As mesas destacam **Assumir hoje** ou **Concluir trabalho**, conforme o início pendente.
O cartão do corte indica o próximo passo; o início confirmado aparece resumido e
as correções ficam em **Editar início**, mantendo os campos finais em preenchimento.
Junto a **Salvar produção**, um resumo acompanha o preenchimento com operador,
mesa, horários, data, turno, folhas e situação, indicando término no dia seguinte
quando atravessa a meia-noite. O resumo não altera os dados nem substitui as validações.
Ao assumir, o último operador e turno registrados com sucesso neste navegador são
sugeridos para conferência. Datas e horários reais não são reaproveitados.
De segunda a sexta, às 06h e às 07h30 de Brasília, lembretes na tela oferecem **Ver mesas**.
Eles também aparecem ao abrir ou retomar o sistema na hora seguinte ao início de cada
turno (06h–07h e 07h30–08h30). Fechar um não dispensa o outro. Cada lembrete pode ser
fechado até o próximo dia útil neste navegador. Depende de o sistema estar aberto; não é
uma notificação do Windows. A preferência é compartilhada entre abas deste navegador.
Nas tabelas, quantidades e metragens ficam alinhadas à direita; nomes longos quebram
linha e os cabeçalhos acompanham a rolagem. Atualizações preservam a lista visível
quando o contexto continua o mesmo, com aviso explícito se forem mantidos dados
anteriores por falha na consulta. Trocar a aba de tecidos limpa as ações da aba anterior.
Leituras independentes de histórico, PIs, resumo e catálogo são iniciadas em paralelo.
Requisições GET simultâneas para o mesmo endereço compartilham a rede, com objetos
separados para cada consumidor; não há cache persistente de resultados, e gravações
invalidam o compartilhamento anterior. A Consulta mantém detalhes, paginação e filtros
aplicados durante atualizações em segundo plano. A biblioteca de tempo real carrega
separadamente, sem bloquear a abertura da Home e da Consulta. No Sankhya, uma falha
ao carregar o corte oferece **Tentar novamente**.
O menu horizontal original permanece disponível se o módulo de
layout não carregar.

- **Início:** ocupação das mesas, última produção, trabalho iniciado, cortes em
  andamento, busca por número e finalizados de hoje ou até dois dias anteriores.
  O cartão **Cortes finalizados sem PIs** acompanha cortes sem itens cadastrados,
  dentro do marco de acompanhamento; históricos excluídos não geram cobranças retroativas.
- **Produção:** início pendente pode ser corrigido ou cancelado com responsável
  e motivo. Inícios de dias anteriores sem produção lançada aparecem destacados.
- **Rascunhos:** cadastro, produção e PIs podem ser recuperados no mesmo navegador.
  Restaurar não envia dados; o sistema verifica se o estado atual permite a recuperação.
- **Consultar:** filtros mantidos no navegador, histórico e Excel dos resultados
  filtrados, com abas Cortes, Produção e PIs.
- **Sankhya:** fila de pendentes e lançados, vários produtos por PI, componentes
  de conjuntos e cópia de códigos. Produtos podem ser aplicados às outras cores
  do mesmo modelo e tecido, preservando escolhas existentes.
- **Admin:** correções, reaberturas, exclusões, padronização de nomes e nomenclaturas
  sem vínculo. Histórico com antes/depois, responsável e motivo; padronizações
  realizadas juntas aparecem agrupadas.
- **Tecidos com defeito:** uma peça ou rolo por registro, com NF, tecido, cor opcional,
  metros, um ou mais defeitos e observação. Pendentes podem ser impressos em A4 paisagem.
  Resolver mantém o registro em Resolvidos; reabrir devolve às pendências. O histórico
  de atendimento é preservado no banco, incluindo observações de resoluções anteriores.
  A lista acompanha cadastros e atendimentos de outras abas por eventos do servidor,
  com reconexão e conferência automática a cada 15 segundos. Atualizações preservam
  os campos preenchidos, filtros e atendimento aberto. Ao fechar o atendimento,
  as mudanças pendentes são carregadas. O indicador no cabeçalho mostra a conexão.
  **Excluir**, ao lado de Resolver/Reabrir, pede confirmação e retira somente aquela
  peça das listas, totais e impressão. O registro e seu histórico ficam preservados
  no banco com data de exclusão; a alteração também é avisada às outras telas.
  Marque até 200 peças pendentes e use **Resolver selecionadas** para aplicar uma
  observação comum. O cabeçalho marca somente a página atual; a seleção permanece
  ao paginar e é limpa ao mudar filtros/abas ou clicar em Atualizar. O servidor
  confere todas as versões antes de atender: um conflito ou falha desfaz o lote inteiro.

O lançamento no Sankhya continua manual: este sistema não cria OPs nem movimenta
estoque. O catálogo de códigos é local. Não há autenticação; o responsável nas
alterações é informado pela pessoa.

## Executar localmente

Requisitos: Node.js 22, npm e conexão com o PostgreSQL do projeto provisionado.
O CI também testa o sistema em Node.js 24.

```powershell
npm.cmd ci
Copy-Item .env.example .env
```

Preencha `DATABASE_URL` no `.env` com a conexão autorizada e execute:

```powershell
npm.cmd run dev
```

Acesse **http://localhost:3000**. A porta pode ser definida por `PORT`.
Em outros shells, use `npm` no lugar de `npm.cmd`.
O comando `dev` não reinicia automaticamente após alterações no backend.

O servidor prepara as estruturas auxiliares de histórico, trabalhos e Sankhya.
As tabelas principais `cortes`, `producao` e `itens_corte` precisam existir antes,
em banco provisionado ou restaurado de backup verificado. A conexão precisa
poder preparar as estruturas auxiliares. O arquivo legado `.sql` não é uma
migração completa da versão atual.

Se o `.env` local apontar para produção, gravações locais também alteram os dados
de produção. Use banco separado para experimentos.

Para executar a versão compilada:

```powershell
npm.cmd run build
npm.cmd start
```

## Verificação

```powershell
npm.cmd test
npm.cmd run test:padronizacao
npm.cmd run test:backup
npm.cmd run test:tecidos
```

- `test`: compila e executa testes unitários e de interface simulada, sem banco real.
- `test:padronizacao`: integração com PostgreSQL 17 descartável, incluindo nomes,
  vínculos, acompanhamento e trabalhos iniciados.
- `test:backup`: testa backup e recuperação com dados fictícios em banco isolado.
- `test:tecidos`: testa cadastro, reenvio, concorrência, resolução, reabertura e
  impressão dos tecidos em PostgreSQL descartável; também exige Docker disponível.

Os dois testes de integração exigem Docker disponível. O script manual
`tests/integracao-sankhya-nomes.cjs` verifica planos SQL em transação somente leitura
usando `DATABASE_URL`; não faz parte da suíte automática.
O GitHub Actions executa as verificações em pushes e pull requests, sem credenciais de produção.

### Dependências

Use `npm.cmd ci` para instalar as versões verificadas do `package-lock.json`.
A ferramenta de desenvolvimento é `ts-node`; compilador e tipos ficam nas dependências
de desenvolvimento. O `overrides` do ExcelJS fixa `uuid` em `11.1.1`, versão corrigida
que mantém a API CommonJS usada pela biblioteca. Ao atualizar o ExcelJS, reavalie
esse ajuste e confira a geração e leitura dos arquivos Excel.
Aviso do mantenedor: [correção do uuid](https://github.com/uuidjs/uuid/security/advisories/GHSA-w5hq-g745-h8pq).

## Backup e publicação

```powershell
npm.cmd run backup:create
npm.cmd run backup:status
```

Consulte [Backup e recuperação](docs/backup-e-recuperacao.md) para requisitos,
agendamento diário, verificação e restauração protegida. A rotina local depende
do computador disponível. Backups e `.env` não devem ser versionados.

No Render: configure `DATABASE_URL`, build `npm ci && npm run build` e inicialização
`npm start`. O servidor usa a variável `PORT` fornecida pelo ambiente.
**On Commit** publica sem aguardar testes. Para aguardar o GitHub Actions, use
**After CI Checks Pass** após confirmar uma execução verde. Confira o commit no deploy.

A configuração Docker existente é de desenvolvimento. Para subir apenas o app:
`docker compose up --build app`. O serviço opcional `cloudflared` depende de
`CLOUDFLARE_TOKEN` e não é necessário no Render.

## Estrutura

| Caminho | Conteúdo |
| --- | --- |
| `src/server.ts` | Inicialização do Express e das estruturas auxiliares |
| `src/routes/` | Rotas HTTP e validação das operações |
| `src/services/` | Regras compartilhadas, transações e histórico |
| `src/public/` | HTML, CSS, JavaScript e catálogo local Sankhya |
| `scripts/` | Backup, recuperação e agendamento |
| `tests/` | Testes unitários e integrações isoladas |
| `docs/` | Procedimentos e documentação funcional |
| `.github/workflows/` | Verificação automática no GitHub |

Backend: Node.js, Express e TypeScript. Banco: PostgreSQL/Supabase.
Frontend: HTML, CSS e JavaScript com módulos.

## Documentação complementar

- [Padronização de nomes](docs/padronizacao-nomes.md)
- [Apoio ao lançamento no Sankhya](docs/integracao-sankhya.md)
- [Backup e recuperação](docs/backup-e-recuperacao.md)

Quando existe trabalho assumido em um dia anterior sem produção lançada, a mesa destaca **Produção anterior pendente** com operador, turno e data. Use **Lançar produção anterior**, confira o início original e informe término e folha final. Um novo início só é liberado após concluir esse lançamento; a data da última produção, sozinha, não significa pendência.

**Lembrete de saída:** de segunda a quinta, 15h45 (saída 16h) e 17h15 (saída 17h30); sexta, 14h45 (saída 15h) e 16h15 (saída 16h30), horário de Brasília. Aparece apenas com trabalhos abertos, até a saída; não aparece aos fins de semana. Lista mesa, corte, operador e data, com **Abrir lançamento** na mesma aba (na tela inicial, abre o corte sem recarregar a página). A conta compartilhada recebe a lista geral de pendências. Usa o som e a dispensa por computador dos demais avisos e não salva produção automaticamente. Requer o sistema aberto e conexão.

**Preparar risco ou cortar:** escolha a atividade apenas no primeiro início do corte. Nos próximos turnos a etapa é mantida automaticamente; depois de começar o corte não é possível assumir risco novamente. Trabalhos antigos continuam identificados como Corte. Assumir já registra o início: ao abrir um único trabalho atual, a tela usa esse horário sem uma segunda confirmação. O risco usa um lançamento por turno, com horário final e **O risco ficou pronto?**. Ao salvar **Não**, uma linha de risco é registrada sem alterar as folhas; o próximo operador assume e continua a preparação em outro turno. Ao salvar **Sim**, a linha de risco é registrada e o corte começa no horário final informado, com o mesmo operador e turno, numa única transação. Lançamentos anteriores pendentes e campos em preenchimento continuam exigindo conferência. Histórico, consulta e Excel identificam cada turno e separam os tempos de risco e corte. São tempos entre os horários informados, sem desconto automático de intervalos.
