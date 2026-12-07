# Notes App

Painel de supervisão: To Do com IA, tarefas recorrentes, agenda, Passaporte, APE, Feedbacks, Manutenção, Indicadores, Documentos, Compras, Atas e reuniões, progresso semanal e assistente.

O app não tem servidor nem banco de dados: é só um site. Ele funciona no navegador do celular e pode ser instalado na tela de início.

## Publicar no GitHub Pages (uma vez)

1. Entre no GitHub e crie um repositório novo, por exemplo `minha-rotina`. Ele pode ser público.
2. Clique em **Add file › Upload files**. Arraste **o conteúdo** desta pasta: `index.html`, `sw.js`, `manifest.webmanifest`, `README.md` e as pastas `css`, `js` e `icons`. Depois clique em **Commit changes**.
   - O `index.html` precisa ficar na raiz do repositório, e não dentro de outra pasta.
   - **Nunca envie a pasta `dados`.** Ela guarda os seus dados pessoais, e o repositório pode ser público.
3. Vá em **Settings › Pages**. Em *Branch*, escolha `main` e a pasta `/ (root)`, depois clique em **Save**.
4. Em 1 ou 2 minutos aparece o link, algo como `https://seu-usuario.github.io/minha-rotina/`.
5. Abra o link no celular:
   - no **iPhone** (Safari): Compartilhar › **Adicionar à Tela de Início**;
   - no **Android** (Chrome): menu ⋮ › **Instalar app** (ou **Adicionar à tela inicial**).

## Onde ficam os seus dados

- Tudo o que você preenche fica salvo **no próprio celular**, no armazenamento do navegador, ligado ao endereço do app.
- Atualizar os arquivos no GitHub **não apaga nada**. O app só acrescenta campos novos quando precisa; nunca apaga dados antigos.
- Para não perder nada:
  1. **Não mude o endereço**: não renomeie o repositório e não troque o usuário do GitHub. Se o endereço mudar, o celular entende que é outro app e começa vazio. Se precisar mudar, use o backup.
  2. Faça um **backup** de vez em quando, em **Configurações › App › Exportar**. Para restaurar ou trocar de celular, use **Importar**.
  3. Se você instalou na tela de início, use sempre o app instalado. O iPhone guarda dados separados para o Safari e para o app instalado.

### Pasta `dados` (compartimento dos dados no computador)

- No **computador (Chrome ou Edge)**, vá em **Configurações › App › Escolher a pasta de dados** e selecione a pasta `dados` deste projeto. O app passa a salvar sozinho, a cada alteração:
  - `dados/minha-rotina-dados.json`: a versão mais recente;
  - `dados/backups/minha-rotina-AAAA-MM-DD.json`: uma cópia por dia.
- No **celular**, o navegador não grava em pastas. Use **Exportar** e guarde o arquivo em `dados/backups`.
- Sem a nuvem, celular e computador **não se sincronizam sozinhos**. Para passar os dados de um para o outro, use Exportar e Importar (Importar substitui os dados do aparelho) ou ligue a nuvem (abaixo).
- Para proteger a pasta, deixe-a sincronizada com OneDrive ou Google Drive. Mais detalhes em `dados/LEIA-ME.txt`.

### Nuvem: computador e iPhone com os mesmos dados

Com a nuvem ligada, as mudanças passam de um aparelho para o outro em poucos segundos, junto com as fotos e os anexos. A nuvem é um projeto **gratuito no Supabase** criado por você, e só você tem acesso a ele.

1. Crie uma conta em **supabase.com** e um **New project** (região São Paulo).
2. Em **SQL Editor › New query**, cole o script de **Configurações › App › Sincronizar na nuvem › Passo a passo › Copiar script** e clique em **Run**.
3. Em **Authentication › Users › Add user › Create new user**, crie seu e-mail e senha e marque **Auto Confirm User**.
4. Em **Project Settings › API**, copie o **Project URL** e a chave **anon public**.
5. **No computador primeiro**: Configurações › App › preencha os campos › **Entrar**. Os dados sobem para a nuvem. Depois clique em **Enviar anexos deste computador para a nuvem** (uma vez).
6. **No iPhone**: abra o link do GitHub Pages no Safari › Compartilhar › **Adicionar à Tela de Início**. Abra o app instalado, vá em Configurações › App, preencha igual e escolha **Usar os dados da nuvem neste aparelho**.

