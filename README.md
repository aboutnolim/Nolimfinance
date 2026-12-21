# Saldo Pessoal

App de controle financeiro pessoal, **gratuito, offline e sem assinatura**, inspirado nas 7 áreas do Saldo Positivo (Painel, Despesas Mensais, Visão Anual, Cartão de Crédito, Dívidas, Poupança, Sonhos e Conquistas) e com extras: contas bancárias, calendário, relatórios, assistente e registro do Serasa.

É um **PWA** (aplicativo web instalável): funciona no iPhone e no Android, tem ícone próprio, abre em tela cheia e roda sem internet depois de instalado. Seus dados ficam **somente no seu aparelho**.

## Visual e regras de cor
Tons nude, terrosos, marrom, preto e branco, com tema claro e escuro. Verde e vermelho aparecem só com significado:
- **Verde:** gasto dentro do limite (barras, gráficos e selos "pago").
- **Vermelho:** gasto acima do limite, orçamento de categoria estourado, contas e faturas **atrasadas**, limite do cartão ultrapassado.
- **Limite do mês:** o que você definir em *Mais → Configurações*; se vazio, a soma dos orçamentos por categoria; se também vazio, as receitas do mês.

## Como colocar no ar (grátis, uns 5 minutos)

Para instalar no celular, o app precisa estar em um endereço `https://`. O site hospedado contém apenas os arquivos do app, nunca os seus dados.

**Opção A, GitHub Pages**
1. Crie uma conta gratuita em github.com e um repositório novo (ex.: `saldo-pessoal`).
2. Envie todos os arquivos desta pasta (`Add file → Upload files`).
3. Em `Settings → Pages`, escolha `Deploy from a branch`, branch `main`, pasta `/ (root)`.
4. Seu app ficará em `https://SEU-USUARIO.github.io/saldo-pessoal/`.

**Opção B, Cloudflare Pages ou Netlify**: arraste a pasta inteira no painel (`Netlify Drop`) e pronto.

### Testar no Windows antes (opcional)
No terminal, dentro da pasta: `py -m http.server 8080` e abra `http://localhost:8080`.

## Instalar no celular

- **iPhone (Safari):** abra o endereço → botão Compartilhar → **Adicionar à Tela de Início**. É gratuito e permanente, sem conta Apple paga. Abra sempre pelo ícone.
- **Android (Chrome):** abra o endereço → menu ⋮ → **Instalar app**.
- **Arquivo APK (opcional, Android):** com o app já hospedado, o site gratuito pwabuilder.com gera um APK a partir do endereço. Não foi possível gerar o APK aqui, pois o ambiente de build não tem acesso à internet.

## Como o saldo funciona (v1.3)

- **Saldo do mês = receitas do mês − despesas do mês.** Cada mês é calculado separado e **nada acumula sozinho** no mês seguinte. Na Visão anual a coluna "Sobrou" mostra o que sobrou de cada mês.
- **Saldo do mês anterior:** se o mês anterior fechou com sobra, aparece uma aba na tela Início. Nela você escolhe se quer **somar a sobra ao mês atual** (cria uma receita "Saldo de ..." que pode ser excluída depois).
- **Vale alimentação/refeição:** crie uma conta do tipo "vale alimentação" ou "vale refeição" (Mais → Contas bancárias). Esses saldos ficam **separados**: não entram no saldo do mês, nas receitas/despesas do pagamento nem no total das contas. Aparecem num card próprio no Início, com saldo, quanto entrou e quanto foi gasto no mês.
- **Gasto do dia a dia:** o botão "Gasto do dia a dia" no Início registra um gasto em 3 toques (valor, categoria, salvar). Há categorias prontas como Padaria e lanches, Café, Higiene e limpeza, Pets, Roupas, Presentes, Pedágio e estacionamento e Doações.
- **Gráficos interativos:** toque numa barra, num ponto da linha ou numa fatia para ver os valores. Verde e vermelho em tons pastel indicam dentro e acima do limite.
- **Assistente:** conversa com perguntas prontas ("Como estou este mês?", "Posso comprar 300?"). Funciona com regras locais sobre os seus dados, sem enviar nada para fora. Não é uma IA online e responde a temas conhecidos.

## Sincronizar entre aparelhos (opcional, grátis)

Os dados ficam em um **repositório privado seu no GitHub**, em um único arquivo (`saldo-pessoal.enc.json`) **criptografado no próprio aparelho** (AES-256-GCM) com uma "senha de sincronização". O GitHub só enxerga texto ilegível.

**Configurar (uma vez):**
1. Crie uma conta grátis em github.com e um repositório **privado** (marque "Add a README"). O app recusa repositórios públicos.
2. Em github.com/settings/personal-access-tokens/new crie um token *fine-grained*: em "Repository access" escolha só esse repositório; em Permissions → Contents → **Read and write**.
3. No app: Mais → Configurações → Sincronização. Informe usuário, repositório, token e uma senha de sincronização (mín. 8 caracteres).
4. Nos outros aparelhos repita o formulário com **os mesmos dados**.

