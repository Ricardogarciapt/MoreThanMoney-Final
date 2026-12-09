/**
 * DEMO B2B DO DIA — uma demonstração nova por dia em /solucoes/demos (pedido do Ricardo, 17/11/2026).
 *
 * Como funciona, sem deploy diário:
 *  · cada demo tem uma `data` (YYYY-MM-DD, hora de Lisboa). Só aparece no site a partir desse dia;
 *  · a fila vive aqui mesmo: a rotina diária «B2B · Demo do dia» mantém sempre ≥ 7 dias de demos à
 *    frente (escreve as seguintes, corre a guarda e faz merge), por isso todos os dias sai uma sem
 *    ninguém tocar em nada;
 *  · o motor de prospeção B2B (lib/b2b/sequencias.ts) junta ao 1.º email o link da demo do dia que
 *    serve o segmento do destinatário.
 *
 * Regras (decisões do dono): é uma DEMONSTRAÇÃO, não um caso de cliente (DL 57/2008: nunca dizer
 * que um negócio real a usa). Nenhum número de resultado inventado. Português de Portugal.
 */
import type { Segmento } from '@/lib/b2b/sequencias'

export type Quem = 'cliente' | 'agente' | 'sistema' | 'dono'

export interface Passo {
  quem: Quem
  texto: string
}

export interface DemoDiaria {
  slug: string
  /** Dia em que entra no site (Lisboa). */
  data: string
  titulo: string
  /** Para quem é, em poucas palavras. */
  para: string
  /** A dor, na voz do dono do negócio. */
  dor: string
  /** O que muda, numa frase. Sem números. */
  promessa: string
  /** O ecrã da demo: a conversa ou o fluxo, passo a passo. */
  roteiro: Passo[]
  /** O que fica feito sem o dono tocar. */
  fica: string[]
  /** Peças que usamos (para quem pergunta «com quê?»). */
  pecas: string[]
  /** Segmentos B2B a quem o email do dia mostra esta demo. */
  segmentos: Segmento[]
}