Observações:
- Se dois aparelhos mudarem coisas diferentes ao mesmo tempo, o app junta as duas mudanças. Se mudarem o mesmo campo, vale a do aparelho que salvou por último.
- Sem internet, o app continua funcionando e envia as mudanças quando a conexão voltar.
- No plano gratuito, o Supabase **pausa o projeto após cerca de 1 semana sem uso**. Basta entrar no site do Supabase e clicar em **Restore**. Com uso diário, isso não acontece.
- A pasta `dados` e os backups continuam funcionando normalmente no computador.

## App do computador (Windows)

É um programa de verdade: **`programa/Notes App.exe`**. Clica, abre, usa.

- **Abrir:** clique no atalho **Notes App**, na Área de Trabalho ou no Menu Iniciar. O programa abre numa janela própria, com ícone, título, botões de minimizar, maximizar e fechar, e o nome na barra de tarefas. Ele lembra o tamanho e a posição da janela.
- Se você clicar de novo com o programa já aberto, ele só traz a janela para a frente, sem abrir outra.
- Ao fechar no **X**, ele grava o que estiver pendente e encerra tudo. Nada fica rodando escondido.
- **Dados:** são salvos sozinhos em `dados/minha-rotina-dados.json`, com uma cópia por dia em `dados/backups/`.
- O servidor que entrega o app e grava os dados fica **dentro do próprio programa**. Ele só aceita conexões do próprio computador.
- Usa o componente **Microsoft Edge WebView2**, que já vem no Windows 10 e 11. Se faltar, o programa avisa e abre a página oficial para instalar.
- **Recompilar** (só se `programa/src/MinhaRotina.cs` mudar): botão direito em `programa/compilar.ps1` › **Executar com o PowerShell**.
- **Criar o atalho de novo** (por exemplo, se você mudar a pasta de lugar): botão direito em `computador/criar-atalho.ps1` › **Executar com o PowerShell**.
- A versão anterior (`computador/abrir.vbs` + `computador/servidor.ps1`) continua na pasta como alternativa, e o `servidor.ps1` também é usado para testes.
- O app do computador e o do celular têm **cópias separadas** dos dados. Para passar de um para o outro, use Exportar e Importar.
- As pastas `computador` e `programa` não precisam ir para o GitHub.
- **Atualização imediata:** com o app aberto pelo atalho, qualquer mudança nos arquivos do app (HTML, CSS, JS, ícones) recarrega a janela sozinha em cerca de 2 segundos. Se houver um formulário aberto, ele espera você fechar.
- **Ícone:** a arara-azul de `icons/arara-original.png`, dentro de um quadrado arredondado. `computador/gerar-icones.ps1` gera, a partir dela, os ícones do app (`icons/`) e o do atalho (`computador/minha-rotina.ico`). Para trocar o desenho, substitua essa imagem, rode `gerar-icones.ps1`, depois `programa/compilar.ps1` (o ícone fica dentro do programa) e por fim `criar-atalho.ps1`.

## Visual e navegação (versão 3, estilo Obsidian)