**Como funciona:** sincroniza sozinho ~4 s depois de cada alteração e ao abrir o app. Conflitos são resolvidos **por registro**: vale a alteração mais recente de cada item (uma exclusão mais nova que uma edição vence). Um aparelho vazio apenas baixa a nuvem; um aparelho com dados pergunta antes de juntar, e categorias/contas com o mesmo nome são unificadas. Há também "Substituir a nuvem por este aparelho" e "Substituir este aparelho pela nuvem".

**O que NÃO sincroniza:** tema, PIN e biometria (cada aparelho tem os seus). Token e senha de sincronização ficam só no aparelho, fora dos backups.

**Atenção:**
- **Se esquecer a senha de sincronização, os dados da nuvem não podem ser recuperados.** Guarde-a e faça backups exportados também.
- O GitHub guarda o histórico de versões do arquivo (criptografado).
- Token expirou? Use "Atualizar token".
- Foi validado com um GitHub simulado e dois aparelhos simulados; teste com seus aparelhos reais antes de depender dele.

## Atualizar o app
Troque os arquivos no mesmo lugar onde hospedou. Para forçar a atualização no celular, altere `VERSION` em `sw.js` (ex.: `v1.0.1`). Seus dados não são apagados.

## Segurança e privacidade
- Nenhum dado financeiro sai do aparelho: o app não faz requisições de rede para dados e não tem rastreadores.
- **PIN** (4 a 8 dígitos, guardado como hash PBKDF2 com sal) e **biometria opcional** (Face ID, digital) quando o aparelho e o navegador permitem. Bloqueia sozinho após 1 minuto em segundo plano; 5 erros = espera de 30 s.
- **Backup:** *Mais → Configurações → Exportar backup*. Use uma senha para criptografar (AES-256-GCM). Guarde o arquivo no Drive, e-mail ou computador.
- **Restaurar:** *Restaurar…* aceita o arquivo e guarda uma cópia dos dados atuais antes de substituir. O app também mantém 7 cópias diárias internas.
- O PIN bloqueia o acesso ao app, mas os dados no aparelho não são criptografados em repouso; a proteção do aparelho (senha do celular) continua importante.
- **Não cadastre** senhas bancárias, número completo de cartão nem CVV. O cartão pede só nome, limite, datas e, se quiser, os 4 últimos dígitos.
- Faça backup de vez em quando: se você limpar os dados do navegador ou desinstalar o app, os dados locais são apagados.

## Como os cálculos funcionam
- **Valores** em centavos inteiros (sem erro de arredondamento). Parcelas: a última absorve a diferença.
- **Fatura do cartão:** compra feita até o dia de fechamento entra na fatura que fecha naquele mês; depois, na seguinte. Cada parcela cai em uma fatura. O vencimento é no mesmo mês do fechamento se o dia de vencimento for maior que o de fechamento; senão, no mês seguinte.
- **Limite comprometido** = soma das faturas ainda não pagas. Pagar a fatura libera o limite.
- **Despesas do mês** = lançamentos + faturas que vencem no mês. Transferências não contam como receita/despesa.
- **Saldo das contas** considera só lançamentos pagos/recebidos e faturas pagas.
- **Dívidas:** juros % ao mês sobre o saldo, pagamento mensal fixo por dívida. *Bola de neve*: menor saldo primeiro. *Avalanche*: maior juros primeiro. As parcelas das dívidas quitadas e o extra são redirecionados para a próxima. "Economia" compara com pagar só as parcelas, sem rolagem. O Saldo Positivo não publica o método de amortização; aqui é o cálculo padrão acima.
- **Juros compostos:** taxa anual convertida para mensal equivalente `(1+i)^(1/12)-1`, aportes no fim do mês, sem impostos. Todas as projeções mostram a hipótese usada e **não são rendimento garantido**.
- **Visão anual, meses futuros:** receitas = lançadas ou média dos últimos 3 meses; despesas = o maior entre o lançado e a média.
- **Assistente:** regras locais (vencimentos, orçamento estourado, categoria 30% acima da média, mês negativo previsto, limite de cartão acima de 80%, sugestão de guardar até 20% da receita). Não usa IA externa.
- **Serasa:** não há integração oficial gratuita. O app guarda anotações manuais e abre o site oficial.

## Estrutura
```
index.html  manifest.webmanifest  sw.js   # página, instalação e modo offline
css/app.css                               # visual (claro/escuro)
js/domain.js   # cálculos (puros, testados)
js/store.js    # banco local (IndexedDB), PIN/biometria, backup criptografado
js/ui.js       # componentes e gráficos SVG
js/views.js    # painel, lançamentos, cartões
js/views2.js   # dívidas, investimentos, sonhos, anual, contas, calendário, relatórios, assistente, Serasa, configurações
js/main.js     # inicialização e eventos
icons/         # ícones do app
test/domain.test.js   # testes automáticos: node --test test/domain.test.js
```

## Limitações conhecidas
- Em iPhone, PIN com biometria depende do suporte do Safari; se não estiver disponível, use o PIN.
- Exportação para Excel é em CSV (abre no Excel); PDF é pelo botão *Salvar PDF / Imprimir* do navegador.
- Sem sincronização entre aparelhos: use o backup para levar os dados de um celular para outro.
- Não há importação automática de extratos bancários.
