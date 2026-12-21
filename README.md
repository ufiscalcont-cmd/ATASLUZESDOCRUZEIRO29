# Gerador de Atas · Loja Maçônica Luzes do Cruzeiro nº 29

Ferramenta para lavrar as atas (balaústres) da Loja direto no navegador. Você grava a sessão ou envia o áudio, a IA redige cada seção no padrão da Loja e o Secretário só revisa. Depois é baixar em Word ou PDF.

**Acesse:** https://ufiscalcont-cmd.github.io/ATASLUZESDOCRUZEIRO29/

## O que ela faz

- **Ata pelo áudio.** Aceita MP3, M4A, OGG/OPUS do WhatsApp, WAV, AAC e vídeos MP4/MOV. Antes de enviar, o próprio navegador extrai só o áudio e comprime (ffmpeg.wasm), então vídeos grandes do celular viram poucos MB. Também dá para gravar ali mesmo, no celular ou no notebook, ou colar uma transcrição pronta.
- **IA que conhece o formato.** Ela separa Balaústre, Atos e Decretos, Expedientes, Propostas, Ordem do Dia, Tronco, Saudação e Palavra a Bem da Ordem (Sul, Norte e Oriente). Usa as abreviações com ∴ e não transcreve nada ritualístico, só registra que ocorreu "na forma ritualística". O que ela não entendeu aparece num quadro de "pontos para conferir".
- **Atos, Decretos e Expedientes por PDF.** Anexe as pranchas, editais e decretos (PDF ou foto) e a IA lê cada um e escreve o resumo no estilo da ata: número, Loja de origem e assunto.
- **Desfazer IA.** Tudo o que a IA faz (gerar a ata, revisar, resumir PDFs, refazer uma seção) pode ser desfeito no botão "↶ Desfazer".
- **Refazer só uma seção.** O botão "✦ IA" ao lado de cada campo refaz só aquele trecho: mais resumido, mais formal, só corrigir ou refazer a partir das notas da sessão.
- **Notas da sessão.** A IA guarda junto com a ata o que ela ouviu, para conferir depois sem ouvir o áudio de novo.
- **Gravação que não se perde.** Ao gravar pelo sistema, cada pedaço de 10 segundos fica salvo no aparelho. Se o navegador fechar, travar ou a bateria acabar, a gravação aparece para recuperar quando o sistema for aberto de novo.
- **Quadro de obreiros e lista de presença.** Cadastre os irmãos uma vez (com cargo e grau). Na ata, é só marcar quem veio: o total é contado sozinho, só aparecem os irmãos com grau para a sessão, e a IA acerta a grafia dos nomes.
- **Balaústre automático.** A data do balaústre aprovado vem sozinha da última sessão do mesmo grau.
- **Livro de Atas.** No Histórico, junta as atas de um período num único Word, com capa, sumário e cada ata em página nova.
- **Prévia em páginas A4**, com as mesmas margens e o mesmo timbre do Word.
- **Aviso de conflito no Drive.** Se a mesma ata foi alterada em outro aparelho, o sistema pergunta se substitui ou guarda as duas versões.
- **Atualiza sozinho e funciona como aplicativo.** Não precisa mais de Ctrl+F5: quando sai versão nova, aparece o aviso "Nova versão disponível". Dá para instalar no celular ou no computador e abrir mesmo sem internet (a IA e o Drive voltam quando a conexão voltar).
- **Revisar redação.** Um botão corrige ortografia e concordância sem mexer no conteúdo.
- **Texto montado sozinho.** Data por extenso ("ao décimo sexto dia do mês de julho"), números com extenso ("07 (sete)"), ano da E∴ V∴ e da V∴ L∴, Síntese automática, horários, presença e assinaturas.
- **Word (.docx) de verdade**, com o cabeçalho da Loja repetido em todas as páginas e numeração. Três opções de papel: sem timbre, timbre moderno ou o timbre clássico original.
- **PDF/Impressão** no mesmo layout.
- **Atas salvas no Google Drive.** Entre com a conta Google e cada ata salva vai para a pasta "Atas - Loja Maçônica Luzes do Cruzeiro nº 29" no seu Drive, junto com uma cópia do Word. O Histórico mostra as atas do Drive em qualquer computador ou celular.
- **Histórico** com busca, rascunho salvo automaticamente, opção de duplicar uma ata como base e numeração por grau que avança quando você finaliza a ata.
- **Backup** em .json para levar tudo a outro computador.