- O visual é limpo e neutro: cinzas, um roxo de destaque, bordas finas e nada de sombras.
- **Tema claro e escuro:** o botão de lua ou sol, no topo, troca o tema. Na primeira vez, o app segue o tema do sistema.
- **Janelas de opções:** não fecham ao clicar fora delas (nem ao selecionar um texto e soltar o mouse fora). Fecham pelo **X**, por **Cancelar/Salvar** ou pela tecla **Esc**. **Enter** num campo confirma (é o mesmo que o botão principal: Salvar, Criar, Colocar em Aguardando…); em textos de várias linhas, use **Ctrl+Enter**. Os calendários de data não "pulam" mais enquanto você escolhe a data.
- **Computador:** barra lateral com a lista das telas, com o grupo Operação, e topo com a pesquisa. **Clique e arraste** qualquer item do menu (ou um título de grupo) para pôr na ordem que quiser, inclusive levando um item para outro grupo; a ordem fica salva. Um clique simples continua abrindo a tela. Os formulários abrem como janelas flutuantes.
- **Celular:** topo com menu ☰ e pesquisa. O menu mostra a mesma lista. Os formulários sobem de baixo.
- **Início = Meu dia:** a tela inicial mostra o seu dia. **Pendências do dia** (semanais/mensais do dia, tarefas do dia e atrasadas), com o campo **Incluir no dia** (ex.: "ligar para o fornecedor às 15h") e o botão **Puxar do To Do**. À direita: **Fim do dia**, **Atividades** com as abas **Diárias**, **Semanais** e **Mensais** (as mensais mostram quantas faltam no mês; o campo cria uma nova atividade do tipo da aba) e as **Sugestões para amanhã**, ordenadas por prioridade e vindas de várias abas: To Do, Pessoas, Feedbacks, Manutenção, Documentos, Extintores e Indicadores. No topo, discreto: a data por extenso ("Sexta-feira, 4 de dezembro"), a semana ao lado e a barra longa de progresso (0 a 100%). **Clique na barra** para ver o **histórico**: médias (7 dias, 4 semanas e sucesso da semana), o percentual de cada um dos últimos 28 dias e de cada uma das últimas 12 semanas; clique num dia ou semana para abri-lo. Na semana: clique em qualquer dia; as setinhas ‹ › passam de semana, o botão Hoje volta, e as setas ← → do teclado passam de um dia para outro. O pontinho em cada dia mostra se ele foi encerrado (cor do percentual) ou tem pendências (cinza). **Encerrar o dia** mostra o percentual e pede o novo prazo de cada pendência: amanhã, outra data ou janela da semana. O painel antigo (indicadores, To Do e recorrentes) continua em **Painel**, na barra lateral. **Ordem dos cartões:** clique no título de um cartão (a faixa de cima) e arraste, ou use a barrinha no topo, para pôr na ordem que quiser, em cada coluna; a ordem fica salva. Pelo teclado: foque a alça (Tab) e use as setas ↑ ↓.
- **Compras:** duas abas, **A comprar · Recebido**, e as **↻ Recorrentes** na coluna ao lado (com o botão Nova). Cada item tem um botão ao lado para atualizar o status: **Comprei** (fica *Pedido feito · aguardando chegar*) e depois **Chegou** (vai para Recebido). Em A comprar ficam também os botões **Montar carrinho** e **Copiar**. Uma linha mostra o percentual em dia no mês de cada loja. Quando não dá para seguir, o item vai para Aguardando **sempre com um motivo** (Aguardando orçamento, Aguardando aprovação, Sem estoque no fornecedor, Fornecedor não respondeu, Atraso na entrega, Sem verba no momento, Aguardando melhor preço ou outro), com a data de desde quando e uma previsão opcional para retomar; ele continua nas pendências e, se a previsão passar, aparece nas sugestões do Início para cobrar. Embaixo da lista, uma frase explica o que fazer naquela etapa. Digite o item e aperte Enter (quantidade, unidade, loja e "urgente" são entendidos sozinhos). **Compras recorrentes** (semanal, quinzenal, mensal ou a cada X dias, no dia ou alguns dias antes) entram sozinhas em A comprar, sem duplicar; também dá para transformar um item em recorrente. **Comprar de novo** e **Copiar lista** (WhatsApp) continuam. O assistente entende "comprar 10 kg de pistache parnamirim".
- **Notas:** anotações livres, como no Obsidian. A lista fica à esquerda e a nota aberta à direita (no celular, uma de cada vez). Escreva em Markdown simples, ou use os botões B, I, H, •, ☐ e S: `# título`, `**negrito**`, `*itálico*`, `~~riscado~~`, `- lista`, `- [ ] tarefa`, `> citação` e links. **Ler / Editar** (ou Ctrl+E) alterna entre o texto formatado e o modo de escrita; um clique duplo no texto também abre para editar. Na leitura, as caixinhas de tarefa podem ser marcadas com um clique. A nota salva sozinha enquanto você digita, e a pesquisa do topo também procura nas notas.
- **Cores:** paleta de cinzas estilo Apple. Fundo #F5F5F7, áreas de destaque #E8E8ED, bordas #D2D2D7, ícones secundários #AEAEB2, textos auxiliares #86868B, elementos fortes #636366 e textos principais #1D1D1F (que também é a cor dos botões e destaques). O tema escuro usa a mesma paleta, invertida.
- **Balão do assistente:** o botão redondo no canto de baixo, à direita, abre o assistente em qualquer tela. Faça o pedido ali e a tela em que você está se atualiza na hora; o botão Desfazer volta a última mudança. A seta no topo do balão abre o assistente em tela cheia.
- **O assistente entende extintores e documentos:** "extintores do Lagoa Mall venceram em 30/11", "o extintor do corredor venceu na mesma data dos outros", "recarga feita nos extintores de Parnamirim", "cadastrar extintor cozinha parnamirim ABC", "quais extintores estão vencidos?", "alvará vence em 04/12/2027", "renovar ASO".
- **Percentual da manutenção por loja:** no topo, cada loja começa o mês em **100%** e o número cai quando uma manutenção passa do prazo sem ser feita e **volta a subir quando você a conclui** ("2 de 3 em dia · 1 atrasada"). Só fica em 100% sem nenhuma pendência: o que está ⏸ aguardando (orçamento, diretoria…) também conta como pendência até ser resolvido.
- **Percentual de Compras por loja:** igual ao da Manutenção. Começa o mês em 100%, cai quando uma compra passa do prazo (a data "para"; sem data, 7 dias depois de entrar ou do pedido; urgente, 1 dia) ou fica ⏸ aguardando, e volta a subir quando ela é recebida. Só fica em 100% sem nenhuma pendência.
- **Pendência que fica para o mês seguinte:** quando uma manutenção vai para ⏸ Aguardando com novo prazo em outro mês (ex.: em dezembro, prazo em janeiro), o registro continua em dezembro, mas ela **já aparece em janeiro**, marcada com ⏸ e "veio de dezembro". Quando janeiro chega, ela aparece também em Abertas, com Retomar e Concluir.
- **Manutenção por mês:** ao criar, ela entra no **mês corrente**, com prazo até o fim do mês. Dá para escolher outro mês (atalhos dos próximos 3 meses ou "Outro mês") e, se quiser, uma **data específica** (opcional). As setas do mês vão até 12 meses à frente e mostram as manutenções **planejadas** daquele mês; elas entram em Abertas quando o mês chega. As de meses passados que não foram feitas continuam em Abertas como atrasadas.
- **Seletor de loja:** em Pessoas, Documentos, Compras e Manutenção, botões "Todas as lojas · Parnamirim · Lagoa Mall" com ícone e o número de pendências de cada uma (ou um ✓ quando está tudo em dia). Nos formulários, a escolha da loja usa os mesmos botões.
- **Manutenção:** dividida por loja (filtro Lagoa, Parnamirim, Todos; no "Todos" há um bloco para cada loja, cada um com **+ Nova**). Fluxo de etapas: **1 Abertas → 2 Concluídas** e o desvio **⏸ Aguardando**. Quando não der para realizar, toque em **Não deu**: escolha um motivo pronto (Autorização de orçamento, Aprovação da diretoria, Aguardando peça, Aguardando técnico, Aguardando fornecedor, Sem verba no momento ou Outro…) e o **novo prazo** (data ou atalhos +3 dias, +1 semana, +15 dias, +30 dias). **Retomar** volta para Abertas já com o novo prazo. O indicador "No prazo" também é calculado por loja.
- **Documentos vencidos:** tudo o que já venceu (documentos e extintores) aparece no topo da aba Documentos, no bloco vermelho **Pendências**, com quantos dias está vencido e o botão **Renovar**. Só sai de lá quando você renova, e não se repete nas listas de baixo. Na lista, cada documento tem uma etiqueta: amarela se vence em até 30 dias. Clicar em qualquer parte da linha abre as opções.
- **Extintores** (em Documentos): cadastro por loja (Parnamirim e Lagoa Mall), com local, tipo, capacidade e o prazo da **recarga** (vale 1 ano). Vermelho = vencido, amarelo = vence em até 30 dias. O botão "Recarga feita hoje" renova o prazo e guarda no histórico. Faltando 15 dias, aparece nos Avisos do dia.
- **Botão direito do mouse:** clique com o botão direito num item para ver as opções dele. Tarefas (Início, To Do, Painel): abrir/editar, concluir, fazer hoje, fazer amanhã, tirar a data, duplicar e excluir. Atividades: concluir. Compras: editar, pedido feito, recebido, aguardando, retomar, comprar de novo, tornar recorrente e excluir. Manutenção: editar, concluir, não deu, retomar, reabrir e excluir. Pessoas: editar, marcar e excluir. Documentos e extintores: abrir, renovar/recarga feita e excluir. Notas: abrir, editar e excluir. Excluir também dá alguns segundos para desfazer. Em campos de texto, ou com texto selecionado, continua o menu normal (copiar, colar).
- **Atrasos na semana:** uma atividade semanal ou mensal fica **Atrasada** (em vermelho, com o dia em que era para ser feita) assim que o dia dela passa ou assim que você **encerra** aquele dia. As atrasadas aparecem no topo das Pendências do dia e nas abas de Atividades, com a contagem ("Semanais · 4 (3 atrasadas)"). Tarefas da janela de uma semana que já passou ficam como "Atrasada · semana de dd/mm" (também no To Do).
- **Fechamento da semana:** ao encerrar o **domingo**, abre o questionário da semana: o sucesso da semana e, para cada pendência, o que fazer. Tarefas: janela da próxima semana, segunda-feira, outra data ou não fazer mais. Atividades recorrentes não marcadas: "ficou sem fazer" ou "foi feita". Há atalhos para mandar tudo para a janela da próxima semana ou para segunda. Se escolher "Decidir depois", o botão **Fechar a semana** fica no cartão do domingo.
- **Feitos saem da lista:** no Início, o que você conclui (tarefas e atividades) sai das Pendências e das Atividades e vai para o cartão **✓ Feitas hoje** (recolhido; clique para abrir). Lá, marcar a caixa de novo desfaz e o item volta para a lista. Nos Feedbacks, os feitos saem da lista da loja e vão para **✓ Feitos no mês**.
- **Concluiu ou excluiu sem querer?** Ao concluir uma tarefa ou atividade, a linha anima e aparece o aviso "Tarefa concluída · Desfazer" por 1 segundo; só depois disso vale. Clicar de novo na caixinha ou em **Desfazer** cancela. Excluir uma tarefa funciona igual (a linha fica vermelha e some depois de 1 segundo, com **Desfazer**), sem a pergunta de confirmação.
- **Pessoas:** uma aba só para a equipe, com Passaporte, APE (35 e 85 dias) e os Feedbacks do mês. O filtro de loja no topo (Lagoa, Parnamirim, Todos) vale para as três partes. O **+** de cada cartão cadastra uma pessoa, e **Editar equipe** muda quem recebe feedback. Os endereços antigos (`#/passaporte`, `#/ape`, `#/feedbacks`) abrem esta aba.
- **To Do:** é só a lista. Digite no campo **Nova tarefa** e aperte Enter; a IA entende datas como "amanhã às 15h". Clique na caixa para concluir e no texto para editar. A cor da borda da caixa mostra a prioridade. A aba **Feitas** mostra as tarefas realizadas, separadas por dia, com as setas para ver os meses anteriores. No Início, o link "feitas hoje" abre essa aba.
- **Pesquisa global** (Ctrl+K ou `/`): procura em tarefas, agenda, pessoas e equipe, manutenção, documentos, indicadores, recorrentes e telas. Use ↑ ↓ para escolher e Enter para abrir.
- **Agenda (nova):** abre sempre na visão do **mês**, no dia de hoje. Clicar num dia mostra embaixo os compromissos dele com os horários (primeiro os de dia todo), com **Novo neste dia** e **Ver na grade de horários**. Abas no topo: **Calendário**, **Eventos do mês** e **Extras**.
- **Eventos do mês:** ticket, nome, data, horário, loja, responsável (quem vai realizar), quantidade de pessoas, valor, Uber (ida/volta, com o logo ao marcar), **nota emitida** e **anexo da nota** (PDF ou foto; no programa fica em `dados/anexos/`). **Custo por pessoa/pote** calculado sozinho (valor ÷ pessoas) enquanto você preenche, e também na lista. Resumo do mês (eventos, pessoas, valor com média por pessoa/pote, notas pendentes); clique em "Nota pendente" para marcar como emitida. Os eventos aparecem no calendário.
- **Extras (menu lateral próprio):** cada pessoa com **vários dias**: **Adicionar dia** ou **Selecionar vários dias** (calendário: clique nos dias para marcar/desmarcar). Cada dia tem entrada, saída, **intervalo**, Uber ida/volta, **valor da hora do dia** (vazio = o valor padrão da pessoa) e **valor a mais** (bônus/ajuda de custo); **Repetir o 1º dia em todos** copia horário, intervalo, Uber e valor. **Motivo** em balões (Evento, Cobrir folga, Cobrir falta, Férias de alguém, Alta demanda, Inventário, Treinamento ou Outro). **Extra para evento**: escolha o evento e o dia dele entra marcado; dá para programar também dentro do evento (Agenda › Eventos do mês › abrir o evento › **Extra para este evento**). **Pago / A pagar** em verde/vermelho (ou **Parcial** quando só alguns dias foram pagos); **Descartar**. A lista fica em **colunas alinhadas** (Pessoa, Uber, Horas, Valor, Pagamento); clique no título da coluna para ordenar. **Clique na pessoa para expandir**: resumo rápido (dias, horas, total, pago, a pagar, Uber) e cada dia com status (Realizado, Hoje, Agendado), horário, intervalo, evento, valor da hora, valor do dia e **pagamento por dia**; botões Editar e Adicionar dias. Resumo: **gasto no mês**, **a pagar**, **gasto por loja**, **por motivo** e os **últimos 6 meses**. Os dias aparecem no calendário da Agenda.
- **Encerrar o dia:** o cartão fica com a cor do resultado (verde, amarelo ou vermelho) e ganha **Reabrir o dia**. O que foi remanejado continua visível hoje, em "Remanejadas · ainda dá para fazer hoje", até meia-noite; ao reabrir, volta para o dia.
- **Assistente › Agenda:** descreva o compromisso com as suas palavras e ele entra na Agenda. Ex.: *reunião com gerentes dia 10/12 das 9h às 11h no Parnamirim*. Entende datas como *10/12*, *15 de dezembro*, *sexta*, *dia 20*, *amanhã*, horários como *14h*, *16:30* ou *das 9h às 11h*, a loja e o tipo (reunião, visita, evento, compromisso). Para vários de uma vez, um por linha (**Shift+Enter**) ou separados por **;**. Ex.: *coloque na agenda: visita da vigilância sexta 14h lagoa; treinamento 15 de dezembro 8h*. Aceita **períodos** (*02/12 a 06/12*, *de 21 a 25 de dezembro*): vira um evento de vários dias, que aparece em cada dia do calendário (na ficha do evento há o campo **Até**). Pode colar uma lista inteira: a primeira linha sem data é tratada como cabeçalho, e as linhas sem data logo abaixo de um item (ex.: começando com "-") viram a descrição dele. Se pedir "dia inteiro", ignora horários. Perguntar "qual formato envio?" mostra o modelo. Compromisso repetido não entra duas vezes, e o botão **Desfazer** volta atrás.
- **Folgas:** três abas. **Pedidos de folga** (folga, banco de horas/BH, compromisso, consulta, troca de folga), com **Aprovar / Negar** e aviso quando outra pessoa da loja já está de folga no mesmo dia; folgas aprovadas que vêm pela frente e histórico. **Pontualidade**: pedidos de chegar mais tarde ou sair mais cedo (com aprovação) e registro de atrasos e faltas, com o resumo do mês por pessoa. **Domingos do mês**: tabela com cada funcionário e cada domingo; clique para marcar *Trabalha* ou *Folga* (folga aprovada num pedido entra sozinha). Avisa o 3º domingo seguido trabalhando e quem ficou sem domingo de folga; **Copiar** gera a escala para o WhatsApp.
- **Checklist (Operação):** checklist operacional das visitas de supervisão. Em **Novo checklist**, escolha a loja e a data. Cada item tem **OK · Não conforme · N/A**, uma observação e o botão de **câmera** para tirar ou anexar fotos (várias por item; as fotos são reduzidas para ficarem leves). Embaixo, observações gerais e fotos gerais. A nota de conformidade é OK ÷ (OK + não conformes). Em **Concluir checklist**, cada não conforme pode virar uma tarefa no To Do da loja. Em **Meus checklists** você cria quantos checklists quiser (ex.: Abertura, Fechamento, Auditoria de higiene), cada um com nome, seções e itens; também dá para editar, duplicar e excluir. Em **Novo checklist** você escolhe qual usar (já vem o padrão "Visita de supervisão"). Mudanças valem para os próximos. No programa do computador, as fotos ficam em dados/anexos.
- **Agenda (grade):** visões Dia, Semana e Mês, mini calendário, filtros por tipo e linha da hora atual. Clique num horário vazio para criar um evento ali. Os eventos agora têm hora de início e de fim.