export const DEMOS_DIARIAS: DemoDiaria[] = [
  {
    slug: 'crm-por-voz',
    data: '2026-11-17',
    titulo: 'CRM por voz: falas, o cliente fica registado',
    para: 'Comerciais, técnicos e quem anda na rua',
    dor: 'Saio de uma visita e já não me lembro do que prometi. À noite ninguém tem cabeça para preencher fichas.',
    promessa: 'Gravas uma nota de voz ao sair do cliente e a ficha, a tarefa e o lembrete ficam feitos.',
    roteiro: [
      { quem: 'dono', texto: 'Nota de voz: «Estive com a Ana da Padaria Central. Quer orçamento para a montra até sexta. Ligar-lhe quinta de manhã.»' },
      { quem: 'sistema', texto: 'Ficha actualizada: Padaria Central · contacto Ana · interesse: montra.' },
      { quem: 'sistema', texto: 'Tarefa criada: enviar orçamento até sexta.' },
      { quem: 'sistema', texto: 'Lembrete: quinta, 10h00 · ligar à Ana.' },
      { quem: 'agente', texto: 'Quinta, 10h00: «Lembrete: ligar à Ana (Padaria Central) sobre o orçamento da montra.»' },
    ],
    fica: ['Ficha do cliente sempre em dia', 'Tarefas e prazos tirados da própria fala', 'Lembretes no telemóvel à hora certa'],
    pecas: ['Nota de voz no WhatsApp ou na app', 'Transcrição e leitura por IA', 'CRM próprio com lembretes'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'reuniao-com-resumo',
    data: '2026-11-18',
    titulo: 'Reunião no Google Meet com resumo e tarefas no fim',
    para: 'Equipas pequenas, consultores, agências',
    dor: 'Acabamos a reunião e cada um saiu com uma ideia diferente do que ficou decidido.',
    promessa: 'Quando a chamada acaba, todos recebem o resumo, as decisões e quem faz o quê.',
    roteiro: [
      { quem: 'sistema', texto: 'Reunião «Campanha de Natal» terminou · 3 participantes.' },
      { quem: 'agente', texto: 'Resumo: decidiu-se avançar com a montra digital e um email aos clientes antigos.' },
      { quem: 'agente', texto: 'Tarefas: Rita · textos do email até dia 25. Bruno · fotos da montra até dia 27.' },
      { quem: 'sistema', texto: 'Tarefas criadas no quadro da equipa e enviadas por email a cada um.' },
      { quem: 'dono', texto: 'Visto. Assim ninguém se esquece.' },
    ],
    fica: ['Resumo escrito de cada reunião', 'Decisões guardadas num só sítio', 'Tarefas atribuídas com prazo'],
    pecas: ['Google Meet', 'Transcrição e resumo por IA', 'Quadro de tarefas e email'],
    segmentos: ['negocio_local', 'parceria_redes'],
  },
  {
    slug: 'marcacoes-whatsapp',
    data: '2026-11-19',
    titulo: 'Marcações pelo WhatsApp, a qualquer hora',
    para: 'Cabeleireiros, clínicas, ginásios, oficinas',
    dor: 'Passo o dia a responder «tem vaga amanhã?» entre clientes. À noite as mensagens ficam sem resposta.',
    promessa: 'O cliente pergunta, vê as vagas e marca sozinho. Tu só vês a agenda a encher.',
    roteiro: [
      { quem: 'cliente', texto: 'Olá! Tem vaga para corte amanhã ao fim da tarde?' },
      { quem: 'agente', texto: 'Olá! Amanhã tenho 17h30 ou 18h15. Qual prefere?' },
      { quem: 'cliente', texto: '18h15 por favor.' },
      { quem: 'agente', texto: 'Marcado: amanhã, 18h15, corte. Envio-lhe um lembrete 2 horas antes. Até amanhã!' },
      { quem: 'sistema', texto: 'Agenda actualizada · lembrete agendado · cliente guardado na ficha.' },
    ],
    fica: ['Respostas imediatas, de dia e de noite', 'Agenda sempre certa, sem marcações duplicadas', 'Lembretes que reduzem faltas'],
    pecas: ['WhatsApp Business (API oficial)', 'Agente de IA com as tuas regras', 'Agenda própria'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'orcamento-automatico',
    data: '2026-11-20',
    titulo: 'Orçamento em minutos a partir de um formulário',
    para: 'Instaladores, obras, serviços técnicos',
    dor: 'Cada pedido de orçamento são idas e voltas por telefone até ter a informação toda.',
    promessa: 'O cliente responde a 5 perguntas, envia fotos e recebe um orçamento-base para confirmares.',
    roteiro: [
      { quem: 'cliente', texto: 'Preciso de ar condicionado para uma sala de 25 m². Envio fotos.' },
      { quem: 'agente', texto: 'Obrigado! Já tenho as fotos. A parede exterior fica do lado da janela?' },
      { quem: 'cliente', texto: 'Sim, mesmo ao lado.' },
      { quem: 'sistema', texto: 'Orçamento-base preparado com a tua tabela de preços · à espera da tua aprovação.' },
      { quem: 'dono', texto: 'Aprovado. Enviado ao cliente em PDF com o teu logótipo.' },
    ],
    fica: ['Pedidos com a informação completa à primeira', 'Orçamentos com a tua tabela e o teu logótipo', 'Tu só aprovas'],
    pecas: ['Formulário com fotos', 'Leitura por IA', 'Gerador de PDF com a tua marca'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'avaliacoes-google',
    data: '2026-11-21',
    titulo: 'Pedir avaliações no Google no momento certo',
    para: 'Restaurantes, alojamento local, comércio',
    dor: 'Os clientes satisfeitos vão-se embora sem deixar avaliação; quem reclama escreve sempre.',
    promessa: 'Depois de cada visita, o cliente recebe um pedido simpático. Se algo correu mal, a mensagem vem primeiro para ti.',
    roteiro: [
      { quem: 'sistema', texto: 'Visita concluída: Mesa 4 · jantar.' },
      { quem: 'agente', texto: '«Obrigado por ter jantado connosco! De 1 a 5, como correu?»' },
      { quem: 'cliente', texto: '5' },
      { quem: 'agente', texto: '«Que bom! Ajuda-nos com uma avaliação no Google? Leva 20 segundos.» + link' },
      { quem: 'sistema', texto: 'Se a nota fosse 1 a 3: alerta ao dono para responder pessoalmente antes de qualquer pedido público.' },
    ],
    fica: ['Pedidos de avaliação sem esforço', 'Reclamações tratadas em privado primeiro', 'Respostas às avaliações sugeridas por IA'],
    pecas: ['SMS, email ou WhatsApp', 'Perfil da Empresa no Google', 'Agente de IA para respostas'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'linktree-para-app',
    data: '2026-11-22',
    titulo: 'Do Linktree a uma página com app que vende',
    para: 'Quem hoje só tem Beacons ou Linktree',
    dor: 'Tenho seguidores mas a página de links não explica o que faço nem deixa marcar nada.',
    promessa: 'Página no teu domínio, com marcações, horários e pagamentos, e uma app para os teus clientes.',
    roteiro: [
      { quem: 'cliente', texto: 'Abre o link da bio no Instagram.' },
      { quem: 'sistema', texto: 'Página com a tua marca: o que fazes, horários, preços e botão «Marcar».' },
      { quem: 'cliente', texto: 'Escolhe o serviço e marca para sábado.' },
      { quem: 'agente', texto: 'Confirmação imediata + convite para instalar a app e ver as próximas marcações.' },
      { quem: 'dono', texto: 'Vês tudo no painel: visitas, marcações e clientes novos.' },
    ],
    fica: ['Domínio próprio e marca tua', 'Marcações e contactos num só sítio', 'App para os clientes voltarem'],
    pecas: ['Página rápida para telemóvel', 'App instalável (PWA)', 'Agenda e base de dados próprias'],
    segmentos: ['negocio_local', 'parceria_redes'],
  },
  {
    slug: 'faturas-por-email',
    data: '2026-11-23',
    titulo: 'Faturas de fornecedores arrumadas sozinhas',
    para: 'Pequenas empresas e o seu contabilista',
    dor: 'No fim do mês ando à procura de faturas perdidas no email para mandar ao contabilista.',
    promessa: 'Cada fatura que chega ao email é lida, arrumada por fornecedor e enviada ao contabilista.',
    roteiro: [
      { quem: 'sistema', texto: 'Email novo de «Fornecedor de Embalagens» com PDF anexo.' },
      { quem: 'agente', texto: 'Fatura lida: fornecedor, data, valor e NIF. Guardada na pasta de Novembro.' },
      { quem: 'agente', texto: 'Falta a fatura da electricidade deste mês. Pedido enviado ao fornecedor.' },
      { quem: 'sistema', texto: 'Dia 1: pasta do mês enviada ao contabilista com a lista resumida.' },
      { quem: 'dono', texto: 'Zero procura no email.' },
    ],
    fica: ['Faturas arrumadas por mês e fornecedor', 'Avisos de faturas em falta', 'Envio mensal ao contabilista'],
    pecas: ['Gmail ou Outlook', 'Leitura de PDFs por IA', 'Google Drive'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'mentor-ia-comunidade',
    data: '2026-11-24',
    titulo: 'Mentor IA com a estratégia da tua comunidade de trading',
    para: 'Educadores de trading, canais de sinais, comunidades',
    dor: 'Os alunos fazem as mesmas perguntas todos os dias e eu não consigo responder a todos.',
    promessa: 'Um mentor IA treinado no teu método responde aos alunos 24 h, com as tuas regras de risco.',
    roteiro: [
      { quem: 'cliente', texto: 'O sinal de ouro de hoje ainda está válido? Entrei atrasado.' },
      { quem: 'agente', texto: 'Segundo as regras da comunidade, se o preço já passou a entrada em mais de metade do caminho até ao TP1, não se entra. Espera pelo próximo.' },
      { quem: 'cliente', texto: 'E quanto devo arriscar?' },
      { quem: 'agente', texto: 'A regra do método é 1% da conta por operação. Conteúdo educativo, não é aconselhamento financeiro.' },
      { quem: 'sistema', texto: 'Perguntas frequentes da semana enviadas ao educador para a próxima aula.' },
    ],
    fica: ['Alunos com resposta imediata', 'Sempre as tuas regras e o teu tom', 'Resumo semanal das dúvidas'],
    pecas: ['Telegram, app ou site', 'IA com a base de conhecimento do teu método', 'Painel do educador'],
    segmentos: ['licenca_scanners', 'parceria_redes'],
  },
  {
    slug: 'checkin-alojamento-local',
    data: '2026-11-25',
    titulo: 'Check-in do alojamento local sem telefonemas',
    para: 'Alojamento local, guest houses, turismo rural',
    dor: 'Passo o dia a responder à mesma pergunta: a que horas posso entrar e como chego aí?',
    promessa: 'O hóspede recebe tudo antes de chegar e tu só sabes dele quando já está instalado.',
    roteiro: [
      { quem: 'sistema', texto: 'Reserva confirmada · Anne, 2 noites, chega sexta.' },
      { quem: 'agente', texto: 'Olá Anne! Na véspera envio-te o código da porta, a morada no mapa e onde estacionar.' },
      { quem: 'cliente', texto: 'Posso deixar as malas antes da hora de entrada?' },
      { quem: 'agente', texto: 'Podes. Há um cacifo à entrada; o código segue com as instruções.' },
      { quem: 'sistema', texto: 'Dados de registo do hóspede recolhidos e prontos para comunicar.' },
      { quem: 'dono', texto: 'Recebi o aviso de entrada. Nem precisei de pegar no telefone.' },
    ],
    fica: ['Instruções de chegada enviadas sozinhas', 'Respostas às perguntas de sempre, em várias línguas', 'Dados dos hóspedes recolhidos antes da chegada'],
    pecas: ['WhatsApp e email', 'Agente de IA com as regras da casa', 'Formulário de registo de hóspedes'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'encomendas-pastelaria',
    data: '2026-11-26',
    titulo: 'Encomendas por WhatsApp que chegam à cozinha arrumadas',
    para: 'Pastelarias, padarias, take-away, catering',
    dor: 'As encomendas chegam por mensagem, por telefone e ao balcão. Há sempre um bolo que fica esquecido num papel.',
    promessa: 'O cliente encomenda por WhatsApp e a cozinha recebe a lista do dia, já confirmada e por hora de entrega.',
    roteiro: [
      { quem: 'cliente', texto: 'Queria um bolo de chocolate para sábado, para doze pessoas, com «Parabéns Inês».' },
      { quem: 'agente', texto: 'Anotado! Levantas na loja ou queres entrega? E preferes de manhã ou à tarde?' },
      { quem: 'cliente', texto: 'Levanto sábado às onze.' },
      { quem: 'agente', texto: 'Fica confirmado: bolo de chocolate, doze pessoas, «Parabéns Inês», sábado às 11h00. Pagas um sinal por este link para garantir.' },
      { quem: 'sistema', texto: 'Encomenda na lista de sábado da cozinha, ordenada por hora de levantamento.' },
      { quem: 'dono', texto: 'Sexta à noite já sei tudo o que sai amanhã, sem papéis.' },
    ],
    fica: ['Encomendas confirmadas por escrito', 'Lista diária da cozinha por hora', 'Sinal pago antes de começar'],
    pecas: ['WhatsApp Business', 'Agente de IA com o menu e os prazos da casa', 'Lista de produção e link de pagamento'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'mensalidades-em-dia',
    data: '2026-11-27',
    titulo: 'Mensalidades em dia sem conversas constrangedoras',
    para: 'Ginásios, escolas de dança, explicações, clubes',
    dor: 'Detesto andar atrás dos pais e dos alunos a lembrar que a mensalidade está por pagar.',
    promessa: 'Os lembretes saem sozinhos, com simpatia e com o link para pagar, e tu só vês quem já está em dia.',
    roteiro: [
      { quem: 'sistema', texto: 'Dia de cobrança · mensalidades de dezembro geradas para cada aluno.' },
      { quem: 'agente', texto: 'Olá Marta! A mensalidade do Tiago para dezembro já está disponível. Podes pagar aqui, por MB Way ou cartão.' },
      { quem: 'cliente', texto: 'Esta semana não dá, pode ser na próxima?' },
      { quem: 'agente', texto: 'Claro. Volto a lembrar-te na segunda-feira, com o mesmo link.' },
      { quem: 'sistema', texto: 'Pagamento recebido · recibo enviado e aluno marcado como em dia.' },
      { quem: 'dono', texto: 'Abro o painel e vejo logo quem falta, sem ter de perguntar a ninguém.' },
    ],
    fica: ['Lembretes educados no dia certo', 'Recibos enviados sozinhos', 'Painel de quem está em dia e quem falta'],
    pecas: ['WhatsApp e email', 'Pagamentos online com recibo', 'Ficha de alunos no CRM'],
    segmentos: ['negocio_local', 'parceria_redes'],
  },
  {
    slug: 'diario-trading-alunos',
    data: '2026-11-28',
    titulo: 'Diário de trading dos alunos, preenchido por voz',
    para: 'Educadores de trading, mentorias, academias',
    dor: 'Peço aos alunos que façam diário de operações e quase nenhum faz. Sem isso não consigo ver onde erram.',
    promessa: 'O aluno conta a operação numa nota de voz ou num print e o diário fica feito, com os erros mais comuns da turma no teu painel.',
    roteiro: [
      { quem: 'cliente', texto: 'Nota de voz: «Entrei vendido no ouro antes da notícia, saí no stop. Mexi no stop duas vezes.»' },
      { quem: 'sistema', texto: 'Diário: ouro · venda · fecho no stop · nota: stop alterado durante a operação.' },
      { quem: 'agente', texto: 'Registado. Pelas regras do teu método, não se entra antes de notícias fortes e o stop não se mexe contra a operação. Queres rever a aula sobre isto?' },
      { quem: 'sistema', texto: 'Resumo semanal da turma: erros mais repetidos e alunos que pediram ajuda.' },
      { quem: 'dono', texto: 'Na aula de segunda já sei exatamente o que tenho de explicar.' },
    ],
    fica: ['Diário de cada aluno sem esforço', 'Erros comuns da turma num só painel', 'Lembrete das regras do método no momento certo'],
    pecas: ['Telegram, WhatsApp ou app', 'Leitura de voz e de prints por IA', 'Painel do educador'],
    segmentos: ['licenca_scanners', 'parceria_redes'],
  },
  {
    slug: 'oficina-estado-reparacao',
    data: '2026-11-29',
    titulo: 'Oficina: o cliente sabe como está o carro sem ligar',
    para: 'Oficinas, mecânicos, bate-chapas, centros de pneus',
    dor: 'Passo o dia a atender o telefone para dizer «ainda não está pronto». E quando aparece uma peça extra, fico à espera de que o cliente atenda para aprovar.',
    promessa: 'Cada passo da reparação chega ao cliente pelo WhatsApp, com fotos, e os extras aprovam-se com um toque.',
    roteiro: [
      { quem: 'sistema', texto: 'Viatura entrou: Renault Clio · revisão e travões · cliente Paulo.' },
      { quem: 'agente', texto: '«Olá Paulo, o teu Clio já está na oficina. Avisamos aqui em cada passo.»' },
      { quem: 'dono', texto: 'Foto dos discos gastos e nota: «Discos também precisam de troca.»' },
      { quem: 'agente', texto: '«Paulo, encontrámos os discos dos travões gastos (foto em anexo). A troca fica com o valor indicado. Aprovas?» [Aprovo] [Ligar-me primeiro]' },
      { quem: 'cliente', texto: 'Aprovo.' },
      { quem: 'agente', texto: '«O teu Clio está pronto. Podes levantá-lo até às 19h00. A fatura segue por email.»' },
    ],
    fica: ['Menos chamadas a perguntar pelo carro', 'Extras aprovados por escrito, com foto', 'Histórico de cada viatura num só sítio'],
    pecas: ['WhatsApp Cloud API', 'Agente IA com o estado de cada viatura', 'CRM próprio com fichas de viatura'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'clientes-que-nao-voltaram',
    data: '2026-11-30',
    titulo: 'Clientes que deixaram de vir, chamados de volta com jeito',
    para: 'Cabeleireiros, barbearias, estética, clínicas e ginásios',
    dor: 'Tenho uma lista enorme de clientes que vieram uma ou duas vezes e nunca mais apareceram. Não tenho tempo para lhes escrever um a um.',
    promessa: 'O sistema repara em quem passou do seu ritmo habitual e manda uma mensagem pessoal com um horário livre para voltar.',
    roteiro: [
      { quem: 'sistema', texto: 'A Marta costuma vir a cada cinco semanas e já passaram oito. Há vaga quinta às 18h00.' },
      { quem: 'agente', texto: '«Olá Marta, há algum tempo que não te vemos por cá. Tenho quinta às 18h00 livre para o teu corte. Queres que reserve?»' },
      { quem: 'cliente', texto: 'Quero, obrigada por lembrares.' },
      { quem: 'sistema', texto: 'Marcação criada na agenda · lembrete na véspera.' },
      { quem: 'dono', texto: 'Vejo no painel quem voltou e quem preferiu não receber mais mensagens.' },
    ],
    fica: ['Lista de clientes inativos sempre atualizada', 'Mensagens pessoais com vaga real da agenda', 'Respeito por quem pede para não receber mais'],
    pecas: ['WhatsApp Cloud API', 'Agenda própria', 'CRM próprio com histórico de visitas'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'visitas-imoveis-marcadas',
    data: '2026-12-01',
    titulo: 'Visitas a imóveis marcadas sem vai-e-vem de mensagens',
    para: 'Mediadoras imobiliárias, consultores de crédito habitação',
    dor: 'Passo o dia a combinar horas de visita por mensagem. Quando marco uma, metade das pessoas nem aparece e a outra metade pede a morada outra vez.',
    promessa: 'O interessado escolhe uma hora livre, recebe a morada e o lembrete, e o documento que precisas chega antes da visita.',
    roteiro: [
      { quem: 'cliente', texto: 'Vi o T2 da Rua do Campo no site. Consigo ver amanhã à tarde?' },
      { quem: 'agente', texto: 'Tenho amanhã às 15h30 ou às 17h00 livres. Qual preferes?' },
      { quem: 'cliente', texto: 'Às 17h00. Vou sozinho.' },
      { quem: 'agente', texto: 'Marcado: T2 da Rua do Campo, amanhã às 17h00, com a morada e o contacto da mediadora. Se puderes, envia o teu cartão de cidadão para a visita ficar registada.' },
      { quem: 'sistema', texto: 'Visita na agenda, lembrete na véspera e documento pedido na ficha do interessado.' },
      { quem: 'dono', texto: 'Antes de sair de casa já sei quem vai, a que horas e com que papéis.' },
    ],
    fica: ['Visitas marcadas com hora e morada certas', 'Lembrete automático na véspera', 'Documentos pedidos antes, não à porta'],
    pecas: ['WhatsApp Cloud API', 'Agenda própria', 'CRM próprio com a ficha do imóvel e do interessado'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'urgencias-tecnico-localizado',
    data: '2026-12-02',
    titulo: 'Pedidos de urgência com foto e localização, antes da chamada',
    para: 'Canalizadores, eletricistas, serralheiros, desentupimentos',
    dor: 'As urgências chegam ao telefone a meio de um trabalho, sem morada certa e sem perceber se é mesmo para mim.',
    promessa: 'Quem pede envia a foto e a localização, o sistema confirma a zona e a disponibilidade, e o técnico certo recebe o pedido completo.',
    roteiro: [
      { quem: 'cliente', texto: 'Tenho uma fuga de água debaixo do lava-loiça. Consegue vir hoje?' },
      { quem: 'agente', texto: 'Consigo ajudar. Envia uma foto da fuga e a localização da morada, por favor.' },
      { quem: 'cliente', texto: '[foto] [localização enviada]' },
      { quem: 'agente', texto: 'Obrigado. A zona é coberta e há um técnico livre hoje a partir das 16h00. Confirmas a visita?' },
      { quem: 'sistema', texto: 'Pedido criado com foto, morada e hora. Técnico da zona notificado.' },
      { quem: 'dono', texto: 'Vejo no telemóvel o pedido completo antes de decidir se aceito.' },
    ],
    fica: ['Pedidos com foto e morada antes de atender', 'Confirmação de zona e disponibilidade no momento', 'Técnico certo notificado com o pedido completo'],
    pecas: ['WhatsApp Cloud API', 'Agente de IA com as zonas e os horários da equipa', 'Agenda e CRM próprios'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'veterinaria-lembrete-vacinas',
    data: '2026-12-03',
    titulo: 'Vacinas em dia sem o tutor ter de se lembrar',
    para: 'Clínicas veterinárias, petshops e centros de banho e tosquia',
    dor: 'Os tutores esquecem a vacina anual e só ligam quando o animal já está doente. Eu é que apanho o problema.',
    promessa: 'O lembrete sai antes do prazo, com uma hora livre da agenda para marcar, e o cartão de vacinas fica atualizado sem fichas à mão.',
    roteiro: [
      { quem: 'sistema', texto: 'Ficha da Pipa, cão de 4 anos · vacina anual a vencer daqui a um mês.' },
      { quem: 'agente', texto: '«Olá Sofia! A vacina anual da Pipa vence daqui a um mês. Tenho quarta às 9h30 ou sexta às 17h00 livres. Qual preferes?»' },
      { quem: 'cliente', texto: 'Quarta às 9h30, obrigada.' },
      { quem: 'sistema', texto: 'Marcação criada na agenda · cartão de vacinas atualizado · lembrete na véspera.' },
      { quem: 'dono', texto: 'Vejo no painel quem tem vacinas a vencer nas próximas semanas, sem abrir fichas uma a uma.' },
    ],
    fica: ['Lembretes de vacinas antes do prazo', 'Marcação com vaga real da agenda', 'Cartão de vacinas sempre atualizado'],
    pecas: ['WhatsApp Cloud API', 'Agenda própria', 'CRM próprio com a ficha de cada animal'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'lavandaria-roupa-pronta',
    data: '2026-12-04',
    titulo: 'Roupa pronta avisada sozinha, recolha marcada numa mensagem',
    para: 'Lavandarias, engomadorias e serviços de lavagem a domicílio',
    dor: 'Atendo o telefone a perguntar se a roupa já está pronta. E metade das peças ficam por levantar sem ninguém se lembrar delas.',
    promessa: 'Quando a roupa está pronta, o cliente recebe a mensagem com a opção de levantar ou de a recolher a casa, e as peças paradas são lembradas sozinhas.',
    roteiro: [
      { quem: 'sistema', texto: 'Cesto da Rita: três peças lavadas e engomadas, prontas hoje.' },
      { quem: 'agente', texto: '«Olá Rita! A tua roupa está pronta. Levantas até às 19h00 ou preferes que a levemos a casa amanhã de manhã?»' },
      { quem: 'cliente', texto: 'Levem amanhã de manhã, por favor.' },
      { quem: 'sistema', texto: 'Recolha marcada para amanhã entre as 9h00 e as 11h00 · morada confirmada na ficha.' },
      { quem: 'sistema', texto: 'Peças por levantar há uma semana · lembrete enviado com o mesmo link de marcação.' },
      { quem: 'dono', texto: 'Vejo no telemóvel o que está pronto, o que está por levantar e as recolhas do dia.' },
    ],
    fica: ['Aviso automático quando a roupa está pronta', 'Recolha ao domicílio marcada numa mensagem', 'Lembrete das peças por levantar'],
    pecas: ['WhatsApp Cloud API', 'Agente de IA com os prazos da casa', 'CRM próprio com a ficha de cada cliente'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'onboarding-alunos-corretora',
    data: '2026-12-05',
    titulo: 'Alunos que abrem conta sem ficar a meio do registo',
    para: 'Educadores de trading, mentorias e comunidades com acesso a corretoras',
    dor: 'Os alunos abrem a conta na corretora, mas metade fica a meio do registo e ninguém sabe em que passo parou.',
    promessa: 'Um assistente acompanha cada aluno, passo a passo, até a conta estar pronta, e tu só vês quem parou e onde.',
    roteiro: [
      { quem: 'sistema', texto: 'Aluno novo inscrito · registo na corretora iniciado, passo 2 de 5 (documentos).' },
      { quem: 'agente', texto: '«Olá Tomás, bem-vindo. Falta enviar o documento de identificação. Podes tirar a foto aqui mesmo.»' },
      { quem: 'cliente', texto: '[foto do documento] Já está.' },
      { quem: 'agente', texto: '«Recebido. Próximo passo: confirmar os dados de contacto. Se tiveres dúvidas, pergunta aqui.»' },
      { quem: 'sistema', texto: 'Conta pendente de aprovação pela corretora · aviso ao aluno quando houver resposta.' },
      { quem: 'dono', texto: 'Vejo no painel quem ainda não terminou o registo e em que passo ficou.' },
    ],
    fica: ['Acompanhamento de cada aluno até à conta pronta', 'Painel de quem parou e em que passo', 'Dúvidas frequentes respondidas no momento'],
    pecas: ['Telegram ou WhatsApp', 'Agente de IA com o guia de registo da casa', 'Painel do educador'],
    segmentos: ['parceria_redes', 'licenca_scanners'],
  },
  {
    slug: 'aulas-conducao-remarcar',
    data: '2026-12-06',
    titulo: 'Aulas e exames remarcados sem perder a vaga',
    para: 'Escolas de condução e centros de formação',
    dor: 'Um aluno falta, outro pede para mudar o horário e o exame fica por confirmar. Passo a semana ao telefone a ver quem vem.',
    promessa: 'O aluno remarca pela mensagem, a instrutora vê a agenda atualizada e a vaga libertada vai logo para quem está à espera.',
    roteiro: [
      { quem: 'cliente', texto: 'Não consigo ir à aula de quarta às 18h00. Consigo remarcar para quinta?' },
      { quem: 'agente', texto: 'Quinta às 18h00 tem vaga com a mesma instrutora. Confirmas?' },
      { quem: 'cliente', texto: 'Sim, obrigado.' },
      { quem: 'agente', texto: 'Remarcada para quinta às 18h00. A aula de quarta fica libertada para quem está à espera.' },
      { quem: 'sistema', texto: 'Aula de quarta libertada na agenda e lista de espera avisada por ordem de chegada.' },
      { quem: 'dono', texto: 'Ao abrir a agenda já vejo quem vem, quem remarcou e as vagas preenchidas.' },
    ],
    fica: ['Remarcação feita pela própria mensagem', 'Vaga libertada oferecida a quem espera', 'Agenda das instrutoras sempre atualizada'],
    pecas: ['WhatsApp Cloud API', 'Agenda própria', 'Lista de espera no CRM próprio'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'pedido-fornecedor-stock',
    data: '2026-12-07',
    titulo: 'Encomenda ao fornecedor feita sozinha quando o stock baixa',
    para: 'Mercearias, cafés, talhos e pequenos restaurantes',
    dor: 'Dou por falta do leite ou do pão quando já está a acabar. Ligo ao fornecedor à pressa e às vezes pago mais por entrega urgente.',
    promessa: 'Quando um produto desce do mínimo que definiste, o pedido sai para o fornecedor certo com a quantidade habitual, e tu só confirmas.',
    roteiro: [
      { quem: 'sistema', texto: 'Leite meio-gordo: 4 embalagens em stock, abaixo do mínimo de 6.' },
      { quem: 'agente', texto: 'Pedido preparado ao fornecedor habitual: 12 embalagens, entrega quinta de manhã. Confirmas?' },
      { quem: 'dono', texto: 'Respondo SIM no WhatsApp e o pedido fica confirmado.' },
      { quem: 'sistema', texto: 'Pedido enviado por email e WhatsApp · entrega marcada para quinta · stock atualizado ao receber.' },
      { quem: 'sistema', texto: 'Fatura recebida ligada ao pedido e à conta do mês.' },
      { quem: 'dono', texto: 'Vejo no telemóvel o que está a acabar e o que já vem a caminho, antes de abrir a loja.' },
    ],
    fica: ['Encomendas feitas antes de o produto acabar', 'Confirmação tua numa resposta, sem telefonemas', 'Stock e faturas sempre ligados ao mesmo pedido'],
    pecas: ['WhatsApp Cloud API', 'Email com o pedido e a fatura', 'Stock e fornecedores no CRM próprio'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'renovacao-comunidade',
    data: '2026-12-08',
    titulo: 'Renovações da comunidade pagas sem ninguém andar atrás dos membros',
    para: 'Educadores de trading, comunidades pagas e mentores com subscrição mensal',
    dor: 'Metade dos membros esquece-se de renovar e eu passo as manhãs a perseguir pagamentos. Quem fica sem acesso acha que a falha foi minha.',
    promessa: 'Antes de a subscrição expirar, o membro recebe um aviso com o link para renovar, e quem renova volta ao grupo sem intervenção tua.',
    roteiro: [
      { quem: 'sistema', texto: 'Subscrição do Gonçalo termina daqui a três dias · aviso enviado com link de renovação.' },
      { quem: 'agente', texto: '«Olá Gonçalo, a tua subscrição da comunidade termina na sexta. Renovas aqui em dois cliques para não perderes as sessões?»' },
      { quem: 'cliente', texto: 'Já renovei agora mesmo.' },
      { quem: 'sistema', texto: 'Pagamento confirmado · acesso ao grupo mantido · recibo enviado por email.' },
      { quem: 'sistema', texto: 'Quem não respondeu recebe um segundo aviso no dia seguinte, e só um.' },
      { quem: 'dono', texto: 'Vejo no painel quem renovou, quem está em aviso e quem saiu, sem abrir o grupo.' },
    ],
    fica: ['Aviso antes de a subscrição acabar', 'Renovação feita a partir da própria mensagem', 'Acesso ao grupo tratado sem ti'],
    pecas: ['Telegram ou WhatsApp', 'Pagamento por link de renovação', 'Painel do educador com os membros'],
    segmentos: ['licenca_scanners', 'parceria_redes'],
  },
  {
    slug: 'proposta-evento-sinal',
    data: '2026-12-09',
    titulo: 'Proposta aceite e sinal pago numa mensagem, antes da data marcada',
    para: 'Fotógrafos, DJs, catering e organizadores de eventos',
    dor: 'Mando a proposta por email, a pessoa responde três semanas depois e o sinal só entra na véspera. Perco datas por falta de resposta.',
    promessa: 'A proposta chega com o pacote, a data e o sinal num único link, e a reserva fica feita assim que o sinal entra.',
    roteiro: [
      { quem: 'cliente', texto: 'Gostei do pacote de casamento. A data de 14 de junho ainda está livre?' },
      { quem: 'agente', texto: 'Está livre. Envio-te a proposta com o pacote e o sinal para reservar a data. Queres ver agora?' },
      { quem: 'cliente', texto: 'Sim, envia.' },
      { quem: 'agente', texto: '«Proposta: cobertura completa, 6 horas, galeria entregue em duas semanas. Reserva da data com sinal por este link. Sem sinal, a data volta a ficar livre ao fim de 48 horas.»' },
      { quem: 'sistema', texto: 'Sinal recebido · data reservada no calendário · contrato anexado à ficha.' },
      { quem: 'sistema', texto: 'Lembrete automático ao cliente um mês antes, com a lista de detalhes para preencher.' },
      { quem: 'dono', texto: 'A data fica bloqueada assim que o sinal entra, e vejo na agenda o que falta para cada evento.' },
    ],
    fica: ['Data reservada só com sinal pago', 'Proposta e contrato no mesmo link', 'Lembretes de detalhes antes do evento'],
    pecas: ['WhatsApp Cloud API', 'Agenda própria com as datas bloqueadas', 'Pagamento de sinal por link'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'limpezas-recorrentes',
    data: '2026-12-10',
    titulo: 'Limpezas semanais marcadas sozinhas, com a equipa e a chave certas',
    para: 'Empresas de limpeza doméstica e de escritórios',
    dor: 'Tenho clientes de limpeza todas as semanas e passo horas ao telefone a confirmar quem vai, a que horas e com que chave. Quando alguém falta, ninguém avisa.',
    promessa: 'Cada cliente tem a sua limpeza recorrente, a equipa certa e as instruções de acesso guardadas, e o cliente confirma ou muda a data por mensagem.',
    roteiro: [
      { quem: 'cliente', texto: 'Olá, a limpeza de quinta-feira pode passar para sexta de manhã?' },
      { quem: 'agente', texto: 'Posso. A equipa da sexta de manhã tem vaga. Confirmas a nova hora para as 9h?' },
      { quem: 'cliente', texto: 'Sim, as 9h está bem. A chave fica com a porteira, como sempre.' },
      { quem: 'agente', texto: 'Feito. Fica registado que a chave está com a porteira e a limpeza passa para sexta às 9h.' },
      { quem: 'sistema', texto: 'Equipa avisada no telemóvel · roteiro da casa atualizado · cliente lembrado na véspera.' },
      { quem: 'dono', texto: 'Vejo na agenda quem vai a cada casa e recebo um aviso se alguém não confirmar até à véspera.' },
    ],
    fica: ['Troca de dia feita pela própria mensagem', 'Instruções de acesso guardadas na ficha do cliente', 'Aviso ao dono quando uma limpeza fica sem confirmação'],
    pecas: ['WhatsApp Cloud API', 'Agenda própria por equipa', 'Ficha do cliente com roteiro e acessos'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'aulas-surf-meteo',
    data: '2026-12-11',
    titulo: 'Aulas de surf remarcadas automaticamente quando o mar não está para isso',
    para: 'Escolas de surf, de stand-up paddle e de desportos de praia',
    dor: 'Quando o vento vira ou o mar fica perigoso, tenho de ligar a cada aluno uma a uma. Metade só vê a mensagem tarde e aparece na praia para nada.',
    promessa: 'Se a previsão não serve a aula, os alunos recebem a proposta de nova data no mesmo minuto e escolhem com um toque.',
    roteiro: [
      { quem: 'sistema', texto: 'Previsão de ondas e vento para as 10h do sábado: fora dos limites da escola.' },
      { quem: 'agente', texto: 'Olá, a aula de sábado às 10h fica cancelada por causa do vento. Queres passar para domingo às 10h ou para o sábado à tarde?' },
      { quem: 'cliente', texto: 'Domingo às 10h, por favor.' },
      { quem: 'agente', texto: 'Feito. Ficas marcado para domingo às 10h na praia habitual da escola. Levas fato de 3 mm.' },
      { quem: 'sistema', texto: 'Aula reagendada · lugar reservado na turma de domingo · aluno lembrado na sexta à noite.' },
      { quem: 'dono', texto: 'Vejo logo quem ficou sem aula e quem já tem a nova data, sem ligar a ninguém.' },
    ],
    fica: ['Cancelamento por meteorologia avisado a todos os alunos', 'Remarcação escolhida numa mensagem', 'Lista da turma atualizada sem o dono tocar'],
    pecas: ['WhatsApp Cloud API', 'Agenda própria com turmas e lugares', 'Previsão meteorológica ligada à regra de cancelamento'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'lista-espera-cancelacoes',
    data: '2026-12-12',
    titulo: 'Cancelamento em cima da hora preenchido pela lista de espera',
    para: 'Barbearias, cabeleireiros e clínicas de estética',
    dor: 'Quando alguém cancela à última hora, o lugar fica vazio e só dou por isso ao fim do dia. Sei que há gente que queria vir, mas não tenho tempo de ligar a cada um.',
    promessa: 'Quando abre uma vaga, quem está na lista de espera recebe a oferta no telemóvel, e a primeira resposta fica com o lugar.',
    roteiro: [
      { quem: 'sistema', texto: 'Cancelamento: corte com a Marta, quinta às 16h30. Vaga libertada.' },
      { quem: 'agente', texto: 'Olá, Sara. Abriu uma vaga hoje às 16h30 com a Marta. Queres ficar com ela? Responde SIM.' },
      { quem: 'cliente', texto: 'Sim, por favor!' },
      { quem: 'agente', texto: 'Feito. Quinta às 16h30 com a Marta. Recebes um lembrete na quarta à noite.' },
      { quem: 'sistema', texto: 'Vaga fechada para a primeira resposta · lista de espera atualizada · as outras pessoas deixam de receber o aviso.' },
      { quem: 'dono', texto: 'Vejo na agenda a vaga preenchida e quem está à espera para a próxima.' },
    ],
    fica: ['Vaga libertada aproveitada no próprio dia', 'Lista de espera por ordem de chegada, sem o dono ligar', 'Aviso ao dono só quando a lista esvazia'],
    pecas: ['WhatsApp Cloud API', 'Agenda própria com lugares por profissional', 'Lista de espera com ordem de inscrição'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'otica-revisao-anual',
    data: '2026-12-13',
    titulo: 'Óculos prontos avisados e revisão anual marcada antes de ser esquecida',
    para: 'Óticas e centros de optometria',
    dor: 'Os clientes levantam os óculos semanas depois de os avisar e, passado um ano, nunca mais aparecem para a revisão. Não tenho tempo para ligar a todos.',
    promessa: 'Quando as lentes chegam, o cliente recebe o aviso com dia e hora de levantamento, e ao fim de um ano recebe o convite para a revisão.',
    roteiro: [
      { quem: 'sistema', texto: 'Lentes do Sr. Joaquim chegaram à ótica · encomenda pronta para levantamento.' },
      { quem: 'agente', texto: 'Olá, Joaquim. As lentes dos seus óculos já chegaram. Podes levantá-las amanhã de manhã ou sexta à tarde?' },
      { quem: 'cliente', texto: 'Amanhã de manhã.' },
      { quem: 'agente', texto: 'Combinado, amanhã às 10h. Se precisares de ajustar a armação, diz-nos antes.' },
      { quem: 'sistema', texto: 'Levantamento marcado · ficha de óculos atualizada · convite para a revisão anual agendado para daqui a um ano.' },
      { quem: 'dono', texto: 'Vejo os levantamentos do dia e as revisões que se aproximam, sem ter de lembrar ninguém.' },
    ],
    fica: ['Aviso de lentes chegadas sem o dono ligar', 'Convite de revisão anual agendado na própria ficha', 'Histórico de receitas guardado no cliente'],
    pecas: ['WhatsApp Cloud API', 'Agenda própria com levantamentos e revisões', 'Ficha do cliente com histórico de receitas'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'fisioterapia-plano-continuidade',
    data: '2026-12-14',
    titulo: 'Plano de sessões de fisioterapia que não se perde a meio',
    para: 'Clínicas de fisioterapia e osteopatia',
    dor: 'Dou um plano de dez sessões e, a meio, metade das pessoas desaparece sem avisar. Depois ligo a perguntar porquê e ninguém atende.',
    promessa: 'Cada sessão do plano fica marcada logo na primeira consulta, e quem falha uma recebe a proposta de a remarcar no mesmo dia.',
    roteiro: [
      { quem: 'sistema', texto: 'Plano de 10 sessões criado para a Inês: sessões de terça e sexta, 60 minutos.' },
      { quem: 'sistema', texto: 'Sessão de terça falhada · a Inês não apareceu nem avisou.' },
      { quem: 'agente', texto: 'Olá, Inês. Hoje não te vimos na sessão das 18h. Tudo bem? Queres remarcar para quinta às 18h ou sexta às 9h?' },
      { quem: 'cliente', texto: 'Quinta às 18h, desculpa!' },
      { quem: 'sistema', texto: 'Sessão remarcada · plano continua com 10 sessões até ao fim · lembrete enviado na quarta à noite.' },
      { quem: 'dono', texto: 'Vejo na agenda o plano de cada pessoa e as faltas com a proposta de remarcação já enviada.' },
    ],
    fica: ['Plano completo marcado na primeira consulta', 'Falta tratada no próprio dia, com proposta de nova hora', 'Lembrete antes de cada sessão'],
    pecas: ['WhatsApp Cloud API', 'Agenda própria com planos de sessões', 'Ficha do paciente com histórico de presenças'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'contabilista-documentos-em-falta',
    data: '2026-12-15',
    titulo: 'Documentos em falta dos clientes pedidos por WhatsApp, sem perseguir ninguém',
    para: 'Gabinetes de contabilidade e técnicos de contas pequenos',
    dor: 'Em dezembro ando a pedir faturas e recibos a meio mundo. Cada cliente responde quando calha, e eu perco horas a ler mensagens soltas para ver o que falta.',
    promessa: 'O sistema sabe que documentos faltam a cada cliente, pede-os por WhatsApp com um prazo e arruma o que chega no processo certo.',
    roteiro: [
      { quem: 'sistema', texto: 'Cliente Mota & Filhos: faltam 3 faturas de outubro e 1 recibo de renda. Prazo: sexta.' },
      { quem: 'agente', texto: 'Olá, Sr. Mota. Para fechar o IVA de outubro faltam-nos 3 faturas e o recibo da renda. Pode enviar uma foto de cada uma aqui? Até sexta, por favor.' },
      { quem: 'cliente', texto: '[foto] [foto] [foto]' },
      { quem: 'sistema', texto: 'Três documentos recebidos · arrumados em outubro · faltam 1 recibo.' },
      { quem: 'agente', texto: 'Recebido, obrigado. Falta só o recibo da renda. Se não o tiver à mão, diga-nos e pedimos ao senhorio.' },
      { quem: 'dono', texto: 'Vejo uma lista única de quem falta o quê, com o prazo de cada um, em vez de dezenas de mensagens.' },
    ],
    fica: ['Lista de documentos em falta por cliente, sempre atualizada', 'Pedidos com prazo enviados sem o contabilista escrever', 'Documentos arrumados no processo certo quando chegam'],
    pecas: ['WhatsApp Cloud API', 'Ficha do cliente com lista de documentos', 'Gmail e Drive para guardar os documentos arrumados'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'oficina-orcamento-aprovado',
    data: '2026-12-16',
    titulo: 'Orçamento da oficina com fotos, aprovado pelo cliente com um toque',
    para: 'Oficinas mecânicas e de chapa e pintura',
    dor: 'Desmonto o carro, tiro fotos, faço o orçamento e depois fico à espera que o cliente responda. Metade das vezes já não percebe o que está a aprovar.',
    promessa: 'O orçamento segue por WhatsApp com as fotos do problema, o cliente aprova ou recusa com um toque e a oficina sabe logo o que encomendar.',
    roteiro: [
      { quem: 'dono', texto: 'Orçamento do Golf: travão dianteiro gasto, 2 discos e pastilhas. Total fechado, com peças e mão de obra. Foto do disco em anexo.' },
      { quem: 'agente', texto: 'Olá, Sra. Vieira. Encontrámos o travão dianteiro gasto no seu Golf. Segue a foto e o orçamento fechado, com peças e mão de obra. Aprova a reparação?' },
      { quem: 'cliente', texto: 'Sim, pode avançar.' },
      { quem: 'sistema', texto: 'Aprovado · peças encomendadas ao fornecedor · entrada marcada para quarta, 9h00.' },
      { quem: 'agente', texto: 'Obrigado. Fica marcado para quarta às 9h00. Avisamos quando o carro estiver pronto.' },
      { quem: 'dono', texto: 'Vejo os orçamentos aprovados e os recusados numa lista, e as peças saem do pedido sem eu andar a telefonar.' },
    ],
    fica: ['Orçamento com fotos enviado sem o dono escrever', 'Aprovação ou recusa registadas na ficha do veículo', 'Entrada na oficina marcada e peças pedidas logo após a aprovação'],
    pecas: ['WhatsApp Cloud API', 'Ficha do veículo e do cliente', 'Agenda própria para a entrada na oficina'],
    segmentos: ['negocio_local'],
  },
  {
    slug: 'alojamento-local-checkin',
    data: '2026-12-17',
    titulo: 'Check-in do alojamento local enviado antes da chegada, sem recepção',
    para: 'Alojamento local, apartamentos e casas de férias',
    dor: 'Ando a responder à mesma pergunta todos os dias: onde fica a chave, a que horas posso entrar, como funciona o wifi. E se o hóspede chega tarde, fico à espera.',
    promessa: 'O hóspede recebe as instruções certas no dia certo, faz o check-in sozinho e o dono só intervém quando é preciso.',
    roteiro: [
      { quem: 'sistema', texto: 'Reserva confirmada: Casa do Mar, entrada sábado, 15h00. Hóspede: Joana Lopes, 3 noites.' },
      { quem: 'agente', texto: 'Olá, Joana. Bem-vinda à Casa do Mar. Sábado, a partir das 15h00, pode entrar com o código da porta: 4821. Wifi e regras da casa aqui: [link].' },
      { quem: 'cliente', texto: 'A que horas é o check-out e posso chegar mais tarde, por volta das 23h?' },
      { quem: 'agente', texto: 'O check-out é às 11h00. Chegar às 23h está bem: o código funciona a qualquer hora. Se tiver alguma dúvida ao chegar, escreva-nos aqui.' },
      { quem: 'sistema', texto: 'Check-in feito por código às 22h40. Nenhuma dúvida pendente.' },
      { quem: 'dono', texto: 'Só recebo aviso quando um hóspede escreve algo fora do guião, em vez de atender cada pergunta.' },
    ],
    fica: ['Instruções de chegada enviadas no dia certo', 'Respostas às perguntas repetidas (horas, wifi, regras) sem o dono', 'Aviso ao dono só para o que não está no guião'],
    pecas: ['WhatsApp Cloud API', 'Calendário das reservas', 'Página do alojamento com as regras e o mapa'],
    segmentos: ['negocio_local'],
  },
]

/** YYYY-MM-DD em Lisboa. */
export function hojeLisboa(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
}

/** As já publicadas, da mais recente para a mais antiga. */
export function demosPublicadas(hoje: string = hojeLisboa(), lista: DemoDiaria[] = DEMOS_DIARIAS): DemoDiaria[] {
  return lista.filter((d) => d.data <= hoje).sort((a, b) => (a.data < b.data ? 1 : -1))
}

/** A demo do dia (a mais recente publicada), opcionalmente a mais recente que sirva um segmento. */
export function demoDoDia(hoje: string = hojeLisboa(), segmento?: Segmento, lista: DemoDiaria[] = DEMOS_DIARIAS): DemoDiaria | null {
  const pub = demosPublicadas(hoje, lista)
  return (segmento ? pub.find((d) => d.segmentos.includes(segmento)) : pub[0]) ?? null
}

/** Uma demo publicada pelo slug (as futuras não se vêem antes do dia). */
export function demoPorSlug(slug: string, hoje: string = hojeLisboa()): DemoDiaria | null {
  return demosPublicadas(hoje).find((d) => d.slug === slug) ?? null
}

/** Quantos dias de fila há à frente de hoje (a rotina mantém ≥ 7). */
export function diasEmFila(hoje: string = hojeLisboa(), lista: DemoDiaria[] = DEMOS_DIARIAS): number {
  return lista.filter((d) => d.data > hoje).length
}