## Primeiro uso

1. Abra o site e clique em **Configurações**.
2. Preencha os oficiais e o número da última sessão de cada grau.
3. Crie uma chave gratuita do Google Gemini em <https://aistudio.google.com/app/apikey> e cole no campo **Chave da API**. Clique em **Buscar modelos** se quiser escolher outro modelo. O padrão é `gemini-flash-latest`, que é rápido e barato.
4. Salve. Pronto.

## Instalar como aplicativo

- **Android (Chrome):** clique em **⤓ Instalar app** no topo do sistema, ou no menu ⋮ → *Instalar app*.
- **iPhone (Safari):** botão Compartilhar → *Adicionar à Tela de Início*.
- **Computador (Chrome ou Edge):** **⤓ Instalar app** no topo, ou o ícone de instalar na barra de endereço.

## Ligar o Google Drive (uma vez só, uns 10 minutos)

O Google exige que cada sistema tenha um "ID do cliente" próprio. Ele não é senha e pode ficar público.

1. Entre em <https://console.cloud.google.com> com a sua conta Google e crie um projeto (ex.: **Gerador de Atas**).
2. Vá em **APIs e serviços → Biblioteca**, procure **Google Drive API** e clique em **Ativar**.
3. Vá em **Google Auth Platform** (ou "Tela de consentimento OAuth") → **Começar**. Nome do app: *Gerador de Atas*; e-mail de suporte: o seu; público: **Externo**; aceite e conclua.
4. Ainda ali, em **Público**, clique em **Publicar app** (ou adicione o seu e-mail em *Usuários de teste*).
5. Em **Clientes → Criar cliente**: tipo **Aplicativo da Web**. Em **Origens JavaScript autorizadas**, adicione `https://ufiscalcont-cmd.github.io`. Clique em **Criar** e copie o **ID do cliente** (termina em `.apps.googleusercontent.com`).
6. No sistema: **Configurações → Google Drive**, cole o ID, salve e clique em **Conectar Drive** no topo.

Na primeira vez o Google pode mostrar "o Google não verificou este app". Como é o seu próprio app, clique em **Avançado → Acessar Gerador de Atas**. O sistema pede só a permissão `drive.file`: ele enxerga apenas os arquivos que ele mesmo criou, nada mais do seu Drive.

## Sigilo e privacidade

- Sem o Drive, as atas e as configurações ficam **só no navegador** de quem usa. Com o Drive, ficam também na sua conta Google, numa pasta só sua. Este repositório guarda apenas o programa, nenhuma ata.
- O áudio é enviado aos servidores do Google para a IA processar e é apagado logo depois. No **plano gratuito** da API, o Google pode usar o conteúdo para melhorar os produtos dele. Com faturamento ativo na chave, isso não acontece. Vale avaliar o que gravar. O ideal é pausar a gravação nos momentos ritualísticos.
- Como o site é público, não coloque dados da Loja nos arquivos deste repositório.

## Proteções do sistema

- **Senha do sistema (recomendada).** Em Configurações → *Senha do sistema*. Com ela, as atas, as configurações (inclusive a chave da IA), as gravações guardadas e o backup exportado ficam criptografados no aparelho (AES-GCM de 256 bits, chave derivada da senha com PBKDF2 em 600 mil rodadas). A senha nunca é gravada em lugar nenhum. O sistema tranca sozinho depois de um tempo sem uso (5, 15, 30 ou 60 minutos) e pelo botão **🔒 Trancar**; ao trancar, a sessão do Google Drive também é encerrada. Nunca tranca no meio de uma gravação.
  - **Esqueceu a senha?** Não existe "porta dos fundos": os dados *deste aparelho* não podem ser abertos sem ela. O que estiver no Google Drive continua lá. Na tela de senha, "Esqueci a senha" apaga os dados do aparelho para recomeçar.