## Como fazer melhorias depois

1. Anote o que quer mudar. O que você pedir no **Assistente** e ele não souber fazer fica em **Configurações › App › Pedidos de melhoria**. O botão **Copiar lista** copia tudo.
2. Volte para a conversa com o Claude, cole a lista e peça os arquivos atualizados.
3. No GitHub, envie os arquivos novos por cima dos antigos (**Add file › Upload files** › **Commit changes**).
4. Abra o app com internet. Se aparecer o aviso "Nova versão instalada", feche e abra de novo.

Seus dados continuam lá, porque ficam no celular e não nos arquivos.

## Atas e reuniões (menu "Atas")

- **Visão geral** (abre primeiro): botões rápidos (+ Pergunta, + Pauta, + Reunião, + Ata) e, num só lugar, as perguntas para responder, a próxima reunião com a ordem dos assuntos, as pautas abertas e as últimas atas. "ver todas ›" leva para a parte completa.
- **Pautas:** anote ao longo da semana ou do mês o que precisa conversar. Pode ser **para a equipe** (você escolhe ao montar uma reunião) ou **para uma pessoa** (aparece no feedback dela).
- **Reuniões:** título, data, horário e loja (ou ambas). Toque nas pautas anotadas para incluir, acrescente **complementos**, organize a **ordem** (▲ ▼) e escreva anotações em cada item. **Gerar relatório** abre uma página para apresentar, imprimir/salvar em PDF ou copiar o texto. **Concluir e gerar ata** marca as pautas como discutidas e cria a ata já preenchida.
- **Atas:** assunto, data, loja ou ambas, **checklist de presença da equipe** (a mesma equipe dos Feedbacks), outros participantes e anotações (com a formatação das Notas). Dá para ver e imprimir.
- **Perguntas:** o que te perguntaram, quem perguntou (alguém da equipe ou outra pessoa, pelo nome), prazo opcional e prioridade. O app sugere responder **hoje ou amanhã** conforme prazo e prioridade, coloca no seu dia se você quiser e mostra nas sugestões do Meu dia. Concluir a tarefa do dia marca a pergunta como respondida.

