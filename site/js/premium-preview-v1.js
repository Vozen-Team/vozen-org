/* Localized plan comparison and accessible selection feedback. */
(() => {
  const portuguese = {
    "premium.preview.paymentsPaused": "Pagamentos em pausa",
    "premium.preview.monthlyAnnouncement": "A mostrar preços mensais.",
    "premium.preview.yearlyAnnouncement": "A mostrar o total anual.",
    "premium.preview.freePitch": "As funcionalidades essenciais, sem cartão nem período experimental.",
    "premium.preview.plusPitch": "Benefícios pessoais que acompanham a tua conta.",
    "premium.preview.freeAudience": "Gratuito para começar",
    "premium.preview.plusAudience": "Para ti",
    "premium.preview.premiumAudience": "Para os teus servidores",
    "premium.preview.forever": "para sempre",
    "premium.preview.freeVoices": "38 vozes Piper em 35 línguas",
    "premium.preview.freeRead": "Leitura automática do teu canal de texto",
    "premium.preview.freeGames": "13 minijogos de voz e sequências diárias",
    "premium.preview.freeStations": "Ouve as estações selecionadas do Music",
    "premium.preview.freeProtection": "Proteção e moderação com o Helper",
    "premium.preview.freeWorkflows": "Tickets, cargos e fluxos de trabalho básicos",
    "premium.preview.freeNote": "Funcionalidades essenciais gratuitas para sempre.",
    "premium.preview.plusEverything": "Tudo o que o plano Free inclui",
    "premium.preview.plusEffects": "Vozes neurais Kokoro e os 8 efeitos de voz",
    "premium.preview.plusPronunciations": "50 pronúncias pessoais",
    "premium.preview.plusSkip": "Saltar faixas no Music",
    "premium.preview.plusQuality": "Melhor qualidade de áudio no Music",
    "premium.preview.plusAccount": "Os benefícios acompanham a tua conta Discord",
    "premium.preview.plusNote": "Benefícios pessoais associados à tua conta Discord.",
    "premium.preview.premiumEverything": "Funcionalidades gratuitas e benefícios Premium para todos",
    "premium.preview.premiumEffects": "Vozes Kokoro e os 8 efeitos de voz",
    "premium.preview.premiumPronunciations": "50 pronúncias pessoais e 50 do servidor",
    "premium.preview.premiumVoice": "Voz TTS 24/7 e transcrição em direto",
    "premium.preview.premiumProfile": "Avatar e banner personalizados para o Vozen TTS",
    "premium.preview.premiumHelper": "Mais painéis e fluxos de trabalho no Helper",
    "premium.preview.premiumAudit": "Histórico mais longo de auditoria e estatísticas",
    "premium.preview.premiumMusic": "Music inclui My Station, melhor áudio e volume partilhado",
    "premium.preview.premiumNote": "Os três bots para todos os membros dos servidores selecionados.",
    "premium.preview.moreInEachBot": "Mais funcionalidades em cada bot",
    "premium.preview.ttsSummary": "Dá a tua voz a cada mensagem.",
    "premium.preview.ttsEffects": "Vozes Kokoro e 8 efeitos de voz",
    "premium.preview.ttsExtras": "Pronúncias pessoais e jogos adicionais",
    "premium.preview.ttsExplore": "Explorar TTS ↗",
    "premium.preview.musicSummary": "A tua música à tua maneira.",
    "premium.preview.musicPlayback": "Saltar faixas e ouvir com melhor qualidade",
    "premium.preview.musicPersonal": "Benefícios pessoais com Plus",
    "premium.preview.musicExplore": "Explorar Music ↗",
    "premium.preview.helperSummary": "Mais espaço para a tua comunidade.",
    "premium.preview.helperHistory": "Histórico mais longo de auditoria e estatísticas",
    "premium.preview.helperProtection": "A proteção gratuita continua disponível",
    "premium.preview.helperExplore": "Explorar Helper ↗",
    "premium.preview.compare": "Comparar Free, Plus e Premium",
    "premium.preview.tableCaption": "Funcionalidades do Vozen por plano",
    "premium.preview.tableFeatures": "Funcionalidades incluídas",
    "premium.preview.tableWho": "Quem recebe os benefícios?",
    "premium.preview.tableFree": "Funcionalidades essenciais gratuitas",
    "premium.preview.tablePersonal": "A tua conta, em vários servidores",
    "premium.preview.tableServer": "Todos nos servidores selecionados",
    "premium.preview.tableVoices": "Vozes Piper",
    "premium.preview.tableLanguages": "Línguas disponíveis",
    "premium.preview.tableAutoRead": "Leitura automática do canal",
    "premium.preview.tableMinigames": "Minijogos de voz",
    "premium.preview.tableStreak": "Sequências diárias de fala",
    "premium.preview.tableKokoro": "Vozes neurais Kokoro",
    "premium.preview.tableEffects": "Efeitos de voz",
    "premium.preview.tableGames": "Wordle, cadeia de palavras e xadrez",
    "premium.preview.tablePronPersonal": "Pronúncias pessoais",
    "premium.preview.tablePronServer": "Pronúncias do servidor",
    "premium.preview.tableVoice": "Canal de voz 24/7",
    "premium.preview.tableTranscription": "Transcrição de voz em direto por pessoa por dia UTC",
    "premium.preview.tableProfile": "Avatar e banner personalizados do Vozen TTS",
    "premium.preview.tableStations": "Estações selecionadas",
    "premium.preview.tableLikes": "Gostos privados nas faixas",
    "premium.preview.tableSkip": "Saltar faixas",
    "premium.preview.tableQuality": "Melhor qualidade de áudio",
    "premium.preview.tableUnlimited": "Sem limite diário de mudanças de estação",
    "premium.preview.tableWait": "Menos espera entre mudanças de estação",
    "premium.preview.tableMyStation": "My Station (estação personalizada do servidor)",
    "premium.preview.tableFixedVoice": "Canal de voz fixo",
    "premium.preview.tableSharedVolume": "Controlo do volume partilhado da chamada",
    "premium.preview.tableModeration": "Ferramentas de moderação",
    "premium.preview.tableWorkflows": "Fluxos de trabalho automáticos",
    "premium.preview.tableTickets": "Painéis de tickets",
    "premium.preview.tableRoles": "Painéis de cargos",
    "premium.preview.tableAudit": "Histórico de auditoria",
    "premium.preview.tableAnalytics": "Histórico de estatísticas",
    "premium.preview.tableTranscripts": "Histórico de transcrições de tickets",
    "premium.preview.tableProtection": "Proteção contra spam, raids e entradas",
    "premium.preview.tableWelcome": "Mensagens de boas-vindas e tickets básicos",
    "premium.preview.tableRolesActivity": "Cargos, XP e ferramentas de atividade básicas",
    "premium.preview.tableCommunity": "Sugestões, sondagens e lembretes",
    "premium.preview.tableTemplates": "Feeds e modelos adicionais",
    "premium.preview.tableAdvancedRoles": "Opções avançadas de cargos e XP",
    "premium.preview.tableAdvancedAutomation": "Opções avançadas de automatização",
    "premium.preview.tableDays365": "365 dias",
    "premium.preview.tableGames13": "13 jogos",
    "premium.preview.games": "Wordle, cadeia de palavras, xadrez e /rizz",
    "premium.preview.tableIncluded": "Incluído",
    "premium.preview.tableExcluded": "Não incluído",
    "premium.preview.tableGames16": "16 jogos",
    "premium.preview.tableDays30": "30 dias",
    "premium.preview.tableAllEffects": "Os 8 efeitos",
    "premium.preview.tableStandard": "Normal",
    "premium.preview.tableExtended": "Alargado",
    "premium.preview.ttsPremium": "Voz 24/7 e perfil personalizado do bot",
    "premium.preview.musicPremium": "My Station e controlo do volume partilhado",
    "premium.preview.helperPremiumOptions": "Mais tickets, cargos e fluxos de trabalho",
    "premium.preview.tablePlayer": "Leitor partilhado (/panel)",
    "premium.preview.plusTranscription": "Transcrição de voz em direto para a tua conta",
    "premium.preview.ttsLivePlans": "Transcrição em direto com Plus ou Premium",
    "premium.preview.transcriptionRequirements": "Para iniciar uma sessão é preciso Gerir Servidor. O Vozen TTS já tem de estar no canal de voz. Só são transcritas as pessoas elegíveis que dão consentimento. O Plus pessoal dá 60 minutos por pessoa por dia UTC. Com apenas o Premium do servidor, o limite é de 30 minutos. Se ambos se aplicarem, vale o limite pessoal de 60 minutos."
  };
  const english = Object.fromEntries(
    Array.from(document.querySelectorAll('[data-i18n^="premium.preview."]'),
      element => [element.dataset.i18n, element.textContent.trim()])
  );
  english["premium.preview.yearlyAnnouncement"] = "Showing full yearly totals.";
  const dictionaries = window.VOZEN_I18N;
  for (const [locale, dictionary] of Object.entries(dictionaries)) {
    Object.assign(dictionary, english, locale === "pt" ? portuguese : {});
  }

  document.querySelectorAll('.page-premium .bill-toggle, .page-premium .seat-toggle').forEach(group => {
    group.addEventListener('click', event => {
      const selected = event.target.closest('button');
      if (!selected || !group.contains(selected)) return;
      group.querySelectorAll('button').forEach(button => {
        button.setAttribute('aria-pressed', String(button === selected));
      });
      if (selected.dataset.bill) {
        const note = document.getElementById('billingNote');
        const key = selected.dataset.bill === 'year' ? "premium.preview.yearlyAnnouncement" : "premium.preview.monthlyAnnouncement";
        note.dataset.i18n = key;
        note.textContent = dictionaries[document.documentElement.dataset.vozenLocale]?.[key] ?? english[key];
      }
    });
  });
})();