- **Backup protegido.** Com senha, o backup sai cifrado. Para abrir em outro aparelho, basta digitar a mesma senha. Sem senha, o sistema avisa antes de baixar um backup legível.
- **Não abre dentro de outro site.** Se alguém tentar mostrar o sistema escondido dentro de uma página (para induzir cliques), ele não aparece.
- **Política de segurança de conteúdo (CSP):** a página só executa os próprios scripts e o login oficial do Google.
- **Dados de fora são validados:** backups, atas do Drive e respostas da IA passam por checagem de campos, tipos e tamanhos. Todo texto é tratado como texto, nunca como código.
- **Chave da IA fora da URL:** vai no cabeçalho das chamadas ao Google; não vai para o backup e só vai para o Drive se você marcar essa opção.
- **IA protegida contra comandos escondidos** em PDFs, transcrições ou no áudio.
- **Drive com permissão mínima (`drive.file`):** o sistema só enxerga os arquivos que ele mesmo criou.
- **Robô de testes do GitHub só com leitura**, com as ferramentas fixadas pela impressão digital (SHA) e avisos automáticos de atualização (Dependabot).

## Segurança que depende de você

1. **Endereço próprio para o sistema (importante).** Os sites publicados no GitHub Pages da mesma conta dividem o endereço `ufiscalcont-cmd.github.io`, e para o navegador isso é *o mesmo site*: um site seu com falha poderia ler o que o Gerador de Atas guarda. A senha do sistema já protege os dados, mas o ideal é isolar:
   1. No painel do seu domínio (ex.: Registro.br), crie um registro **CNAME** com nome `atas` apontando para `ufiscalcont-cmd.github.io`.
   2. No GitHub: repositório → **Settings → Pages → Custom domain** → `atas.seudominio.com.br` → **Save** e marque **Enforce HTTPS**.
   3. Se usar o Google Drive, adicione o novo endereço em *Origens JavaScript autorizadas* do ID do cliente.
2. **Verificação em duas etapas no GitHub.** Quem entra na sua conta pode alterar o código que roda no seu navegador. Em github.com → **Settings → Password and authentication**, ative a verificação em duas etapas, de preferência com **passkey** ou aplicativo autenticador (não SMS).
3. **Restringir a chave da IA.** Em <https://console.cloud.google.com/apis/credentials>, abra a chave usada no sistema:
   - *Restrições de aplicativo* → **Referenciadores HTTP** → `https://ufiscalcont-cmd.github.io/*` (e o domínio próprio, se fizer o item 1);
   - *Restrições de API* → **Restringir chave** → só **Generative Language API**.
   Em **Faturamento → Orçamentos e alertas**, crie um alerta de gastos (ex.: R$ 20). Assim, mesmo se a chave vazar, ela não funciona em outro site nem gera conta alta.

## Dicas

- Sessões longas (2 a 3 horas) funcionam. Áudio em MP3 de 32 a 64 kbps sobe mais rápido.
- Se a cota gratuita estourar (erro 429), espere alguns minutos ou ative o faturamento na chave.
- No celular, mantenha a tela ligada durante a gravação. O app tenta impedir o bloqueio automático.

## Estrutura

```
index.html        interface
css/app.css       visual e layout de impressão
js/extenso.js     números e datas por extenso
js/ata.js         modelo da ata e montagem do texto
js/ia.js          integração com o Google Gemini
js/export.js      Word (.docx) e PDF
js/drive.js       login Google e armazenamento no Drive
js/app.js         lógica da tela, histórico, gravação
lib/docx.iife.js  biblioteca docx 9.16 (MIT)
lib/ffmpeg/       ffmpeg.wasm 0.12 (extração de áudio no navegador)
js/conversor.js   extrai e comprime o áudio antes de enviar à IA
assets/           timbres (moderno e clássico) e as logos das Lojas
```

É um site estático, sem servidor e sem etapa de build. Para rodar no computador: `python3 -m http.server` na pasta e abra `http://localhost:8000`.

## Para quem for mexer no código

O código fica em `js/` (regras da ata, IA, Word, Drive) e `js/app/` (cada parte da tela num arquivo). Antes de publicar:

```
python3 scripts/versionar.py        # carimba a versão: o navegador baixa os arquivos novos e mostra o aviso de atualização
pip install pytest==9.1.1 playwright==1.63.0 && python3 -m playwright install chromium
python3 -m pytest -q tests          # testes automáticos (IA e Drive são simulados, nada sai para a internet)
```

O GitHub roda os mesmos testes a cada mudança (aba **Actions** do repositório).