## Feedbacks: quem é elegível

Em Pessoas › Feedbacks › **Editar equipe › Elegibilidade**: marque se a pessoa é **elegível** ou **não elegível** (com motivo) e, se quiser, a **data de admissão**. Nos primeiros **90 dias (experiência)** a pessoa não entra nos feedbacks e não gera pendência; depois entra sozinha. Quem está fora aparece em "Fora dos feedbacks". Cada pessoa mostra um botão de **pautas**; ao marcar o feedback, o app mostra as pautas dela para você conferir o que foi conversado.

## Compras: carrinho
- O carrinho mostra os itens em lista, com colunas de item, quantidade e fornecedor.

Em Compras › A comprar, **Montar carrinho**: escolha os itens que vai comprar e **quando** (hoje, amanhã ou uma data; horário opcional). O carrinho vira uma tarefa no **To Do** e no **Meu dia** daquela data, com a lista dos itens. Ao concluir a tarefa, os itens vão para **Recebido**; desmarcando, voltam para A comprar. Os carrinhos abertos aparecem na lateral de Compras.

## Início: incluir no dia
- As Pendências do dia têm abas **Geral · Parnamirim · Lagoa Mall · Ambas** (com a quantidade em cada uma). Dá para marcar mais de uma, por exemplo **Parnamirim + Ambas** (o que é só de Parnamirim e o que vale para as duas lojas). Com uma loja marcada, o que você incluir já fica marcado com ela; só com Ambas, fica sem loja. Em Geral aparece tudo, e o que incluir fica sem loja (as duas lojas ou outras pendências), a não ser que escreva o nome da loja no texto.
- Ao incluir, a tela vai até onde a tarefa ficou na lista e ela pisca em verde por alguns segundos; o aviso traz o botão **Editar**.
- No **To Do**, filtre por loja (ou "Sem loja") e use **Procurar tarefa**. Cada tarefa mostra a etiqueta da loja.

O campo para incluir tarefas fica no topo de "Pendências do dia", em destaque, com o botão **Incluir**. Atalho: tecla **N** no Início leva direto para ele.
## Equipe: ficha, feedbacks e advertências (menu Pessoas)
- Clique no nome do funcionário (nos Feedbacks ou no cartão **Equipe · histórico**) para abrir a **ficha**: pautas para conversar, feedback do mês, últimos feedbacks (com a barrinha de evolução), e o histórico completo — feedbacks, advertências (com testemunhas e documento anexado), atas em que esteve presente, alinhamentos e perguntas.
- Ao lado do nome aparece quantas pautas/alinhamentos você anotou para a pessoa até fazer o feedback do mês.
- Marcar o feedback abre o registro: pautas conversadas, como foi (Ótimo/Bom/Regular/Ruim), se melhorou em relação ao último, o que foi conversado, combinados e testemunhas. Desmarcar apaga o registro do mês.
- **Histórico dos feedbacks**: mês a mês, quem fez, a avaliação e quem ficou pendente.
- **Advertências**: data, tipo (verbal, escrita, suspensão), motivo, detalhes, testemunhas e o documento assinado em anexo. Ficam guardadas desde o início.
- Quem sai da equipe (× em Editar equipe) não é apagado: vai para **Saíram da equipe** com a data e o motivo, e o histórico continua.

## Perguntas
- Em quem perguntou, dá para marcar várias pessoas da equipe e ainda escrever outros nomes.

## Semanas: progresso do mês
- Mostra só o mês atual: uma barrinha para cada menu que tem algo preenchido no mês (rotina, To Do, manutenção, compras, feedbacks, passaporte/APE, extras, eventos, indicadores, documentos, pautas, reuniões e perguntas), mais a média geral. Clique numa linha para abrir o menu.

## Para quem for mexer no código

- O app é feito em HTML, CSS e JavaScript puro, com módulos ES. Não precisa de build.
- Para testar no computador, rode `python3 -m http.server` nesta pasta e abra `http://localhost:8000`.
- Os dados ficam em `localStorage`, na chave `minha-rotina:dados`. As regras de migração estão em `js/store.js`, na função `migrate`, e só acrescentam campos.
- A "IA" está em `js/ai.js`. Ela é local e funciona sem internet. Classifica a categoria, a loja, a prioridade e os pontos pelo texto, e aprende com as suas correções.
- O assistente está em `js/screens/assistente.js`.
